package handler

import (
	"bytes"
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"image"
	"image/png"
	"io"
	"maps"
	"net/http"
	"net/http/httptest"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
	"gorm.io/driver/sqlite"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"
	"yingce/backend/internal/auth"
	"yingce/backend/internal/database"
	"yingce/backend/internal/model"
	"yingce/backend/internal/repository"
	"yingce/backend/internal/service"
)

// The HTTP bridge, worker, model protocol, media library and ledger are real.
// The candidate matrix uses a website-issued session and an isolated media provider.
func TestSupdanceStudioLiveBridge(t *testing.T) {
	root := os.Getenv("SUPDANCE_STUDIO_PLUGIN_TEST_ROOT")
	if root == "" {
		t.Skip("set SUPDANCE_STUDIO_PLUGIN_TEST_ROOT to the plugin checkout to run the cross-repository test")
	}
	bun := os.Getenv("SUPDANCE_STUDIO_BUN")
	if bun == "" {
		bun = "bun"
	}
	clip := makeStudioFixtureVideo(t)
	audio, err := exec.CommandContext(t.Context(), "ffmpeg", "-loglevel", "error", "-f", "lavfi", "-i", "sine=frequency=523:duration=1", "-c:a", "libmp3lame", "-f", "mp3", "pipe:1").Output()
	if err != nil {
		t.Fatalf("create audio fixture: %v", err)
	}
	t.Setenv("CANVAS_ALLOWED_PRIVATE_UPSTREAM_HOSTS", "127.0.0.1")
	gin.SetMode(gin.TestMode)
	dir := t.TempDir()
	db, err := gorm.Open(sqlite.Open(filepath.Join(dir, "studio.sqlite")+"?_journal_mode=WAL&_busy_timeout=5000"), &gorm.Config{Logger: logger.Default.LogMode(logger.Silent)})
	if err != nil {
		t.Fatal(err)
	}
	conn, err := db.DB()
	if err != nil {
		t.Fatal(err)
	}
	conn.SetMaxOpenConns(1)
	t.Cleanup(func() { _ = conn.Close() })
	if err := db.AutoMigrate(database.Models()...); err != nil {
		t.Fatal(err)
	}
	// Keep this fixture's network I/O confined to the local model supplier.
	if err := db.Create(&model.SystemSetting{Key: "inspiration_feed", ValueJSON: `{"enabled":false}`}).Error; err != nil {
		t.Fatal(err)
	}
	var picture bytes.Buffer
	if err := png.Encode(&picture, image.NewRGBA(image.Rect(0, 0, 3, 2))); err != nil {
		t.Fatal(err)
	}
	const fixtureReference = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aJ1sAAAAASUVORK5CYII="
	var productCalls, partialCalls, shotCalls, workbuddyShotCalls, failedCalls atomic.Int32
	var videoCreates, videoPolls, videoFiles atomic.Int32
	var musicCreates, musicPolls, musicFiles atomic.Int32
	upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, req *http.Request) {
		switch req.Method + " " + req.URL.Path {
		case "POST /openapi/v2/rhart-audio/suno-v6/single":
			musicCreates.Add(1)
			var input struct {
				Description  string
				Instrumental string `json:"make_instrumental"`
			}
			if json.NewDecoder(req.Body).Decode(&input) != nil || input.Description != "Studio chamber quartet" || input.Instrumental != "true" {
				t.Error("music provider received incorrect input")
				w.WriteHeader(http.StatusBadRequest)
				return
			}
			w.Header().Set("Content-Type", "application/json")
			_, _ = io.WriteString(w, `{"taskId":"music-fixture","status":"QUEUED"}`)
			return
		case "POST /openapi/v2/query":
			musicPolls.Add(1)
			w.Header().Set("Content-Type", "application/json")
			_, _ = io.WriteString(w, `{"taskId":"music-fixture","status":"SUCCESS","results":[{"url":"http://`+req.Host+`/music-fixture.mp3"}]}`)
			return
		case "GET /music-fixture.mp3":
			musicFiles.Add(1)
			w.Header().Set("Content-Type", "audio/mpeg")
			_, _ = w.Write(audio)
			return
		case "POST /v1beta/models/veo-fixture:predictLongRunning":
			videoCreates.Add(1)
			var input struct {
				Instances []struct {
					Prompt string
					Image  struct {
						InlineData struct {
							Data     string
							MimeType string
						}
					}
				}
				Parameters struct {
					AspectRatio     string
					DurationSeconds int
					Resolution      string
				}
			}
			if err := json.NewDecoder(req.Body).Decode(&input); err != nil || len(input.Instances) != 1 {
				t.Errorf("invalid video create request: %v", err)
				w.WriteHeader(http.StatusBadRequest)
				return
			}
			image := input.Instances[0].Image.InlineData
			parameters := input.Parameters
			if image.MimeType != "image/png" || image.Data != base64.StdEncoding.EncodeToString(picture.Bytes()) ||
				input.Instances[0].Prompt != "The courier steps off the train." || parameters.DurationSeconds != 4 ||
				parameters.AspectRatio != "16:9" || parameters.Resolution != "720p" {
				t.Errorf("video did not receive its role reference and requested parameters: %+v, has image=%t", parameters, image.Data != "")
				w.WriteHeader(http.StatusBadRequest)
				return
			}
			w.Header().Set("Content-Type", "application/json")
			_, _ = io.WriteString(w, `{"name":"operations/video-fixture"}`)
			return
		case "GET /v1beta/operations/video-fixture":
			videoPolls.Add(1)
			w.Header().Set("Content-Type", "application/json")
			_, _ = io.WriteString(w, `{"done":true,"response":{"videos":["http://`+req.Host+`/video-fixture.mp4"]}}`)
			return
		case "GET /video-fixture.mp4":
			videoFiles.Add(1)
			w.Header().Set("Content-Type", "video/mp4")
			_, _ = w.Write(clip)
			return
		}
		if req.Method != http.MethodPost || req.URL.Path != "/v1/images/edits" {
			t.Errorf("unexpected upstream request %s %s", req.Method, req.URL.Path)
			w.WriteHeader(http.StatusBadRequest)
			return
		}
		if err := req.ParseMultipartForm(1 << 20); err != nil {
			t.Error(err)
			w.WriteHeader(http.StatusBadRequest)
			return
		}
		defer req.MultipartForm.RemoveAll()
		file, _, err := req.FormFile("image")
		if err != nil {
			file, _, err = req.FormFile("image[]")
		}
		if err != nil {
			t.Error(err)
			w.WriteHeader(http.StatusBadRequest)
			return
		}
		defer file.Close()
		data, err := io.ReadAll(file)
		prompt := req.FormValue("prompt")
		switch {
		case err == nil && strings.Contains(prompt, "solid white background") && base64.StdEncoding.EncodeToString(data) == fixtureReference:
			productCalls.Add(1)
		case err == nil && strings.Contains(prompt, "requested scene") && base64.StdEncoding.EncodeToString(data) == fixtureReference && req.FormValue("n") == "2":
			partialCalls.Add(1)
		case err == nil && prompt == "Courier portrait for the first shot." && bytes.Equal(data, picture.Bytes()):
			shotCalls.Add(1)
		case err == nil && prompt == "WorkBuddy courier storyboard frame." && bytes.Equal(data, picture.Bytes()):
			workbuddyShotCalls.Add(1)
		case err == nil && prompt == "Reject this test frame." && bytes.Equal(data, picture.Bytes()):
			failedCalls.Add(1)
			w.Header().Set("Content-Type", "application/json")
			w.WriteHeader(http.StatusBadRequest)
			_, _ = io.WriteString(w, `{"error":{"type":"invalid_request_error","message":"Fixture declined this request"}}`)
			return
		default:
			t.Error("provider did not receive the matching reference bytes and prompt")
			w.WriteHeader(http.StatusBadRequest)
			return
		}
		w.Header().Set("Content-Type", "application/json")
		_ = json.NewEncoder(w).Encode(map[string]any{"data": []map[string]string{{"b64_json": base64.StdEncoding.EncodeToString(picture.Bytes())}}})
	}))
	t.Cleanup(upstream.Close)
	seedStudioLiveModels(t, db, upstream.URL)

	setSecret := func(envName, filename string) string {
		t.Helper()
		secret := make([]byte, 32)
		if _, err := rand.Read(secret); err != nil {
			t.Fatal(err)
		}
		secretHex := hex.EncodeToString(secret)
		path := filepath.Join(dir, filename)
		if err := os.WriteFile(path, []byte(secretHex), 0o600); err != nil {
			t.Fatal(err)
		}
		t.Setenv(envName, path)
		return secretHex
	}
	secretHex := setSecret(studioSecretFileEnv, "bridge.secret")
	partnerSecretHex := setSecret(studioPartnerSecretFileEnv, "partner.secret")
	t.Setenv(supdanceOpenAISecretFileEnv, "")
	svc := service.New(repository.New(db), dir)
	t.Cleanup(func() { _ = svc.Close() })
	previousRuntime := runtimeService
	ConfigureRuntime(svc)
	t.Cleanup(func() { ConfigureRuntime(previousRuntime) })
	project, err := svc.StudioCreateDrama("alice", "studio-live-drama", "The last train", "A courier discovers a note on an empty train.")
	if err != nil {
		t.Fatal(err)
	}
	cast, err := svc.CreateDramaCast("alice", project.ID, service.CreateDramaCastRequest{Kind: "character", Name: "Courier", Appearance: "A courier in a navy coat"})
	if err != nil {
		t.Fatal(err)
	}
	castAsset, err := svc.StudioUpload("alice", "image/png", "courier.png", picture.Bytes())
	if err != nil {
		t.Fatal(err)
	}
	if _, err := svc.SetDramaCastImage("alice", project.ID, cast.ID, service.SetDramaCastImageRequest{ResourceID: castAsset.ID, Source: "upload"}); err != nil {
		t.Fatal(err)
	}
	svc.StartWorker()
	router, err := NewSupdanceStudioBridge(svc)
	if err != nil {
		t.Fatal(err)
	}
	websiteAuth := gin.New()
	websiteAPI := websiteAuth.Group("/api")
	RegisterAuthRoutes(websiteAPI, svc)
	registerSupDanceConnectRoutes(websiteAPI, svc)
	bridge := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method == http.MethodGet && (r.URL.Path == "/api/auth/session" || r.URL.Path == "/api/public/ai-connect/start") {
			websiteAuth.ServeHTTP(w, r)
			return
		}
		if r.Method != http.MethodPost || r.URL.Path != "/api/supdance-openai/v2/studio/quote" {
			router.ServeHTTP(w, r)
			return
		}
		result := httptest.NewRecorder()
		router.ServeHTTP(result, r)
		if result.Code >= http.StatusBadRequest {
			t.Logf("Studio quote rejected HTTP %d: %s", result.Code, result.Body.String())
		}
		for name, values := range result.Header() {
			w.Header()[name] = values
		}
		w.WriteHeader(result.Code)
		_, _ = result.Body.WriteTo(w)
	}))
	t.Cleanup(bridge.Close)
	videoDigest := sha256.Sum256(clip)
	audioDigest := sha256.Sum256(audio)
	request, err := json.Marshal(map[string]string{
		"url": bridge.URL + "/api/supdance-openai", "secret": secretHex, "partnerSecret": partnerSecretHex,
		"projectId": project.ID, "castId": cast.ID, "castAssetId": castAsset.ID,
		"videoSHA256": hex.EncodeToString(videoDigest[:]),
		"audioSHA256": hex.EncodeToString(audioDigest[:]),
	})
	if err != nil {
		t.Fatal(err)
	}
	ctx, cancel := context.WithTimeout(context.Background(), 120*time.Second)
	defer cancel()
	cmd := exec.CommandContext(ctx, bun, "test/studio-live.ts")
	cmd.Dir = root
	cmd.Stdin = bytes.NewReader(request)
	if out, err := cmd.CombinedOutput(); err != nil {
		t.Fatalf("plugin HTTP validation failed: %v\n%s", err, out)
	} else {
		t.Log(strings.TrimSpace(string(out)))
	}
	websiteProject, err := svc.DramaSummary("alice", project.ID)
	if err != nil || websiteProject.Project.ID != project.ID || len(websiteProject.Episodes) != 1 {
		t.Fatalf("website did not find Studio's project and episode: %v", err)
	}
	websiteEpisode, err := svc.DramaEpisodeDetail("alice", project.ID, websiteProject.Episodes[0].ID)
	if err != nil || len(websiteEpisode.Shots) != 2 {
		t.Fatalf("website did not find both Studio shots: %v", err)
	}
	if websiteEpisode.Shots[0].Action != "The courier turns around." || websiteEpisode.Shots[1].Scene != "Station" {
		t.Fatal("website did not see Studio's edit and unchanged neighboring shot")
	}
	if product, shot := productCalls.Load(), shotCalls.Load(); product != 1 || shot != 1 {
		t.Errorf("expected one worker request per operation (product=%d, shot=%d)", product, shot)
	}
	if partialCalls.Load() != 1 {
		t.Error("expected one request for a multi-image product scene")
	}
	if failedCalls.Load() == 0 {
		t.Error("the failed task did not reach the fixture")
	}
	if creates, polls, files := videoCreates.Load(), videoPolls.Load(), videoFiles.Load(); creates != 1 || polls != 1 || files != 1 {
		t.Errorf("expected one video create, status poll, and result fetch, got %d/%d/%d", creates, polls, files)
	}
	if creates, polls, files := musicCreates.Load(), musicPolls.Load(), musicFiles.Load(); creates != 1 || polls != 1 || files != 1 {
		t.Errorf("expected one music create, status poll, and result fetch, got %d/%d/%d", creates, polls, files)
	}
	var orders []model.BillingOrder
	if err := db.Where("user_id = ?", "alice").Find(&orders).Error; err != nil {
		t.Fatal(err)
	}
	settledImages, settledVideos, settledMusic, refunded := 0, 0, 0, 0
	for _, order := range orders {
		switch {
		case order.Status == model.BillingStatusSettled && order.ActualAmountMicrocredits == 100:
			settledImages++
		case order.Status == model.BillingStatusSettled && order.ActualAmountMicrocredits == 200:
			settledVideos++
		case order.Status == model.BillingStatusSettled && order.ActualAmountMicrocredits == 300:
			settledMusic++
		case order.Status == model.BillingStatusRefunded && order.ActualAmountMicrocredits == 0:
			refunded++
		}
	}
	if len(orders) != 6 || settledImages != 3 || settledVideos != 1 || settledMusic != 1 || refunded != 1 {
		t.Fatalf("expected image/video/music settlements and one refund, got %d orders (%d/%d/%d/%d)", len(orders), settledImages, settledVideos, settledMusic, refunded)
	}
	history, err := svc.StudioHistory("alice")
	if err != nil {
		t.Fatal(err)
	}
	recovered := map[string]int{}
	for _, task := range history {
		if task.Billing == "settled" && len(task.Assets) > 0 && (task.Status == "succeeded" || task.Status == "partial") {
			recovered[task.Kind]++
		}
	}
	if len(history) != 6 || recovered["image"] != 3 || recovered["video"] != 1 || recovered["audio"] != 1 {
		t.Fatalf("expected Studio history to restore completed assets and their billing, got %d tasks (%v)", len(history), recovered)
	}
	t.Run("ConnectOAuth", func(t *testing.T) {
		password := "Studio" + "-Local-QA-48"
		hash, err := auth.HashPassword(password)
		if err != nil {
			t.Fatal(err)
		}
		if err := db.Model(&model.User{}).Where("id = ?", "alice").Update("password_hash", hash).Error; err != nil {
			t.Fatal(err)
		}
		session, err := svc.Login(service.LoginRequest{Context: t.Context(), Username: "alice", Password: password})
		if err != nil {
			t.Fatal(err)
		}
		reference, err := base64.StdEncoding.DecodeString(fixtureReference)
		if err != nil {
			t.Fatal(err)
		}
		asset, err := svc.StudioUpload("alice", "image/png", "workbuddy-reference.png", reference)
		if err != nil {
			t.Fatal(err)
		}
		var balanceBefore model.CreditAccount
		if err := db.First(&balanceBefore, "user_id = ?", "alice").Error; err != nil {
			t.Fatal(err)
		}
		canvas := model.CanvasProject{ID: "studio-test-canvas", UserID: "alice", ProjectID: project.ID, Title: "Workbench canvas",
			Revision: 1, PayloadJSON: `{"nodes":[]}`}
		if err := db.Create(&canvas).Error; err != nil {
			t.Fatal(err)
		}
		input := map[string]any{
			"bridge": bridge.URL + "/api/supdance-openai", "studioSecret": secretHex, "partnerSecret": partnerSecretHex,
			"session": session.Session, "referenceId": asset.ID, "projectId": project.ID, "shotId": websiteEpisode.Shots[0].ID,
			"castAssetId": castAsset.ID, "canvasId": canvas.ID, "videoSHA256": hex.EncodeToString(videoDigest[:]),
			"audioSHA256": hex.EncodeToString(audioDigest[:]),
		}
		timeout := 145 * time.Second
		if os.Getenv("SUPDANCE_CONNECT_APP_BROWSER_EVIDENCE") != "" {
			timeout += 45 * time.Second
		}
		runBatch := func(pattern string) {
			t.Helper()
			// All candidates use the same account and share its request budget with the website checks.
			wait := max(svc.RequestRetryAfter(t.Context(), "supdance-studio:alice", time.Minute),
				svc.RequestRetryAfter(t.Context(), "supdance-openai:alice", time.Minute))
			t.Logf("Waiting %s for a fresh request window before %s", wait.Round(time.Second), pattern)
			timer := time.NewTimer(wait)
			defer timer.Stop()
			select {
			case <-timer.C:
			case <-t.Context().Done():
				t.Fatal(t.Context().Err())
			}
			payload, err := json.Marshal(input)
			if err != nil {
				t.Fatal(err)
			}
			ctx, cancel := context.WithTimeout(t.Context(), timeout)
			defer cancel()
			cmd := exec.CommandContext(ctx, bun, "test", "test/issuer.test.ts", "--test-name-pattern", pattern)
			cmd.Env = append(os.Environ(), "SUPDANCE_CONNECT_LIVE_TEST=1")
			cmd.Dir = root
			cmd.Stdin = bytes.NewReader(payload)
			if out, err := cmd.CombinedOutput(); err != nil {
				t.Fatalf("Candidate OAuth and Studio validation failed: %v\n%s", err, out)
			} else {
				t.Log(strings.TrimSpace(string(out)))
			}
		}
		runBatch("/ai-connect-(doubao|workbuddy|grok|deepseek) binds")
		var first model.Task
		if err := db.First(&first, "connect_platform = ?", "doubao").Error; err != nil {
			t.Fatal(err)
		}
		image, err := svc.StudioTask("alice", first.ID)
		if err != nil || len(image.Assets) != 1 {
			t.Fatalf("expected a persisted first candidate image before the next batch, got %d assets (%v)", len(image.Assets), err)
		}
		input["firstCandidateImage"] = map[string]string{"taskId": image.ID, "assetId": image.Assets[0].ID}
		runBatch("/ai-connect-(qoder|antigravity|trae|traework) binds")
		if got := productCalls.Load(); got != 9 || workbuddyShotCalls.Load() != 1 {
			t.Fatalf("expected one product request per candidate, one website request and one WorkBuddy shot, got %d product requests and %d WorkBuddy shots", got, workbuddyShotCalls.Load())
		}
		if creates, polls, files := videoCreates.Load(), videoPolls.Load(), videoFiles.Load(); creates != 2 || polls != 2 || files != 2 {
			t.Fatalf("expected one additional WorkBuddy video create, poll and stored file, got %d/%d/%d total", creates, polls, files)
		}
		if creates, polls, files := musicCreates.Load(), musicPolls.Load(), musicFiles.Load(); creates != 2 || polls != 2 || files != 2 {
			t.Fatalf("expected one additional WorkBuddy music create, poll and stored file, got %d/%d/%d total", creates, polls, files)
		}
		var created []model.Project
		if err := db.Where("user_id = ? AND name = ?", "alice", "WorkBuddy night train").Find(&created).Error; err != nil {
			t.Fatal(err)
		}
		if len(created) != 1 {
			t.Fatalf("expected the WorkBuddy project to be created once, got %d", len(created))
		}
		if _, err := svc.DramaSummary("alice", created[0].ID); err != nil {
			t.Fatalf("website did not recognize the WorkBuddy short drama: %v", err)
		}
		var rows []model.Task
		if err := db.Where("connect_platform <> ''").Find(&rows).Error; err != nil {
			t.Fatal(err)
		}
		if len(rows) != 11 {
			t.Fatalf("expected eleven attributed candidate tasks, got %d", len(rows))
		}
		expectedCharges := map[string]map[int64]int{
			"antigravity": {100: 1},
			"deepseek":    {100: 1},
			"doubao":      {100: 1},
			"grok":        {100: 1},
			"qoder":       {100: 1},
			"trae":        {100: 1},
			"traework":    {100: 1},
			"workbuddy":   {100: 2, 200: 1, 300: 1},
		}
		charges := make(map[string]map[int64]int, len(expectedCharges))
		orderIDs := make(map[string]bool, len(rows))
		var totalCharge int64
		for _, row := range rows {
			if row.UserID != "alice" || row.Status != model.TaskStatusSucceeded {
				t.Fatalf("%s task did not succeed for the authorized website account", row.ConnectPlatform)
			}
			var settled model.BillingOrder
			if err := db.First(&settled, "id = ?", row.BillingOrderID).Error; err != nil {
				t.Fatal(err)
			}
			if settled.UserID != row.UserID || settled.Status != model.BillingStatusSettled ||
				settled.ActualAmountMicrocredits != row.AuthorizedChargeMicrocredits || orderIDs[settled.ID] {
				t.Fatalf("%s task did not settle its authorized charge in a distinct website order", row.ConnectPlatform)
			}
			orderIDs[settled.ID] = true
			var consumption []model.CreditLedgerEntry
			if err := db.Where("billing_order_id = ? AND type = ?", settled.ID, model.CreditLedgerConsume).Find(&consumption).Error; err != nil {
				t.Fatal(err)
			}
			if len(consumption) != 1 || consumption[0].AccountID != balanceBefore.ID ||
				consumption[0].AmountMicrocredits != -settled.ActualAmountMicrocredits {
				t.Fatalf("%s task did not debit the authorized account exactly once", row.ConnectPlatform)
			}
			totalCharge += settled.ActualAmountMicrocredits
			if charges[row.ConnectPlatform] == nil {
				charges[row.ConnectPlatform] = make(map[int64]int)
			}
			charges[row.ConnectPlatform][settled.ActualAmountMicrocredits]++
		}
		for platform, expected := range expectedCharges {
			if !maps.Equal(charges[platform], expected) {
				t.Fatalf("expected charges %v for %s, got %v", expected, platform, charges[platform])
			}
		}
		var orderCount int64
		if err := db.Model(&model.BillingOrder{}).Where("user_id = ?", "alice").Count(&orderCount).Error; err != nil {
			t.Fatal(err)
		}
		if orderCount != int64(len(orders)+len(rows)) {
			t.Fatalf("candidate retries or project creation produced unexpected ledger entries, got %d total", orderCount)
		}
		var balanceAfter model.CreditAccount
		if err := db.First(&balanceAfter, "id = ?", balanceBefore.ID).Error; err != nil {
			t.Fatal(err)
		}
		if balanceAfter.AvailableMicrocredits != balanceBefore.AvailableMicrocredits-totalCharge ||
			balanceAfter.ReservedMicrocredits != balanceBefore.ReservedMicrocredits {
			t.Fatalf("candidate submissions changed the wallet by %d microcredits with %d remaining reserved", balanceBefore.AvailableMicrocredits-balanceAfter.AvailableMicrocredits, balanceAfter.ReservedMicrocredits)
		}
		t.Logf("Verified eleven distinct, attributed website settlements across eight candidates and a wallet debit of %d microcredits", totalCharge)
	})
}

