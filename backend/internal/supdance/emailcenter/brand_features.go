package emailcenter

import (
	"net/url"

	"yingce/backend/internal/emailtpl"
	"yingce/backend/internal/supdance/maillocale"
)

func studioFooterFeatures(siteURL, locale string) []emailtpl.FooterFeature {
	site, err := url.Parse(siteURL)
	if err != nil || site.Scheme != "https" || site.Host == "" || site.User != nil || site.RawQuery != "" || site.Fragment != "" {
		return nil
	}
	entries := [...]struct{ key, path string }{
		{"brand_feature_canvas", "/canvas"},
		{"brand_feature_image", "/toolbox/image"},
		{"brand_feature_video", "/toolbox/video"},
		{"brand_feature_music", "/toolbox/music"},
		// World Engine is launched inside an open canvas project.
		{"brand_feature_world", "/canvas"},
		{"brand_feature_drama", "/projects"},
	}
	features := make([]emailtpl.FooterFeature, 0, len(entries))
	for _, entry := range entries {
		features = append(features, emailtpl.FooterFeature{
			Label:       maillocale.Text(locale, entry.key),
			Description: maillocale.Text(locale, entry.key+"_detail"),
			URL:         site.JoinPath(entry.path).String(),
		})
	}
	return features
}
