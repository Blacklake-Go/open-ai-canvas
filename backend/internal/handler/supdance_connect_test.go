package handler

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"path/filepath"
	"strings"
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
	"yingce/backend/internal/supdance/connectorigin"
)

func TestSupDanceConnectAttribution(t *testing.T) {
	t.Setenv("REDIS_URL", "")
	gin.SetMode(gin.TestMode)
	dir := t.TempDir()
	db, err := gorm.Open(sqlite.Open(filepath.Join(dir, "connect.sqlite")), &gorm.Config{Logger: logger.Default.LogMode(logger.Silent)})
	if err != nil {
		t.Fatal(err)
	}
	conn, err := db.DB()
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = conn.Close() })
	if err := database.MigrateSchema(db); err != nil {
		t.Fatal(err)
	}
	create := func(row any) {
		t.Helper()
		if err := db.Create(row).Error; err != nil {
			t.Fatal(err)
		}
	}
	create(&model.User{ID: "admin", Username: "admin", Role: model.UserRoleAdmin, Status: model.UserStatusActive})
	create(&model.AuthSession{ID: "admin-session", UserID: "admin", TokenHash: auth.HashToken("test-token"), ExpiresAt: time.Now().Add(time.Hour)})
	create(&model.SystemSetting{Key: "registration", ValueJSON: `{"enabled":true,"emailVerificationRequired":false}`})
	repo := repository.New(db)
	svc := service.New(repo, dir)
	t.Cleanup(func() { _ = svc.Close() })
	previousRuntime := runtimeService
	runtimeService = svc
	t.Cleanup(func() { runtimeService = previousRuntime })
	engine := gin.New()
	api := engine.Group("/api")
	RegisterAuthRoutes(api, svc)
	registerSupDanceConnectRoutes(api, svc)
	request := func(method, path, body string, headers map[string]string, cookies ...*http.Cookie) *http.Response {
		t.Helper()
		req := httptest.NewRequest(method, "https://supdance.test"+path, strings.NewReader(body))
		if body != "" {
			req.Header.Set("Content-Type", "application/json")
		}
		for key, value := range headers {
			req.Header.Set(key, value)
		}
		for _, cookie := range cookies {
			req.AddCookie(cookie)
		}
		res := httptest.NewRecorder()
		engine.ServeHTTP(res, req)
		return res.Result()
	}
	const start = "/api/public/ai-connect/start?platform=workbuddy&surface=buddy_app&destination=workspace"
	const otherStart = "/api/public/ai-connect/start?platform=qoder&surface=oauth&destination=login"
	admin := &http.Cookie{Name: service.SessionCookieName, Value: "admin-session.test-token"}
	if res := request("GET", start, "", map[string]string{"Sec-Purpose": "prefetch"}); len(res.Cookies()) != 0 || res.StatusCode != http.StatusSeeOther {
		t.Fatalf("prefetch response = %d (%v)", res.StatusCode, res.Cookies())
	}
	if res := request("GET", otherStart, "", nil, admin); len(res.Cookies()) != 0 {
		t.Fatal("authenticated visit added acquisition cookie")
	}
	res := request("GET", start, "", nil)
	destination, err := url.Parse(res.Header.Get("Location"))
	if err != nil || res.StatusCode != http.StatusSeeOther || destination.Path != "/ai-connect-workbuddy/workspace" || destination.Query().Get("utm_content") != "buddy_app" {
		t.Fatalf("workspace destination = %v (%d)", destination, res.StatusCode)
	}
	cookies := res.Cookies()
	if len(cookies) != 1 || cookies[0].Name != connectorigin.CookieName || !cookies[0].HttpOnly || !cookies[0].Secure || cookies[0].SameSite != http.SameSiteLaxMode {
		t.Fatalf("origin cookie flags: %v", cookies)
	}
	firstTouch := cookies[0]
	if res := request("GET", otherStart, "", nil, firstTouch); len(res.Cookies()) != 0 {
		t.Fatal("first touch should be preserved")
	}
	if res := request("GET", start+"x", "", nil); res.StatusCode != 400 || res.Header.Get("Location") != "" {
		t.Fatal("unsupported destination accepted")
	}
	registration, err := json.Marshal(map[string]any{"username": "connectuser", "password": "Local" + "Connect-Test-47", "acceptedTerms": true})
	if err != nil {
		t.Fatal(err)
	}
	res = request("POST", "/api/auth/register", string(registration), nil, firstTouch)
	if res.StatusCode != 200 {
		var payload map[string]any
		_ = json.NewDecoder(res.Body).Decode(&payload)
		t.Fatalf("registration status %d: %v", res.StatusCode, payload)
	}
	var userCookie *http.Cookie
	var cleared bool
	for _, cookie := range res.Cookies() {
		if cookie.Name == service.SessionCookieName {
			userCookie = cookie
		}
		if cookie.Name == connectorigin.CookieName {
			cleared = cookie.MaxAge < 0
		}
	}
	if userCookie == nil || !cleared {
		t.Fatal("successful signup must issue a session and clear the acquisition cookie")
	}
	user, err := repo.UserByUsername("connectuser")
	if err != nil {
		t.Fatal(err)
	}
	var acquisition model.SupDanceConnectAcquisition
	if err := db.First(&acquisition, "user_id = ?", user.ID).Error; err != nil {
		t.Fatal(err)
	}
	if acquisition.Platform != "workbuddy" || acquisition.Surface != "buddy_app" || acquisition.TouchAt.After(acquisition.AcquiredAt) {
		t.Fatalf("acquisition = %+v", acquisition)
	}
	const endpoint = "/api/admin/ai-connect/overview"
	if res := request("GET", endpoint, "", nil, userCookie); res.StatusCode != http.StatusForbidden {
		t.Fatalf("non-admin report status = %d", res.StatusCode)
	}
	for _, id := range []string{"settled", "pending"} {
		create(&model.PaymentOrder{ID: id, UserID: user.ID, IdempotencyKey: id, MerchantOrderNo: id, ProviderID: "test-provider",
			Status: model.PaymentOrderPending, AmountFen: 900, Currency: "CNY", ChargeAmountFen: 123, ChargeCurrency: "USD", CreditsMicrocredits: 1_000_000})
	}
	evidence := repository.PaymentEvidence{AmountFen: 123, Currency: "USD", ProviderTradeNo: "test-verified-trade"}
	for i := 0; i < 2; i++ {
		if _, granted, err := repo.CompletePaymentOrder("test-provider", "settled", evidence); err != nil || granted != (i == 0) {
			t.Fatalf("credit attempt %d: %v %v", i, granted, err)
		}
	}
	now := time.Now().In(time.FixedZone("UTC+08", 8*60*60))
	first := now.Add(-time.Minute)
	create(&model.Task{ID: "first", UserID: user.ID, ConnectPlatform: "workbuddy", Status: model.TaskStatusFailed, CreatedAt: first, CompletedAt: &now})
	create(&model.Task{ID: "second", UserID: user.ID, ConnectPlatform: "workbuddy", Status: model.TaskStatusSucceeded, CreatedAt: now, CompletedAt: &now})
	create(&model.Task{ID: "site-only", UserID: user.ID, Status: model.TaskStatusSucceeded, CreatedAt: now, CompletedAt: &now})
	snapshot := filepath.Join(dir, "host.json")
	t.Setenv("SUPDANCE_CONNECT_HOST_METRICS_FILE", snapshot)
	if err := os.WriteFile(snapshot, []byte(`{"asOf":1700000000,"platforms":[{"platform":"workbuddy","pluginInstalls":0,"authStarted":2,"authCompleted":1,"tools":{"day7":{"eligible":1,"returned":1},"day30":{"eligible":0,"returned":0}}}]}`), 0600); err != nil {
		t.Fatal(err)
	}
	res = request("GET", endpoint, "", nil, admin)
	var response struct {
		Code int
		Data struct {
			Platforms []struct {
				Platform               string
				Registrations          int
				RegistrationsBySurface map[string]int
				PurchaseCompleted      int
				Purchasers             int
				RevenueMinorByCurrency map[string]int
				GenerationCount        int
				GenerationSucceeded    int
				GenerationFailed       int
				FirstGenerationDone    int
				FirstGenerationPassed  int
			}
			Host struct {
				Platforms []struct {
					PluginInstalls    *int
					PluginImpressions *int
				}
			}
		}
	}
	if err := json.NewDecoder(res.Body).Decode(&response); err != nil || res.StatusCode != 200 || response.Code != 0 || len(response.Data.Platforms) != 9 {
		t.Fatalf("overview response: status %d, code %d, %v", res.StatusCode, response.Code, err)
	}
	for _, row := range response.Data.Platforms {
		if row.Platform != "workbuddy" {
			if row.Registrations != 0 || row.GenerationCount != 0 || row.PurchaseCompleted != 0 {
				t.Fatalf("cross-channel attribution: %+v", row)
			}
			continue
		}
		if row.Registrations != 1 || row.RegistrationsBySurface["buddy_app"] != 1 || row.PurchaseCompleted != 1 || row.Purchasers != 1 ||
			row.RevenueMinorByCurrency["USD"] != 123 || row.GenerationCount != 2 || row.GenerationSucceeded != 1 || row.GenerationFailed != 1 ||
			row.FirstGenerationDone != 1 || row.FirstGenerationPassed != 0 {
			t.Fatalf("WorkBuddy metrics: %+v", row)
		}
	}
	host := response.Data.Host.Platforms
	if len(host) != 1 || host[0].PluginInstalls == nil || *host[0].PluginInstalls != 0 || host[0].PluginImpressions != nil {
		t.Fatalf("host should preserve missing and zero distinctly: %+v", host)
	}
}
