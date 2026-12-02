package emailtpl

const (
	// The managed About page's dark footer palette, flattened for email clients.
	footerBackground = "#0a0a09"
	footerInk        = "#f5f4f0"
	footerMuted      = "#aaa9a6"
	footerSubtle     = "#777675"
	footerSand       = "#d0cbbc"
	footerButton     = "#191918"
	footerLine       = "#30302f"
	footerSans       = "Inter,'SF Pro Display','PingFang SC','Hiragino Sans GB','Microsoft YaHei',system-ui,-apple-system,'Segoe UI',sans-serif"
	footerMono       = "'JetBrains Mono','Geist Mono',SFMono-Regular,Menlo,Consolas,monospace"
)

const brandFooterHTML = `{{define "brand-footer"}}
<tr><td{{if not .UnifiedCard}} style="padding-top:20px;"{{end}}>
<table class="mail-brand-footer" role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="` + footerBackground + `" style="background:` + footerBackground + `;border-radius:{{if .UnifiedCard}}0 0 16px 16px{{else}}16px{{end}};">
<tr><td align="left" style="padding:{{if .UnifiedCard}}20px 24px 18px{{else}}32px 24px 24px{{end}};color:` + footerInk + `;font-family:` + footerSans + `;">
{{if not .UnifiedCard}}
<p style="margin:0;font-size:22px;line-height:40px;font-weight:600;color:` + footerInk + `;">
{{if .Profile.HomeURL}}<a href="{{.Profile.HomeURL}}" style="display:inline-block;vertical-align:top;color:` + footerInk + `;text-decoration:none;">{{end}}
{{if .Profile.WordmarkURL}}<img src="{{.Profile.WordmarkURL}}" data-email-brand-image="true" alt="{{.Brand}}" width="180" height="40" style="display:block;width:180px;height:40px;">
{{else}}{{.Brand}}{{end}}{{if .Profile.HomeURL}}</a>{{end}}
</p>
{{end}}
<p style="margin:{{if .UnifiedCard}}0;line-height:22px{{else}}18px 0 0;max-width:340px;line-height:23px{{end}};font-size:13.5px;color:` + footerMuted + `;">{{if .Profile.Slogan}}{{.Profile.Slogan}} · {{end}}{{.Profile.Description}}</p>
{{if .SupportEmail}}<p style="margin:{{if .UnifiedCard}}6px{{else}}14px{{end}} 0 0;font:12px/19px ` + footerMono + `;"><a href="mailto:{{.SupportEmail}}" style="color:` + footerSand + `;text-decoration:none;">{{.SupportEmail}}</a></p>{{end}}
{{if .Profile.Links}}<p style="margin:{{if .UnifiedCard}}14px{{else}}24px{{end}} 0 0;font:11px/18px ` + footerMono + `;letter-spacing:.66px;text-transform:uppercase;color:{{if .UnifiedCard}}` + footerMuted + `{{else}}` + footerSubtle + `{{end}};">{{.Profile.Community}}</p>
<div style="margin-top:{{if .UnifiedCard}}8px{{else}}10px{{end}};font-size:0;line-height:0;">
{{- range socialGroups .Profile.Links -}}
<span style="display:inline-block;vertical-align:top;white-space:nowrap;">{{- range . -}}
{{if .IconURL}}<a href="{{.URL}}" title="{{.Label}}" aria-label="{{.Label}}" style="display:inline-block;margin:0 8px 8px 0;width:34px;height:34px;line-height:34px;text-align:center;vertical-align:top;border:1px solid ` + footerLine + `;border-radius:12px;background:` + footerButton + `;color:` + footerMuted + `;text-decoration:none;"><img src="{{.IconURL}}" data-email-brand-image="true" alt="{{.Label}}" width="17" height="17" style="display:inline-block;vertical-align:middle;width:17px;height:17px;font-size:9px;line-height:17px;color:` + footerMuted + `;"></a>
{{else}}<a href="{{.URL}}" style="display:inline-block;margin:0 8px 8px 0;font-size:12px;line-height:24px;color:` + footerMuted + `;">{{.Label}}</a>{{end}}
{{- end -}}</span><wbr>
{{- end -}}
</div>{{end}}
<p style="margin:{{if .UnifiedCard}}6px 0 0;padding-top:10px{{else}}16px 0 0;padding-top:14px{{end}};border-top:1px solid ` + footerLine + `;font:11px/18px ` + footerMono + `;color:{{if .UnifiedCard}}` + footerMuted + `{{else}}` + footerSubtle + `{{end}};">{{if .Footer}}{{.Footer}}{{else}}&copy; {{.Brand}}{{end}}</p>
</td></tr></table></td></tr>
{{end}}`

func socialGroups(links []SocialLink) [][]SocialLink {
	// Keep the desktop row while allowing narrow clients to wrap at group boundaries.
	var groups [][]SocialLink
	for start := 0; start < len(links); start += 4 {
		groups = append(groups, links[start:min(start+4, len(links))])
	}
	return groups
}
