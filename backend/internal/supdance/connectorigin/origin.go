package connectorigin

import (
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/base64"
	"strconv"
	"strings"
	"time"
)

const CookieName = "supdance_connect_origin"

const Lifetime = 30 * 24 * time.Hour

var platforms = [...]string{"doubao", "workbuddy", "grok", "deepseek", "qoder", "antigravity", "trae", "traework", "chatgpt"}

type Touch struct {
	Platform string
	Surface  string
	At       time.Time
}

type platformContextKey struct{}

func WithPlatform(ctx context.Context, platform string) context.Context {
	if !ValidPlatform(platform) {
		return ctx
	}
	return context.WithValue(ctx, platformContextKey{}, platform)
}

func Platform(ctx context.Context) string {
	platform, _ := ctx.Value(platformContextKey{}).(string)
	return platform
}

func Platforms() []string {
	return append([]string(nil), platforms[:]...)
}

func ValidPlatform(value string) bool {
	for _, platform := range platforms {
		if value == platform {
			return true
		}
	}
	return false
}

func ValidSurface(value string) bool {
	switch value {
	case "integrations", "oauth", "connector", "buddy_app", "buddy_menu", "expert", "skill":
		return true
	}
	return false
}

func Sign(touch Touch, key []byte) string {
	body := touch.Platform + "." + touch.Surface + "." + strconv.FormatInt(touch.At.Unix(), 10)
	return body + "." + base64.RawURLEncoding.EncodeToString(signature(body, key))
}

func Verify(value string, key []byte, now time.Time) Touch {
	if len(value) > 160 {
		return Touch{}
	}
	parts := strings.Split(value, ".")
	if len(parts) != 4 || !ValidPlatform(parts[0]) || !ValidSurface(parts[1]) {
		return Touch{}
	}
	seconds, err := strconv.ParseInt(parts[2], 10, 64)
	if err != nil {
		return Touch{}
	}
	at := time.Unix(seconds, 0).UTC()
	if at.After(now) || !at.Add(Lifetime).After(now) {
		return Touch{}
	}
	body := strings.Join(parts[:3], ".")
	provided, err := base64.RawURLEncoding.DecodeString(parts[3])
	if err != nil || !hmac.Equal(provided, signature(body, key)) {
		return Touch{}
	}
	return Touch{Platform: parts[0], Surface: parts[1], At: at}
}

func signature(body string, key []byte) []byte {
	mac := hmac.New(sha256.New, key)
	mac.Write([]byte("supdance-connect-origin.v1\x00" + body))
	return mac.Sum(nil)
}