func makeStudioFixtureVideo(t *testing.T) []byte {
	t.Helper()
	ctx, cancel := context.WithTimeout(t.Context(), 10*time.Second)
	defer cancel()
	cmd := exec.CommandContext(ctx, "ffmpeg", "-loglevel", "error", "-f", "lavfi", "-i", "color=blue:s=32x32:r=2", "-t", "4",
		"-c:v", "libx264", "-threads", "1", "-pix_fmt", "yuv420p", "-movflags", "frag_keyframe+empty_moov", "-f", "mp4", "pipe:1")
	var diagnostics bytes.Buffer
	cmd.Stderr = &diagnostics
	clip, err := cmd.Output()
	if err != nil {
		t.Fatalf("create synthetic test video with ffmpeg: %v: %s", err, diagnostics.String())
	}
	return clip
}

func seedStudioLiveModels(t *testing.T, db *gorm.DB, upstream string) {
	t.Helper()
	const fixtureModel = "gpt-image-1"
	profile := service.DefaultModelCapabilityConfigForModel(string(model.ChannelInterfaceOpenAIImage), fixtureModel)
	profile.Image.Size.Values = []string{"1024x1024", "1536x1024", "1024x1536"}
	profile.Image.Size.Default = "1024x1024"
	profile.Image.Size.AllowCustom = false
	profile.Image.Size.Presets = nil
	const fixtureVideoModel = "veo-fixture"
	const fixtureVideoProtocol = model.ChannelInterfaceGeminiVeo
	videoProfile := service.DefaultModelCapabilityConfigForModel(string(fixtureVideoProtocol), fixtureVideoModel)
	videoProfile.Video.References.MaxImages = 1
	videoProfile.Video.Duration.Selection = "enum"
	videoProfile.Video.Duration.Values = []int{4}
	videoProfile.Video.Duration.Default = 4
	videoProfile.Video.Ratios = []string{"16:9", "9:16"}
	videoProfile.Video.Resolutions = []string{"720p"}
	encode := func(value any) string {
		t.Helper()
		raw, err := json.Marshal(value)
		if err != nil {
			t.Fatal(err)
		}
		return string(raw)
	}
	for _, row := range []any{
		&model.User{ID: "alice", Username: "alice", Email: "alice@example.invalid", Role: model.UserRoleUser, Status: model.UserStatusActive},
		&model.User{ID: "bob", Username: "bob", Email: "bob@example.invalid", Role: model.UserRoleUser, Status: model.UserStatusActive},
		&model.CreditAccount{UserID: "alice", AvailableMicrocredits: 10_000},
		&model.SystemSetting{Key: "feature_availability", ValueJSON: `{"frontendModelsEnabled":false,"shortDramaEnabled":true,"ecommerceEnabled":true,"imageWorkbenchEnabled":true,"videoWorkbenchEnabled":true,"creditsEnabled":true}`},
		&model.ModelChannel{ID: "studio-e2e-channel", Scope: model.ChannelScopeSystem, Enabled: true, Name: "Local test provider", BaseURL: upstream, APIKey: "fixture-provider"},
		&model.ChannelModel{ID: "studio-e2e-channel-model", ChannelID: "studio-e2e-channel", ModelKey: fixtureModel, ProviderModelKey: fixtureModel, Capability: "image", Protocol: model.ChannelInterfaceOpenAIImage, Enabled: true, CapabilityConfigJSON: encode(profile), BillingMode: "fixed_request", PriceConfigured: true},
		&model.ChannelModelPriceTier{ID: "studio-e2e-tier", ChannelModelID: "studio-e2e-channel-model", SelectorKey: "{}", SelectorJSON: "{}", BillingMode: "fixed_request", UnitPriceMicrocredits: 100, PriceConfigured: true, Enabled: true},
		&model.ChannelModel{ID: "studio-e2e-video-channel-model", ChannelID: "studio-e2e-channel", ModelKey: fixtureVideoModel, ProviderModelKey: fixtureVideoModel, Capability: "video", Protocol: fixtureVideoProtocol, Enabled: true, CapabilityConfigJSON: encode(videoProfile), BillingMode: "per_second", PriceConfigured: true},
		&model.ChannelModelPriceTier{ID: "studio-e2e-video-tier", ChannelModelID: "studio-e2e-video-channel-model", SelectorKey: "{}", SelectorJSON: "{}", BillingMode: "per_second", UnitPriceMicrocredits: 50, PriceConfigured: true, Enabled: true},
		&model.ChannelModel{ID: "studio-e2e-music", ChannelID: "studio-e2e-channel", ModelKey: "studio-music", ProviderModelKey: "rhart-audio/suno-v6/single", DisplayName: "Music fixture", Capability: "audio", Protocol: "runninghub-standard-audio-suno", Enabled: true, BillingMode: "fixed_request", PriceConfigured: true},
		&model.PluginPlatformState{PluginID: "supdance-music-generation", Available: true},
		&model.ChannelModelPriceTier{ID: "studio-e2e-music-tier", ChannelModelID: "studio-e2e-music", SelectorKey: "{}", SelectorJSON: "{}", BillingMode: "fixed_request", UnitPriceMicrocredits: 300, PriceConfigured: true, Enabled: true},
		&model.ChannelModel{ID: "studio-e2e-missing-channel-model", ChannelID: "studio-e2e-channel", ModelKey: "missing-video", Capability: "video", Protocol: "custom-video", Enabled: true, CapabilityConfigJSON: encode(videoProfile), BillingMode: "per_second", PriceConfigured: true},
		&model.ChannelModelPriceTier{ID: "studio-e2e-missing-tier", ChannelModelID: "studio-e2e-missing-channel-model", SelectorKey: "{}", SelectorJSON: "{}", BillingMode: "per_second", UnitPriceMicrocredits: 50, PriceConfigured: true, Enabled: true},
	} {
		if err := db.Create(row).Error; err != nil {
			t.Fatal(err)
		}
	}
}
