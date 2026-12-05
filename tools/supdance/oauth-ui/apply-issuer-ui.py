#!/usr/bin/env python3
"""Apply the authorization theme to the issuer templates in source or a pinned release."""

import argparse
import base64
import re
from pathlib import Path


def replace_once(text, old, new):
    if text.count(old) != 1:
        raise ValueError(f"Expected one occurrence of {old[:100]!r}")
    return text.replace(old, new, 1)


def replace_match(text, pattern, replacement):
    if len(re.findall(pattern, text, flags=re.S)) != 1:
        raise ValueError(f"Expected one match for {pattern[:100]!r}")
    return re.sub(pattern, lambda match: replacement(match), text, count=1, flags=re.S)


def apply_theme(source, css, mark):
    image = f'data:image/png;base64,{base64.b64encode(mark).decode("ascii")}'
    constants = f'''
const SITE_MARK = "{image}";
const AUTH_HEADER = `<header class="auth-header"><a class="auth-brand" href="https://www.supdance.com/" aria-label="SupDance 首页"><img src="${{SITE_MARK}}" alt="" width="24" height="24"><span>SupDance</span></a></header>`;
const AUTH_FOOTER = `<footer><nav class="auth-footer" aria-label="SupDance 政策"><a href="https://www.supdance.com/openai-plugin/privacy" target="_blank" rel="noopener noreferrer">隐私政策</a><a href="https://www.supdance.com/openai-plugin/terms" target="_blank" rel="noopener noreferrer">服务条款</a><a href="https://www.supdance.com/openai-plugin/support" target="_blank" rel="noopener noreferrer">获取支持</a></nav></footer>`;
'''
    source = replace_match(
        source,
        r"(?:var|const) BASE_STYLES = `\n.*?\n`;",
        lambda _: f"const BASE_STYLES = `\n{css}\n`;\n{constants}",
    )
    consent_start = source.index("function renderConsentHtml")
    signin_start = source.index("function renderSignInHtml", consent_start)
    signin_end = source.index("</html>`;", signin_start) + len("</html>`;")
    consent = source[consent_start:signin_start]
    signin = source[signin_start:signin_end]

    def page_shell(template, card_class):
        template = replace_match(
            template,
            r'<body>\n  <main class="[^"]+">',
            lambda _: f'<body>\n  ${{AUTH_HEADER}}\n  <main class="auth-main">\n  <section class="auth-card {card_class}" aria-labelledby="auth-title">',
        )
        template = replace_match(
            template,
            r'    <div class="footer-area">.*?</main>',
            lambda _: '  </section>\n  </main>\n  ${AUTH_FOOTER}',
        )
        return replace_once(
            template, '  <style>${BASE_STYLES}</style>',
            '  <meta name="theme-color" content="#151517">\n'
            '  <link rel="icon" href="${SITE_MARK}">\n'
            '  <style>${BASE_STYLES}</style>',
        )

    consent = page_shell(consent, "auth-card--consent")
    consent = replace_match(
        consent,
        r'    <div class="connector-header">.*?<div class="account-bar">',
        lambda _: '''    <div class="connector-header" aria-hidden="true">
      <span class="app-badge app-icon"><img src="${SITE_MARK}" alt="" width="28" height="28"></span>
      <span class="connector-link">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 12h14m-6-6 6 6-6 6"/></svg>
      </span>
      <span class="app-badge app-icon">${clientIcon}</span>
    </div>

    <h1 id="auth-title">${isLogin ? "确认 SupDance 账号" : "授权 " + escapeHtml(clientName)}</h1>
    <p class="subtitle">${isLogin ? "使用以下 SupDance 账号继续连接 " + escapeHtml(clientName) + "。" : "查看此应用申请的访问权限。"}</p>

    <div class="auth-account">''',
    )
    consent = replace_match(consent, r'      <div class="status-pill">.*?</div>\n', lambda _: "")
    consent = replace_once(consent, '<div class="scope-item">', '<li class="scope-item">')
    consent = replace_once(consent, '<div class="scope-icon-wrap">', '<div class="scope-icon-wrap" aria-hidden="true">')
    consent = replace_match(
        consent,
        r'<div class="scope-header">.*?</div>\n +<div class="scope-desc">',
        lambda _: '<strong>${escapeHtml(detail.titleZh)}</strong>\n          <div class="scope-desc">',
    )
    consent = replace_match(
        consent, r'(\$\{escapeHtml\(detail.descZh\)\}</div>\n +</div>\n +)</div>',
        lambda match: match[1] + '</li>',
    )
    consent = replace_match(
        consent,
        r'    <div class="permissions-container">.*?</div>\n +\$\{permissionsHtml\}\n    </div>',
        lambda _: '''    ${permissions.length ? `<section class="permissions-container" aria-labelledby="auth-permissions">
      <h2 class="scope-heading" id="auth-permissions">申请访问权限</h2>
      <ul class="scope-list" role="list">${permissionsHtml}</ul>
    </section>` : ""}''',
    )
    consent = replace_match(
        consent,
        r'    <div class="security-banner">.*?\n    </div>',
        lambda _: '''    ${permissions.includes("canvas:write") ? `<div class="security-banner">
      <span class="security-icon" aria-hidden="true">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/></svg>
      </span>
      <div class="security-content">提交画布改动时，还需在 SupDance 确认具体内容。</div>
    </div>` : ""}''',
    )
    consent = replace_once(consent, '<div class="actions-row">', '<div class="auth-actions">')

    signin = page_shell(signin, "auth-card--signin")
    signin = replace_once(signin, '<div class="lock-icon-wrap">', '<div class="app-icon" aria-hidden="true">')
    signin = signin.replace("登录 Supdance 创作账户", "登录 SupDance 账号")
    signin = replace_once(signin, '<h1 class="title">', '<h1 id="auth-title">')
    signin = replace_once(signin, '<div class="auth-btn-stack">', '<div class="auth-actions auth-actions--stack">')
    signin = replace_once(
        signin, '<p>连接 MCP 短剧创作与智能画布能力前，请先登录你的 Supdance 账户。登录成功后返回此窗口即可继续完成连接授权。</p>',
        '<p class="auth-subtitle">在新标签页登录 SupDance，完成后回到此页继续授权。</p>',
    )
    source = source[:consent_start] + consent + signin + source[signin_end:]
    if "No active connections / 暂无授权" in source:
        source = replace_match(
            source,
            r'`<!doctype html><html lang="en">.*?No active connections / 暂无授权.*?</html>`',
            lambda _: '''`<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#151517">
  <title>已授权连接 - SupDance</title>
  <link rel="icon" href="${SITE_MARK}">
  <style>${BASE_STYLES}</style>
</head>
<body>
  ${AUTH_HEADER}
  <main class="auth-main">
    <section class="auth-card auth-card--consent auth-card--connections" aria-labelledby="auth-title">
      <h1 id="auth-title">已授权连接</h1>
      ${items ? `<p class="auth-subtitle">解除后，该应用需要重新授权才能访问。</p><ul class="scope-list" role="list">${items}</ul>` : '<p class="auth-subtitle">暂无已授权的应用。</p>'}
    </section>
  </main>
  ${AUTH_FOOTER}
</body>
</html>`''',
        )
        source = replace_once(
            source, '<li>${connect.platform.name} <form method="post">',
            '<li class="scope-item"><strong>${connect.platform.name}</strong><form method="post">',
        )
        source = replace_once(
            source, '<button>Disconnect / 解除授权</button>',
            '<button type="submit" class="btn btn-secondary">解除授权</button>',
        )
    # Keep JSON/protocol errors and form-submission errors in their existing formats.
    if "function renderPage(" in source:
        # With no-referrer, browsers submit an opaque Origin for HTML forms.
        # same-origin preserves the issuer's strict Origin validation and omits cross-origin referrers.
        source = replace_once(
            source, "return renderPage(res, renderConsentHtml({",
            'res.setHeader("Referrer-Policy", "same-origin");\n      return renderPage(res, renderConsentHtml({',
        )
        message = 'reply(res, status, status === 400 ? "Authorization expired. Start again." : "Supdance authorization is temporarily unavailable.");'
        source = replace_once(
            source,
            f'if (!res.headersSent)\n        {message}\n      else',
            'if (!res.headersSent) {\n'
            '        const requestPath = (req.url || "").split("?")[0];\n'
            '        const interactionPath = /^(?:.*\\/supdance-auth)?\\/interaction\\/[\\w-]{1,128}$/.test(requestPath);\n'
            '        if (req.method === "GET" && interactionPath) {\n'
            '          const title = status === 400 ? "授权请求已失效" : "暂时无法完成授权";\n'
            '          const hint = status === 400 ? "请回到发起连接的应用，重新开始授权。" : "请稍后回到发起连接的应用重试。";\n'
            f'          return renderPage(res, renderAuthorizationError(title, hint), {"false, undefined, " if "sameOriginForm = false, callbackOrigin" in source else ""}status);\n'
            '        }\n'
            f'        {message}\n'
            '      } else',
        )
        source = replace_match(
            source,
            r'function renderPage\(([^\n]+)\) \{(.*?)res.writeHead\(200,',
            lambda match: f'function renderPage({match[1]}, status = 200) {{{match[2]}res.writeHead(status,',
        )
        error_renderer = '''
function renderAuthorizationError(title, hint) {
  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#151517">
  <title>${title} - SupDance</title>
  <link rel="icon" href="${SITE_MARK}">
  <style>${BASE_STYLES}</style>
</head>
<body>
  ${AUTH_HEADER}
  <main class="auth-main">
    <section class="auth-card auth-card--error" aria-labelledby="auth-title">
      <div class="error-icon" aria-hidden="true">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M12 7v6m0 3h.01"/></svg>
      </div>
      <h1 id="auth-title">${title}</h1>
      <p class="auth-subtitle">${hint}</p>
      <a class="btn btn-secondary" href="https://www.supdance.com/openai-plugin/support">获取支持</a>
    </section>
  </main>
  ${AUTH_FOOTER}
</body>
</html>`;
}
'''
        source = replace_once(
            source, "function renderPage(",
            error_renderer + "function renderPage(",
        )
        source = replace_once(
            source, "const provider = new Provider(config.issuer, {",
            '''const provider = new Provider(config.issuer, {
    async renderError(ctx) {
      ctx.type = "html";
      ctx.set("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'");
      ctx.body = renderAuthorizationError("无法发起授权", "请回到发起连接的应用，重新开始授权。");
    },''',
        )
    return source


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--site-css", type=Path, required=True)
    parser.add_argument("--mark", type=Path, required=True)
    args = parser.parse_args()
    issuer_css = Path(__file__).with_name("issuer.css").read_text()
    source = args.source.read_text()
    css = args.site_css.read_text() + "\n" + issuer_css
    if "`" in css or "${" in css:
        raise ValueError("CSS cannot include JavaScript template syntax")
    args.output.write_text(apply_theme(source, css, args.mark.read_bytes()))


if __name__ == "__main__":
    main()
