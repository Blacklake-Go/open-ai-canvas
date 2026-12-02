package app

import (
	"bytes"
	"crypto/sha256"
	"embed"
	"encoding/hex"
	"image"
	"image/color"
	"image/png"
	"net/http"
	"sync"
	"time"

	_ "golang.org/x/image/webp"

	"yingce/backend/internal/kernel"
	"yingce/backend/internal/model"
)

// Keep the embedded artwork byte-for-byte with web/public/supdance-footer-logo.png.
//
//go:embed supdance-footer-logo.png
var supDanceFooterMailLogo []byte

// PNG exports of the site's original social icons.
//
//go:embed email_footer_icons/*.png
var supDanceEmailFooterImages embed.FS

// The dark site footer renders the same wordmark with invert(1). Bake the
// corresponding RGB inversion into an email-safe PNG with the original alpha.
var supDanceDarkFooterLogo = sync.OnceValues(func() ([]byte, error) {
	src, err := png.Decode(bytes.NewReader(supDanceFooterMailLogo))
	if err != nil {
		return nil, err
	}
	result := image.NewNRGBA(src.Bounds())
	for y := src.Bounds().Min.Y; y < src.Bounds().Max.Y; y++ {
		for x := src.Bounds().Min.X; x < src.Bounds().Max.X; x++ {
			pixel := color.NRGBAModel.Convert(src.At(x, y)).(color.NRGBA)
			pixel.R, pixel.G, pixel.B = 255-pixel.R, 255-pixel.G, 255-pixel.B
			result.SetNRGBA(x, y, pixel)
		}
	}
	var out bytes.Buffer
	if err := png.Encode(&out, result); err != nil {
		return nil, err
	}
	return out.Bytes(), nil
})

func addEmailBrandImage(assets *[]model.SupDanceEmailBrandAsset, siteURL string, data []byte, kind string) string {
	hash := sha256.Sum256(data)
	id := hex.EncodeToString(hash[:])
	*assets = append(*assets, model.SupDanceEmailBrandAsset{ID: id, ContentType: kind, Data: data, CreatedAt: time.Now()})
	if siteURL == "" {
		return ""
	}
	return siteURL + "/api/public/email-center/brand/" + id
}

// The site permits WebP. Encode that same graphic as PNG for mail, retaining
// dimensions, aspect ratio and transparency rather than substituting a mark.
func normalizeMailLogo(data []byte) ([]byte, string, error) {
	kind := http.DetectContentType(data)
	if kind == "image/webp" {
		config, _, err := image.DecodeConfig(bytes.NewReader(data))
		if err != nil || config.Width < 1 || config.Height < 1 || int64(config.Width)*int64(config.Height) > 16_000_000 {
			return nil, "", kernel.BadAuthRequest("站点 Logo 图片无效或像素过大")
		}
		graphic, _, err := image.Decode(bytes.NewReader(data))
		if err != nil {
			return nil, "", err
		}
		var out bytes.Buffer
		if err := png.Encode(&out, graphic); err != nil {
			return nil, "", err
		}
		if out.Len() > int(appearanceLogoMaxBytes) {
			return nil, "", kernel.BadAuthRequest("邮件 Logo 超出限制")
		}
		return out.Bytes(), "image/png", nil
	}
	if kind != "image/png" && kind != "image/jpeg" && kind != "image/gif" {
		return nil, "", kernel.BadAuthRequest("邮件 Logo 格式无效")
	}
	return data, kind, nil
}
