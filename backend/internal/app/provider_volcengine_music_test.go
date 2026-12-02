package app

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"sync/atomic"
	"testing"

	"yingce/backend/internal/model"
)

func TestVolcengineMusicSignedReceiptAndArchive(t *testing.T) {
	allowLoopbackProviderTest(t)
	t.Setenv("REDIS_URL", "")
	manifest, err := os.ReadFile("../../../supdance/plugins/supdance-volcengine-music/manifest.json")
	if err != nil {
		t.Fatal(err)
	}
	service, db := newMediaRecoveryTestService(t)
	service = newService(service.repo, service.dataDir)
	service.pluginRuntime, err = newPluginRuntime(service.dataDir)
	if err != nil {
		t.Fatal(err)
	}
	admin := &model.User{ID: "fixture-admin", Role: model.UserRoleAdmin}
	name := "supdance-volcengine-music-1.0.0.yingce-plugin"
	pkg := testPluginPackage(t, manifest)
	installed, err := service.InstallPluginForAdmin(admin, pkg, name)
	if err != nil || installed.Manifest.ID != volcengineMusicProtocol || installed.Status != "enabled" {
		t.Fatalf("expected the host to register the uploaded music plugin, got %s: %v", installed.Status, err)
	}
	state, err := service.SetPluginPlatformAvailability(admin, volcengineMusicProtocol, false)
	if err != nil || state.PlatformAvailable {
		t.Fatalf("cannot deactivate the installed Volcengine music plugin: %v", err)
	}
	if adapter, ok := service.protocolRegistry().Resolve(volcengineMusicProtocol); !ok || adapter.Metadata().Enabled {
		t.Fatal("disabled music plugin is not marked unavailable in the runtime registry")
	}
	state, err = service.SetPluginPlatformAvailability(admin, volcengineMusicProtocol, true)
	if err != nil || !state.PlatformAvailable {
		t.Fatalf("cannot activate the installed Volcengine music plugin: %v", err)
	}
	const receipt = "volc-music-fixture-receipt"
	const prompt = "Warm acoustic pop song"
	frame := make([]byte, 417)
	copy(frame, []byte{0xff, 0xfb, 0x90, 0})
	mp3 := bytes.Repeat(frame, 80)
	var creates, polls, downloads atomic.Int32
	media := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		downloads.Add(1)
		if r.Method != http.MethodGet || r.URL.Path != "/song.mp3" || r.Header.Get("Authorization") != "" || r.Header.Get("X-Date") != "" {
			t.Error("media download used an unexpected request or forwarded signing headers")
			w.WriteHeader(http.StatusBadRequest)
			return
		}
		w.Header().Set("Content-Type", "audio/mpeg")
		_, _ = w.Write(mp3)
	}))
	t.Cleanup(media.Close)
	upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		authorization := r.Header.Get("Authorization")
		if r.Method != http.MethodPost || r.URL.Path != "/" || r.URL.Query().Get("Version") != "2024-08-12" ||
			!strings.HasPrefix(authorization, "HMAC-SHA256 Credential=fixture-ak/") ||
			!strings.Contains(authorization, "/cn-beijing/imagination/request,") ||
			!strings.Contains(authorization, "Signature=") || r.Header.Get("X-Date") == "" {
			t.Errorf("unexpected signed Volcengine request for %s", r.URL)
			w.WriteHeader(http.StatusBadRequest)
			return
		}
		payload, err := io.ReadAll(r.Body)
		if err != nil {
			t.Errorf("cannot read signed body: %v", err)
			w.WriteHeader(http.StatusBadRequest)
			return
		}
		checksum := sha256.Sum256(payload)
		if r.Header.Get("X-Content-Sha256") != hex.EncodeToString(checksum[:]) {
			t.Error("Volcengine signature header did not identify the request body")
		}
		var body map[string]any
		if err := json.Unmarshal(payload, &body); err != nil {
			t.Errorf("invalid JSON: %v", err)
			w.WriteHeader(http.StatusBadRequest)
			return
		}
		w.Header().Set("Content-Type", "application/json")
		switch r.URL.Query().Get("Action") {
		case "GenSongV4":
			creates.Add(1)
			if len(body) != 3 || body["ModelVersion"] != "v5.0" || body["VodFormat"] != "mp3" || body["Prompt"] != prompt {
				t.Errorf("unexpected create payload: %#v", body)
			}
			_, _ = io.WriteString(w, `{"Code":0,"Result":{"TaskID":"`+receipt+`"}}`)
		case "QuerySong":
			if len(body) != 1 || body["TaskID"] != receipt {
				t.Errorf("unexpected query payload: %#v", body)
			}
			switch polls.Add(1) {
			case 1:
				w.WriteHeader(http.StatusServiceUnavailable)
			case 2:
				_, _ = io.WriteString(w, `{"Code":0,"Result":{"TaskID":"`+receipt+`","Status":1}}`)
			default:
				_, _ = io.WriteString(w, `{"Code":0,"Result":{"TaskID":"`+receipt+`","Status":2,"SongDetail":{"AudioUrl":"`+media.URL+`/song.mp3"}}}`)
			}
		default:
			t.Errorf("unexpected Volcengine action: %s", r.URL)
			http.NotFound(w, r)
		}
	}))
	t.Cleanup(upstream.Close)
	config := providerConfig{BaseURL: upstream.URL, APIKey: "fixture-ak", SecretKey: "fixture-sk", InterfaceType: volcengineMusicProtocol, Model: "v5.0"}
	input := canvasGenerationInput{Mode: "audio", Config: config, Prompt: prompt}
	task := seedMediaTask(t, db, config)
	if err := db.Model(task).Updates(map[string]any{"type": "canvas_audio", "prompt": prompt}).Error; err != nil {
		t.Fatal(err)
	}
	execute := func(svc *Service) (map[string]any, error) {
		t.Helper()
		stored, err := svc.repo.Task(task.ID)
		if err != nil {
			t.Fatal(err)
		}
		ctx := context.WithValue(withProviderAnalytics(t.Context(), svc, *stored), mediaExecutionTaskKey{}, *stored)
		return runAudioTask(withProtocolRegistry(ctx, svc.protocolRegistry()), input)
	}
	_, err = execute(service)
	assertPending := func(err error) {
		t.Helper()
		var pending providerStatePendingError
		if !errors.As(err, &pending) || !pending.Detached || pending.TaskID != receipt {
			t.Fatalf("expected detached original task %q, got %v", receipt, err)
		}
	}
	assertPending(err)
	stored, err := service.repo.Task(task.ID)
	if err != nil || stored.ProviderRequestID != receipt {
		t.Fatalf("original receipt was not persisted: %v", err)
	}
	restarted := newService(service.repo, service.dataDir)
	restarted.pluginRuntime, err = newPluginRuntime(service.dataDir)
	if err != nil {
		t.Fatal(err)
	}
	storedPackage, storedName, err := restarted.PluginPackage(volcengineMusicProtocol)
	if err != nil || storedName != name || !bytes.Equal(storedPackage, pkg) {
		t.Fatalf("installed package did not survive restart: %v", err)
	}
	for range 2 {
		_, err = execute(restarted)
		assertPending(err)
	}
	result, err := execute(restarted)
	if err != nil {
		t.Fatal(err)
	}
	audio, _ := result["audio"].(map[string]any)
	resourceID, _ := audio["resourceId"].(string)
	if resourceID == "" || audio["url"] != resourceFileURL(resourceID) {
		t.Fatalf("expected archived site audio: %#v", result)
	}
	resource, file, err := restarted.OpenResource(task.UserID, resourceID)
	if err != nil {
		t.Fatal(err)
	}
	defer file.Close()
	archived, err := io.ReadAll(file)
	if err != nil || resource.MimeType != "audio/mpeg" || !bytes.Equal(archived, mp3) {
		t.Fatalf("archived MP3 differs from the upstream result: %v", err)
	}
	if creates.Load() != 1 || polls.Load() != 3 || downloads.Load() != 1 {
		t.Fatalf("unexpected calls: create=%d poll=%d download=%d", creates.Load(), polls.Load(), downloads.Load())
	}
}
