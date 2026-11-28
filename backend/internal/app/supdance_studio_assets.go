package app

import (
	"bytes"
	"crypto/sha256"
	"encoding/json"
	"errors"
	"fmt"
	"image"
	"net/http"
	"path"
	"strings"

	_ "golang.org/x/image/webp"
	"gorm.io/gorm"
	"yingce/backend/internal/assets"
	"yingce/backend/internal/model"
	"yingce/backend/internal/repository"
)

type StudioAsset struct {
	ID          string `json:"id"`
	Kind        string `json:"kind"`
	Name        string `json:"name"`
	CreatedAt   int64  `json:"createdAt"`
	AIGenerated bool   `json:"aiGenerated,omitempty"`
}

const studioUploadLimit = 8 << 20

func studioAssetView(resource *model.Resource, name string) StudioAsset {
	base := defaultString(name, resource.Kind+"-"+resource.ID[:min(8, len(resource.ID))])
	base = strings.Map(func(r rune) rune {
		if r < 32 || r == '/' || r == '\\' || r == ':' || r == 127 {
			return '-'
		}
		return r
	}, base)
	extension := map[string]string{"image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp", "image/gif": ".gif", "image/avif": ".avif", "video/mp4": ".mp4", "video/webm": ".webm", "video/quicktime": ".mov", "audio/mpeg": ".mp3", "audio/mp4": ".m4a", "audio/wav": ".wav", "audio/x-wav": ".wav", "audio/ogg": ".ogg", "audio/flac": ".flac"}[resource.MimeType]
	if extension != "" && !strings.EqualFold(path.Ext(base), extension) {
		base += extension
	}
	return StudioAsset{ID: resource.ID, Kind: resource.Kind, Name: truncateRunes(base, 240), CreatedAt: resource.CreatedAt.UnixMilli()}
}

func studioAssetAvailable(resource *model.Resource) bool {
	return resource.Status == model.ResourceStatusReady && studioTaskKind(resource.Kind) && assets.InlineMediaType(resource.MimeType)
}

func (s *Service) StudioAssetRecord(userID, id string) (*model.Resource, error) {
	resource, err := s.repo.ResourceForUser(userID, id)
	if errors.Is(err, gorm.ErrRecordNotFound) || err == nil && !studioAssetAvailable(resource) {
		return nil, NotFound("Studio asset unavailable")
	}
	return resource, err
}

func (s *Service) StudioAsset(userID, id string) (StudioAsset, error) {
	resource, err := s.StudioAssetRecord(userID, id)
	if err != nil {
		return StudioAsset{}, err
	}
	name := ""
	if asset, err := s.repo.AssetForUser(userID, id); err == nil {
		name = asset.Title
	}
	return studioAssetView(resource, name), nil
}

// StudioCanvasAssets resolves ready files to the corresponding personal library
// records. Studio asset IDs identify files, while canvas handoff needs library IDs.
func (s *Service) StudioCanvasAssets(userID, taskID string) ([]string, error) {
	task, err := s.StudioTask(userID, taskID)
	if err != nil {
		return nil, err
	}
	if task.Kind != "image" && task.Kind != "video" {
		return nil, studioError(http.StatusUnprocessableEntity, "studio_canvas_media_unsupported")
	}
	if (task.Status != string(model.TaskStatusSucceeded) && task.Status != "partial") || len(task.Assets) == 0 {
		return nil, studioError(http.StatusConflict, "studio_canvas_assets_unavailable")
	}
	// Materialization uses the original output index, which may have gaps when
	// a generated file is unavailable. Resolve by saved storage key, not position.
	candidates := make([]string, 0, 24)
	for index := 0; index < cap(candidates); index++ {
		candidates = append(candidates, generationMediaAssetID(task.ID, index))
	}
	library, err := s.repo.AssetsForUserIDs(userID, candidates)
	if err != nil {
		return nil, err
	}
	byStorageKey := make(map[string]string, len(library))
	for _, item := range library {
		if item.Kind != task.Kind {
			continue
		}
		var payload struct {
			Data struct {
				StorageKey string `json:"storageKey"`
			} `json:"data"`
		}
		if err := json.Unmarshal([]byte(item.PayloadJSON), &payload); err == nil && payload.Data.StorageKey != "" {
			byStorageKey[payload.Data.StorageKey] = item.ID
		}
	}
	ids := make([]string, 0, len(task.Assets))
	for _, asset := range task.Assets {
		id := byStorageKey["resource:"+asset.ID]
		if id == "" {
			return nil, studioError(http.StatusConflict, "studio_canvas_assets_unavailable")
		}
		ids = append(ids, id)
	}
	return ids, nil
}

