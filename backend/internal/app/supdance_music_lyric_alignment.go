package app

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"os"
	"strconv"
	"strings"
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"
	"yingce/backend/internal/model"
	"yingce/backend/internal/repository"
	"yingce/backend/internal/supdance/music"
)

const (
	musicLyricJobType  = "music_lyric_alignment"
	maxLyricAudioBytes = 64 << 20
	maxLyricAudioMs    = 12 * 60 * 1000
)

type musicLyricSource struct {
	ParentID   string           `json:"parentId"`
	Index      int              `json:"outputIndex"`
	ResourceID string           `json:"resourceId"`
	Legacy     bool             `json:"legacy,omitempty"`
	Lyrics     string           `json:"-"`
	Cues       []music.LyricCue `json:"-"`
}

type MusicLyricAlignmentView struct {
	Status string           `json:"status"`
	Cues   []music.LyricCue `json:"cues,omitempty"`
}

func musicLyricRuntime() (binary, weights string) {
	return strings.TrimSpace(os.Getenv("CANVAS_MUSIC_WHISPER_BIN")), strings.TrimSpace(os.Getenv("CANVAS_MUSIC_WHISPER_MODEL"))
}

func lyricAlignmentConfigured() bool {
	binary, weights := musicLyricRuntime()
	return binary != "" && weights != ""
}

func musicLyricOutputs(parent *model.Task) (map[string]json.RawMessage, []map[string]json.RawMessage, string) {
	var input struct {
		Metadata struct {
			Music *struct {
				Instrumental bool
				Lyrics       string
			}
		}
	}
	var fields map[string]json.RawMessage
	if parent.Type != "canvas_audio" || parent.Status != model.TaskStatusSucceeded ||
		json.Unmarshal([]byte(parent.InputJSON), &input) != nil || input.Metadata.Music == nil || input.Metadata.Music.Instrumental ||
		json.Unmarshal([]byte(parent.ResultJSON), &fields) != nil {
		return nil, nil, ""
	}
	var tracks []map[string]json.RawMessage
	if audios, exists := fields["audios"]; exists && string(audios) != "null" {
		_ = json.Unmarshal(audios, &tracks)
	} else {
		var track map[string]json.RawMessage
		if json.Unmarshal(fields["audio"], &track) == nil && track != nil {
			tracks = []map[string]json.RawMessage{track}
		}
	}
	return fields, tracks, input.Metadata.Music.Lyrics
}

func musicLyricResource(track map[string]json.RawMessage) string {
	var item struct {
		StorageKey string
		StemName   string
		DurationMs int64
		Bytes      int64
	}
	if track == nil {
		return ""
	}
	_ = json.Unmarshal(track["storageKey"], &item.StorageKey)
	_ = json.Unmarshal(track["stemName"], &item.StemName)
	_ = json.Unmarshal(track["durationMs"], &item.DurationMs)
	_ = json.Unmarshal(track["bytes"], &item.Bytes)
	stem := strings.ToLower(strings.TrimSpace(item.StemName))
	if stem == "instrumental" || stem == "accompaniment" || item.Bytes > maxLyricAudioBytes || item.DurationMs > maxLyricAudioMs {
		return ""
	}
	id, saved := strings.CutPrefix(item.StorageKey, "resource:")
	if !saved {
		return ""
	}
	return strings.TrimSpace(id)
}

func (s *Service) musicLyricSource(ctx context.Context, userID, parentID string, index int) (musicLyricSource, error) {
	source := musicLyricSource{ParentID: parentID, Index: index}
	parent, err := s.repo.WithContext(ctx).TaskForUser(userID, parentID)
	if errors.Is(err, gorm.ErrRecordNotFound) {
		old, legacyErr := s.GetMusicTask(ctx, &model.User{ID: userID}, parentID)
		if legacyErr != nil {
			return source, legacyErr
		}
		if old.UserID != userID {
			return source, NotFound("Music task not found")
		}
		if index == 0 && old.Status == music.StatusCompleted && !old.Instrumental && old.ResultDurationMs <= maxLyricAudioMs {
			source.Legacy, source.ResourceID, source.Lyrics = true, old.ResourceID, old.Lyrics
		}
		return source, nil
	}
	if err != nil {
		return source, err
	}
	_, tracks, lyrics := musicLyricOutputs(parent)
	if index >= 0 && index < len(tracks) {
		source.ResourceID, source.Lyrics = musicLyricResource(tracks[index]), lyrics
		_ = json.Unmarshal(tracks[index]["lyricsCues"], &source.Cues)
	}
	return source, nil
}

func (source musicLyricSource) job(userID string) *model.Task {
	key := strings.Join([]string{musicLyricJobType, userID, source.ParentID, strconv.Itoa(source.Index), source.ResourceID}, "\x00")
	raw, _ := json.Marshal(source)
	return &model.Task{ID: uuid.NewSHA1(uuid.NameSpaceOID, []byte(key)).String(), UserID: userID,
		Type: musicLyricJobType, Status: model.TaskStatusQueued, Stage: "queued", InputJSON: string(raw)}
}

func queueAutomaticMusicLyrics(repo *repository.Repository, parent *model.Task) error {
	if !lyricAlignmentConfigured() {
		return nil
	}
	_, tracks, _ := musicLyricOutputs(parent)
	for index, track := range tracks {
		resourceID := musicLyricResource(track)
		if resourceID == "" || len(track["lyricsCues"]) > 2 {
			continue
		}
		source := musicLyricSource{ParentID: parent.ID, Index: index, ResourceID: resourceID}
		if err := repo.QueueMusicLyricAlignment(source.job(parent.UserID), false); err != nil {
			return err
		}
	}
	return nil
}

