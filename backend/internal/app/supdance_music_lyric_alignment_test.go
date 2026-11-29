package app

import (
	"context"
	"strings"
	"testing"

	"yingce/backend/internal/model"
)

func TestMusicLyricAlignmentQueueAndResultAreScopedToAnOutput(t *testing.T) {
	t.Setenv("CANVAS_MUSIC_WHISPER_BIN", "/fixture/whisper-cli")
	t.Setenv("CANVAS_MUSIC_WHISPER_MODEL", "/fixture/model.bin")
	svc, db := newMediaRecoveryTestService(t)
	ensureTestUsers(t, db)
	owner := testGroupUserID(svc)
	parent := model.Task{ID: "lyrics-parent", UserID: owner, Type: "canvas_audio", Status: model.TaskStatusRunning,
		InputJSON:  `{"metadata":{"music":{"lyrics":"Snow"}}}`,
		ResultJSON: `{"audio":{"storageKey":"resource:voice"},"audios":[{"storageKey":"resource:voice"},{"storageKey":"resource:music","stemName":"instrumental"}],"musicCover":{"status":"ready"}}`}
	if err := db.Create(&parent).Error; err != nil {
		t.Fatal(err)
	}
	if err := svc.saveTaskCompletionWithinStorageQuota(&parent, []byte(parent.ResultJSON), nil, false); err != nil {
		t.Fatal(err)
	}
	if err := queueAutomaticMusicLyrics(svc.repo, &parent); err != nil {
		t.Fatal(err)
	}
	ctx := context.Background()
	view, err := svc.MusicLyricAlignment(ctx, owner, parent.ID, 0, false)
	if err != nil || view.Status != "queued" {
		t.Fatalf("queued view: %+v, %v", view, err)
	}
	if view, err := svc.MusicLyricAlignment(ctx, owner, parent.ID, 0, true); err != nil || view.Status != "queued" {
		t.Fatalf("duplicate submit: %+v, %v", view, err)
	}
	view, err = svc.MusicLyricAlignment(ctx, owner, parent.ID, 1, true)
	if err != nil || view.Status != "unavailable" {
		t.Fatalf("instrumental view: %+v, %v", view, err)
	}
	if _, err := svc.MusicLyricAlignment(ctx, "another-user", parent.ID, 0, true); err == nil {
		t.Fatal("another account could submit a private track")
	}
	var count int64
	if err := db.Model(&model.Task{}).Where("type = ?", musicLyricJobType).Count(&count).Error; err != nil || count != 1 {
		t.Fatalf("duplicate queue entry: count=%d err=%v", count, err)
	}
	source := musicLyricSource{ParentID: parent.ID, ResourceID: "voice"}
	if err := saveMusicLyricCues(svc.repo, owner, source, []byte(`[{"text":"Snow","startMs":1200,"endMs":2400}]`)); err != nil {
		t.Fatal(err)
	}
	saved, err := svc.repo.Task(parent.ID)
	if err != nil || strings.Count(saved.ResultJSON, "lyricsCues") != 1 || !strings.Contains(saved.ResultJSON, `"musicCover":{"status":"ready"}`) {
		t.Fatalf("result did not preserve other output metadata: %+v, %v", saved, err)
	}
}
