package handler

import (
	"net/http"
	"net/url"
	"strings"

	"github.com/gin-gonic/gin"

	"yingce/backend/internal/service"
	"yingce/backend/internal/supdance/connectorigin"
)

func registerSupDanceConnectRoutes(api *gin.RouterGroup, svc *service.Service) {
	api.GET("/public/ai-connect/start", func(c *gin.Context) {
		c.Header("Cache-Control", "no-store")
		c.Header("Referrer-Policy", "same-origin")
		platform := c.Query("platform")
		destination := "/create"
		surface := c.DefaultQuery("surface", "integrations")
		if !connectorigin.ValidPlatform(platform) || !connectorigin.ValidSurface(surface) {
			failService(c, service.BadAuthRequest("无效的 AI Connect 来源"))
			return
		}
		switch c.Query("destination") {
		case "", "create":
		case "login":
			destination = "/login"
		case "workspace":
			destination = "/ai-connect-" + platform + "/workspace"
			if platform == "chatgpt" {
				destination = "/gpt-codex/workspace"
			}
		default:
			failService(c, service.BadAuthRequest("无效的 AI Connect 目标"))
			return
		}
		// A first-party navigation is an acquisition touch. Prefetches and subresources never set it.
		mode := c.GetHeader("Sec-Fetch-Mode")
		prefetch := strings.Contains(strings.ToLower(c.GetHeader("Sec-Purpose")+" "+c.GetHeader("Purpose")), "prefetch")
		if !prefetch && (mode == "" || mode == "navigate") {
			var existing string
			existing, _ = c.Cookie(connectorigin.CookieName)
			if session := sessionCookie(c); session == "" {
				setSupDanceConnectOrigin(c, svc, existing, platform, surface)
			} else if _, err := currentUser(c, svc); err != nil {
				setSupDanceConnectOrigin(c, svc, existing, platform, surface)
			}
		}
		query := url.Values{"utm_source": {platform}, "utm_medium": {"ai_connector"}, "utm_content": {surface}}
		c.Redirect(http.StatusSeeOther, destination+"?"+query.Encode())
	})
	api.GET("/admin/ai-connect/overview", func(c *gin.Context) {
		c.Header("Cache-Control", "no-store")
		actor, err := currentUser(c, svc)
		if err != nil {
			failService(c, err)
			return
		}
		result, err := svc.AdminSupDanceConnect(c.Request.Context(), actor, c.Query("from"), c.Query("to"))
		if err != nil {
			failService(c, err)
			return
		}
		ok(c, result)
	})
}

func setSupDanceConnectOrigin(c *gin.Context, svc *service.Service, existing, platform, surface string) {
	value, err := svc.SupDanceConnectOriginCookie(existing, platform, surface)
	if err != nil {
		c.Error(err)
		return
	}
	if value != "" {
		writeSupDanceConnectCookie(c, value, int(connectorigin.Lifetime.Seconds()))
	}
}

func writeSupDanceConnectCookie(c *gin.Context, value string, age int) {
	secure := c.Request.TLS != nil || strings.EqualFold(strings.TrimSpace(c.GetHeader("X-Forwarded-Proto")), "https")
	http.SetCookie(c.Writer, &http.Cookie{
		Name: connectorigin.CookieName, Value: value, Path: "/", MaxAge: age,
		HttpOnly: true, Secure: secure, SameSite: http.SameSiteLaxMode,
	})
}
