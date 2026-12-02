// Package emailtpl 渲染系统邮件的 HTML 与纯文本正文。只做展示，不读写数据库、不发信。
//
// 邮件客户端（Gmail、Outlook、QQ 邮箱、Apple Mail）普遍不执行脚本、会剥离 <style> 和 SVG，
// 因此版式全部使用表格 + 行内样式，图表用带 bgcolor 的表格单元格绘制。
package emailtpl

import (
	"bytes"
	"html/template"
	"strings"

	"yingce/backend/internal/supdance/maillocale"
)

const (
	colorPage    = "#f4f4f6"
	colorCard    = "#ffffff"
	colorLine    = "#e6e6eb"
	colorText    = "#16161a"
	colorMuted   = "#6e6e78"
	colorFaint   = "#62626c"
	colorSurface = "#f6f6f8"
	colorAccent  = "#3b5bfd"
)

var funcs = template.FuncMap{
	"upper":        strings.ToUpper,
	"socialGroups": socialGroups,
}

const layoutHTML = `<!DOCTYPE html>
<html lang="{{.Locale}}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>{{.Title}}</title>
</head>
<body style="margin:0;padding:0;background:` + colorPage + `;-webkit-text-size-adjust:100%;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;mso-hide:all;">{{.Preheader}}&#8203;&#160;&#8203;&#160;&#8203;&#160;&#8203;&#160;&#8203;&#160;&#8203;&#160;&#8203;&#160;&#8203;&#160;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="` + colorPage + `" style="background:` + colorPage + `;">
<tr><td align="center" style="padding:40px 16px;">
<table{{if .UnifiedCard}} class="mail-unified-card"{{end}} role="presentation" width="{{.Width}}" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:{{.Width}}px;">
{{if .UnifiedCard}}
<tr><td bgcolor="` + colorCard + `" style="padding:20px 24px 0;border:1px solid ` + colorLine + `;border-bottom:0;border-radius:16px 16px 0 0;font-family:Arial,sans-serif;">
{{template "mail-logo" .}}
</td></tr>
<tr><td bgcolor="` + colorCard + `" style="border-right:1px solid ` + colorLine + `;border-left:1px solid ` + colorLine + `;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI','PingFang SC','Microsoft YaHei',Helvetica,Arial,sans-serif;color:` + colorText + `;">
{{.Body}}
</td></tr>
<tr><td bgcolor="` + colorCard + `" style="padding:24px 24px 20px;border-right:1px solid ` + colorLine + `;border-left:1px solid ` + colorLine + `;font-family:Arial,'Microsoft YaHei',sans-serif;font-size:12px;line-height:20px;color:` + colorFaint + `;">
{{.FooterNote}}
</td></tr>
{{template "brand-footer" .}}
{{else}}
<tr><td style="padding:0 4px 20px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI','PingFang SC','Hiragino Sans GB','Microsoft YaHei',Helvetica,Arial,sans-serif;">
{{template "mail-logo" .}}
</td></tr>
<tr><td bgcolor="` + colorCard + `" style="background:` + colorCard + `;border:1px solid ` + colorLine + `;border-radius:16px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI','PingFang SC','Hiragino Sans GB','Microsoft YaHei',Helvetica,Arial,sans-serif;color:` + colorText + `;">
{{.Body}}
</td></tr>
<tr><td style="padding:24px 8px 0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI','PingFang SC','Microsoft YaHei',Helvetica,Arial,sans-serif;font-size:12px;line-height:20px;color:` + colorFaint + `;text-align:center;">
{{.FooterNote}}{{if not .Profile.Description}}<br>{{if .SupportEmail}}<a href="mailto:{{.SupportEmail}}" style="color:` + colorMuted + `;">{{.SupportEmail}}</a><br>{{end}}{{if .Footer}}{{.Footer}}{{else}}&copy; {{.Brand}}{{end}}{{end}}
</td></tr>
{{if .Profile.Description}}{{template "brand-footer" .}}{{end}}
{{end}}
</table>
</td></tr>
</table>
</body>
</html>
{{define "mail-logo"}}
<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
{{if .LogoURL}}<td{{if not .UnifiedCard}} style="padding:0 0 0 4px;"{{end}}><img src="{{.LogoURL}}"{{if .Profile.WordmarkURL}} data-email-brand-image="true"{{end}} alt="{{.Brand}} Logo" height="32" style="height:32px;width:auto;max-width:160px;display:block;"></td>{{end}}
{{if or (not .LogoURL) (not .Profile.WordmarkURL)}}<td style="font-size:15px;font-weight:600;color:` + colorText + `;letter-spacing:0.2px;">{{.Brand}}</td>{{end}}
</tr></table>
{{end}}`

var layoutTemplate = template.Must(template.New("layout").Funcs(funcs).Parse(layoutHTML + brandFooterHTML))

type layoutData struct {
	Locale       string
	Title        string
	Preheader    string
	Brand        string
	BrandInitial string
	Width        int
	Body         template.HTML
	FooterNote   string
	LogoURL      string
	SupportEmail string
	Footer       string
	Profile      FooterProfile
	UnifiedCard  bool
}

type SocialLink struct {
	Label   string `json:"label"`
	URL     string `json:"url"`
	IconURL string `json:"iconUrl,omitempty"`
}

type FooterFeature struct {
	Label       string
	Description string
	URL         string
}

type FooterProfile struct {
	WordmarkURL    string          `json:"wordmarkUrl,omitempty"`
	HomeURL        string          `json:"homeUrl,omitempty"`
	Slogan         string          `json:"slogan"`
	Description    string          `json:"description"`
	Community      string          `json:"community"`
	Links          []SocialLink    `json:"links,omitempty"`
	FeatureHeading string          `json:"-"`
	Features       []FooterFeature `json:"-"`
}

// Message accepts only server-rendered, escaped body fragments. Never pass operator HTML.
type Message struct {
	Locale, Brand, LogoURL, SupportEmail, Footer, Title, Preheader, Body, FooterNote string
	Profile                                                                          FooterProfile
	UnifiedCard                                                                      bool
}

func RenderMessage(m Message) (string, error) {
	return renderLayout(layoutData{Locale: m.Locale, Brand: m.Brand, LogoURL: m.LogoURL, SupportEmail: m.SupportEmail, Footer: m.Footer, Title: m.Title, Preheader: m.Preheader, Body: template.HTML(m.Body), FooterNote: m.FooterNote, Profile: m.Profile, UnifiedCard: m.UnifiedCard, Width: 600})
}

func renderLayout(data layoutData) (string, error) {
	data.Locale = maillocale.Resolve(data.Locale)
	if data.Width == 0 {
		data.Width = 560
	}
	data.BrandInitial = brandInitial(data.Brand)
	var out bytes.Buffer
	if err := layoutTemplate.Execute(&out, data); err != nil {
		return "", err
	}
	return out.String(), nil
}

func renderPart(tpl *template.Template, data any) (template.HTML, error) {
	var out bytes.Buffer
	if err := tpl.Execute(&out, data); err != nil {
		return "", err
	}
	// 片段由 html/template 渲染，变量已按上下文转义。
	return template.HTML(out.String()), nil
}

func brandInitial(brand string) string {
	for _, r := range strings.TrimSpace(brand) {
		return strings.ToUpper(string(r))
	}
	return "·"
}