func (s *Service) StudioAssets(userID string) ([]StudioAsset, error) {
	resources, err := s.repo.Resources(userID, 100)
	result := make([]StudioAsset, 0)
	for _, resource := range resources {
		if studioAssetAvailable(&resource) {
			result = append(result, studioAssetView(&resource, ""))
		}
		if len(result) == 60 {
			break
		}
	}
	return result, err
}

type StudioAssetPage struct {
	Assets   []StudioAsset `json:"assets"`
	NextPage int           `json:"nextPage,omitempty"`
}

func (s *Service) StudioAssetLibrary(userID, kind, query string, page int) (StudioAssetPage, error) {
	if (kind != "" && !studioTaskKind(kind)) || page < 1 || page > 10000 || len(query) > 160 {
		return StudioAssetPage{}, BadAuthRequest("Invalid asset filters")
	}
	const pageSize = 24
	items, total, err := s.repo.UserAssetsPage(userID, page, pageSize, repository.UserAssetPageFilter{
		Kind: kind, Kinds: []string{"image", "video", "audio"}, Status: "active", Query: query,
	})
	result := StudioAssetPage{Assets: []StudioAsset{}}
	if err != nil {
		return result, err
	}
	for _, item := range items {
		var payload struct {
			Data     any
			Metadata json.RawMessage
		}
		if json.Unmarshal(clientAssetPayload(item), &payload) != nil {
			continue
		}
		ids := []string{}
		studioResultResources(payload.Data, &ids)
		for _, id := range ids {
			resource, err := s.StudioAssetRecord(userID, id)
			if err == nil && resource.Kind == item.Kind {
				asset := studioAssetView(resource, item.Title)
				var meta struct {
					Source      string `json:"source"`
					TaskID      string `json:"taskId"`
					OutputIndex *int   `json:"outputIndex"`
				}
				asset.AIGenerated = json.Unmarshal(payload.Metadata, &meta) == nil && meta.Source == "generation-task" && meta.TaskID != "" &&
					meta.OutputIndex != nil && *meta.OutputIndex >= 0 && item.ID == generationMediaAssetID(meta.TaskID, *meta.OutputIndex)
				result.Assets = append(result.Assets, asset)
				break
			}
			if err != nil && !studioNotFound(err) {
				return result, err
			}
		}
	}
	if page < 10000 && int64(page*pageSize) < total {
		result.NextPage = page + 1
	}
	return result, nil
}

func (s *Service) StudioUpload(userID, mime, filename string, data []byte) (StudioAsset, error) {
	if len(data) == 0 || len(data) > studioUploadLimit {
		return StudioAsset{}, studioError(http.StatusBadRequest, "studio_asset_invalid")
	}
	config, format, err := image.DecodeConfig(bytes.NewReader(data))
	if err != nil || config.Width <= 0 || config.Height <= 0 || config.Width > 8192 || config.Height > 8192 || int64(config.Width)*int64(config.Height) > 24_000_000 ||
		mime != "image/"+format || (format != "jpeg" && format != "png" && format != "webp") {
		return StudioAsset{}, studioError(http.StatusBadRequest, "studio_asset_invalid")
	}
	name := path.Base(strings.ReplaceAll(filename, "\\", "/"))
	if name == "." || len(name) > 240 {
		name = "reference." + format
	}
	key := fmt.Sprintf("supdance-studio-%x", sha256.Sum256(data))
	resource, err := s.UploadResourceFile(userID, name, int64(len(data)), "image", config.Width, config.Height, 0, bytes.NewReader(data), key)
	if err != nil {
		return StudioAsset{}, err
	}
	if existing, err := s.repo.AssetForUser(userID, resource.ID); err == nil {
		return studioAssetView(resource, existing.Title), nil
	}
	assetView := studioAssetView(resource, name)
	asset, err := s.assetFromUploadedResource(userID, resource.ID, assetView.Name, "supdance-chatgpt-studio")
	if err != nil {
		return StudioAsset{}, err
	}
	if _, err := s.UpsertUserAsset(userID, []byte(asset.PayloadJSON)); err != nil {
		return StudioAsset{}, err
	}
	return assetView, nil
}