func (s *Service) MusicLyricAlignment(ctx context.Context, userID, parentID string, index int, submit bool) (MusicLyricAlignmentView, error) {
	source, err := s.musicLyricSource(ctx, userID, parentID, index)
	if err != nil {
		return MusicLyricAlignmentView{}, err
	}
	if len(source.Cues) != 0 {
		return MusicLyricAlignmentView{Status: "succeeded", Cues: source.Cues}, nil
	}
	view := MusicLyricAlignmentView{Status: "unavailable"}
	if source.ResourceID == "" || !lyricAlignmentConfigured() {
		return view, nil
	}
	job := source.job(userID)
	repo := s.repo.WithContext(ctx)
	if submit {
		if s.IsDraining() {
			return view, NewAppError(503, "Music lyric alignment is temporarily unavailable")
		}
		if err := repo.QueueMusicLyricAlignment(job, true); err != nil {
			return view, err
		}
		s.wakeTaskDispatcher()
	}
	stored, err := repo.TaskForUser(userID, job.ID)
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return MusicLyricAlignmentView{Status: "idle"}, nil
	}
	if err != nil {
		return view, err
	}
	view.Status = string(stored.Status)
	if stored.Status == model.TaskStatusSucceeded {
		if err := json.Unmarshal([]byte(stored.ResultJSON), &view.Cues); err != nil {
			return view, err
		}
	}
	return view, nil
}

func (w *taskWorkerCoordinator) processMusicLyricAlignment(ctx context.Context, job *model.Task) error {
	s := w.service
	lease, acquired, err := s.coordinator.AcquireLease(ctx, musicLyricJobType, 1, 9*time.Minute)
	if err != nil {
		return err
	}
	if !acquired {
		return s.repo.DeferRunningTaskForProviderPoll(job.ID, job.LeaseOwner, "queued", 15*time.Second)
	}
	defer lease.Release()
	var request musicLyricSource
	err = json.Unmarshal([]byte(job.InputJSON), &request)
	var cues []music.LyricCue
	if err == nil {
		cues, err = s.alignMusicLyrics(ctx, job.UserID, request)
	}
	if err != nil {
		slog.Warn("music lyric alignment failed", "task_id", job.ID, "error", err)
		return w.failTimelineTask(job, "failed", "Could not align the lyrics to the recorded vocals")
	}
	result, err := json.Marshal(cues)
	if err != nil {
		return err
	}
	job.ResultJSON = string(result)
	job.Status, job.Stage, job.Progress = model.TaskStatusSucceeded, "aligned", 100
	completed := time.Now()
	job.CompletedAt = &completed
	return s.repo.SaveTaskCompletionWithRegistration(job, model.TaskStatusRunning, nil, func(repo *repository.Repository) error {
		if request.Legacy {
			return nil
		}
		return saveMusicLyricCues(repo, job.UserID, request, result)
	})
}

func (s *Service) alignMusicLyrics(ctx context.Context, userID string, request musicLyricSource) ([]music.LyricCue, error) {
	source, err := s.musicLyricSource(ctx, userID, request.ParentID, request.Index)
	if err != nil {
		return nil, err
	}
	if source.ResourceID == "" || source.ResourceID != request.ResourceID || source.Legacy != request.Legacy {
		return nil, errors.New("audio output changed")
	}
	if len(source.Cues) != 0 {
		return source.Cues, nil
	}
	resource, reader, err := s.OpenResource(userID, source.ResourceID)
	if err != nil {
		return nil, err
	}
	defer reader.Close()
	if !strings.HasPrefix(resource.MimeType, "audio/") || resource.Size > maxLyricAudioBytes || resource.DurationMs > maxLyricAudioMs {
		return nil, errors.New("unsupported media for lyric alignment")
	}
	wav, cleanup, err := prepareWhisperWavBounded(ctx, io.LimitReader(reader, maxLyricAudioBytes), resource.MimeType, strconv.Itoa(maxLyricAudioMs/1000+1))
	if err != nil {
		return nil, err
	}
	defer cleanup()
	if stat, err := os.Stat(wav); err != nil || stat.Size() >= int64(maxLyricAudioMs/1000+1)*32000 {
		return nil, errors.New("audio exceeds the alignment duration limit")
	}
	binary, weights := musicLyricRuntime()
	return music.AlignLyrics(ctx, binary, weights, wav, source.Lyrics, resource.DurationMs)
}

func saveMusicLyricCues(repo *repository.Repository, userID string, source musicLyricSource, cues json.RawMessage) error {
	for attempt := 0; attempt < 4; attempt++ {
		parent, err := repo.TaskForUser(userID, source.ParentID)
		if err != nil {
			return err
		}
		fields, tracks, _ := musicLyricOutputs(parent)
		if source.Index < 0 || source.Index >= len(tracks) || musicLyricResource(tracks[source.Index]) != source.ResourceID {
			return errors.New("audio output changed")
		}
		tracks[source.Index]["lyricsCues"] = cues
		if audios, exists := fields["audios"]; exists && string(audios) != "null" {
			fields["audios"], err = json.Marshal(tracks)
		} else {
			fields["audio"], err = json.Marshal(tracks[0])
		}
		if err != nil {
			return err
		}
		payload, err := json.Marshal(fields)
		if err != nil {
			return err
		}
		saved, err := repo.ReplaceCompletedAudioTaskResult(userID, parent.ID, parent.ResultJSON, string(payload))
		if err != nil || saved {
			return err
		}
	}
	return fmt.Errorf("music result update conflict: %w", repository.ErrTaskStateConflict)
}
