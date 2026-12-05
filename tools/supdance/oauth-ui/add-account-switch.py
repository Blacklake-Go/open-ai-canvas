#!/usr/bin/env python3
"""Add account switching to the pinned issuer bundles."""

import argparse
import re
from pathlib import Path


def replace(source, before, after):
    if source.count(before) != 1:
        raise ValueError(f"Expected one occurrence of {before[:100]!r}")
    return source.replace(before, after, 1)


def automatic_account_return(source, helpers):
    start = source.index("function expireBrowserCookies(")
    finish = source.index("function createIssuer(config) {", start)
    source = source[:start] + helpers + "\n" + source[finish:]
    source = replace(source, '"请在新标签页登录要用于此授权的账号，完成后返回此页继续。"',
                     '"登录要用于此授权的账号，登录成功后会自动返回原授权页。"')
    source = replace(source, '<a target="_blank" rel="noopener noreferrer" href="${escapeHtml(loginPage)}" class="btn btn-primary btn-block">',
                     '<a${switching ? "" : \' target="_blank" rel="noopener noreferrer"\'} href="${escapeHtml(loginPage)}" class="btn btn-primary btn-block">')
    source = replace(source, '<a href="${escapeHtml(continueUrl)}" class="btn btn-secondary btn-block">已完成登录，点击继续 / Continue</a>',
                     '${switching ? "" : `<a href="${escapeHtml(continueUrl)}" class="btn btn-secondary btn-block">已完成登录，点击继续 / Continue</a>`}')
    identity_check = '''    if (interaction.uid !== match[1])
      return reply(res, 400, "Invalid authorization request");'''
    hmac = "createHmac2" if 'const proof = createHmac2("sha256"' in source else "createHmac"
    source = replace(source, identity_check, identity_check + f'''
    const interactionPath = `${{config.base}}/interaction/${{interaction.uid}}`;
    const switchCookie = provider.cookieName("interaction") + "_switch";
    const switchProof = {hmac}("sha256", config.cookieKey).update(JSON.stringify(["account-switch", interaction.uid])).digest("hex");''')
    source = replace(source, 'continueUrl: `${config.base}/interaction/${match[1]}${match[2] || ""}`,',
                     'continueUrl: interactionPath,')
    # Both standalone and platform issuers must return to the same-tab login
    # even when the browser revisits the interaction before signing in.
    source = re.sub(
        r'(renderSignInHtml\(\{\n)        (?:loginPage: (connectLoginPage)|loginPage),\n(?=        continueUrl: interactionPath,)',
        lambda match: match[1] + '        loginPage: match[2] ? accountSwitchLoginPath(interactionPath) : '
        + (match[2] or 'loginPage') + ',\n',
        source,
        count=1,
    )
    if 'loginPage: match[2] ? accountSwitchLoginPath(interactionPath)' not in source:
        raise ValueError("Expected an interaction sign-in link")
    prompt_guard = '''    if (prompt !== "login" && prompt !== "consent")
      return reply(res, 400, "Unsupported authorization request");'''
    source = replace(source, prompt_guard, prompt_guard + '''
    if (req.method === "GET" && match[2] && hasAccountSwitchIntent(req, switchCookie, switchProof)) {
      expireBrowserCookies(res, [switchCookie], interactionPath, !config.local);
      await resetIssuerBrowserSession(provider, interaction, res, config);
      return provider.interactionFinished(req, res, { login: { accountId: subject } }, { mergeWithLastSubmission: false });
    }''')
    source = replace(source, '      res.writeHead(303, { Location: `${config.base}/interaction/${interaction.uid}?switch_account=1` });',
                     '''      setAccountSwitchIntent(res, switchCookie, switchProof, interactionPath, !config.local);
      res.writeHead(303, { Location: accountSwitchLoginPath(interactionPath) });''')
    return source


def distinct_account_return(source, helpers):
    start = source.index("function expireBrowserCookies(")
    finish = source.index("function createIssuer(config) {", start)
    source = source[:start] + helpers + "\n" + source[finish:]
    source, count = re.subn(
        r'    const switchProof = (createHmac2?)\("sha256", config.cookieKey\)\.update\(JSON.stringify\(\["account-switch", interaction.uid\]\)\)\.digest\("hex"\);',
        lambda match: f'''    const proofForAccount = (accountId) => {match[1]}("sha256", config.cookieKey).update(JSON.stringify(["account-switch-account", interaction.uid, accountId])).digest("hex");
    const signSwitchIntent = (accountProof) => {match[1]}("sha256", config.cookieKey).update(JSON.stringify(["account-switch", interaction.uid, accountProof])).digest("hex");
    const previousAccountProof = readAccountSwitchIntent(req, switchCookie, signSwitchIntent);''',
        source,
    )
    if count != 1:
        raise ValueError("Expected one account-switch signature")
    error_args = 'false, undefined, ' if 'sameOriginForm = false, callbackOrigin' in source else ''
    source = replace(source, '    const previousAccountProof = readAccountSwitchIntent(req, switchCookie, signSwitchIntent);', '''    const previousAccountProof = readAccountSwitchIntent(req, switchCookie, signSwitchIntent);
    if (match[2] && !previousAccountProof) {
      return renderPage(res, renderAuthorizationError("切换账号请求已失效", "请回到发起连接的应用，重新开始授权。"), ERROR_ARGS400);
    }
    if (req.method === "POST" && previousAccountProof) {
      return renderPage(res, renderAuthorizationError("请先完成切换账号", "登录另一个 SupDance 账号后会自动返回授权页。"), ERROR_ARGS409);
    }'''.replace("ERROR_ARGS", error_args))
    source, count = re.subn(
        r'loginPage: match\[2\] \? accountSwitchLoginPath\(interactionPath\)',
        'loginPage: previousAccountProof ? accountSwitchLoginPath(interactionPath)',
        source,
    )
    if count != 1:
        raise ValueError("Expected one same-tab login link")
    source = replace(source, 'switching: Boolean(match[2])', 'switching: Boolean(previousAccountProof)')
    source = replace(source, '''    if (req.method === "GET" && match[2] && hasAccountSwitchIntent(req, switchCookie, switchProof)) {
      expireBrowserCookies(res, [switchCookie], interactionPath, !config.local);''', '''    if (req.method === "GET" && previousAccountProof) {
      if (timingSafeEqual(Buffer.from(previousAccountProof), Buffer.from(proofForAccount(subject)))) {
        if (!await logoutSiteAccount(config.origin, siteSession(req), subject)) {
          return renderPage(res, renderAuthorizationError("切换账号失败", "当前账号未退出，请返回授权页重试。"), ERROR_ARGS502);
        }
        expireBrowserCookies(res, ["open_ai_canvas_session"], "/", !config.local);
        res.writeHead(303, { Location: accountSwitchLoginPath(interactionPath, true) });
        return res.end();
      }
      expireBrowserCookies(res, [switchCookie], interactionPath, !config.local);'''.replace("ERROR_ARGS", error_args))
    return replace(source, '      setAccountSwitchIntent(res, switchCookie, switchProof, interactionPath, !config.local);', '''      const accountProof = proofForAccount(subject);
      setAccountSwitchIntent(res, switchCookie, accountProof + "." + signSwitchIntent(accountProof), interactionPath, !config.local);''')


def add_account_switch(source, helpers):
    style_open = "const ORIGINAL_CONSENT_STYLES = `\n"
    source = replace(source, style_open, style_open + """
.account-actions {
  flex: none;
  display: grid;
  justify-items: end;
}
.account-switch-button {
  min-height: 40px;
  padding: 0 4px;
  border: 0;
  background: transparent;
  color: var(--text);
  font: inherit;
  font-size: 12px;
  text-decoration: underline;
  text-underline-offset: 3px;
  white-space: nowrap;
  cursor: pointer;
}
.account-switch-button:focus-visible { outline: 2px solid #818cf8; outline-offset: 2px; }
""")
    source = replace(source, '      <div class="status-pill">\n        <span class="status-dot"></span>已登录\n      </div>',
                     '''      <div class="account-actions">
        <div class="status-pill"><span class="status-dot"></span>已登录</div>
        <button class="account-switch-button" type="submit" form="authorization-decision" name="decision" value="switch-account">切换账号</button>
      </div>''')
    source = replace(source, '<form method="post" action="${escapeHtml(actionUrl)}">',
                     '<form id="authorization-decision" method="post" action="${escapeHtml(actionUrl)}">')
    old_hint = re.compile(r'^    \$\{accountSite \? `<p class="account-switch">要使用其他账号[^\n]+\n', re.M)
    source = old_hint.sub('', source)
    source = replace(source, 'const { loginPage, continueUrl } = params;',
                     'const { loginPage, continueUrl, switching = false } = params;')
    source = replace(source, '<h1 id="auth-title">登录 SupDance 账号</h1>',
                     '<h1 id="auth-title">${switching ? "登录另一个 SupDance 账号" : "登录 SupDance 账号"}</h1>')
    source = replace(source, '<p class="auth-subtitle">在新标签页登录 SupDance，完成后回到此页继续授权。</p>',
                     '<p class="auth-subtitle">${switching ? "请在新标签页登录要用于此授权的账号，完成后返回此页继续。" : "在新标签页登录 SupDance，完成后回到此页继续授权。"}</p>')
    source = replace(source, 'function createIssuer(config) {', helpers + "\nfunction createIssuer(config) {")
    if "  function siteSession(req)" not in source:
        source = replace(source, '''  async function siteUser(req) {
    const cookies = (req.headers.cookie || "").split(";").map((part) => part.trim());
    const session = cookies.filter((part) => /^open_ai_canvas_session=[a-f0-9]{32}\.[a-f0-9]{64}$/.test(part));
    if (session.length !== 1)
      return null;''', '''  function siteSession(req) {
    const cookies = (req.headers.cookie || "").split(";").map((part) => part.trim());
    const session = cookies.filter((part) => /^open_ai_canvas_session=[a-f0-9]{32}\.[a-f0-9]{64}$/.test(part));
    return session.length === 1 ? session[0] : undefined;
  }
  async function siteUser(req) {
    const session = siteSession(req);
    if (!session)
      return null;''')
        source = replace(source, 'headers: { cookie: session[0], accept: "application/json" }',
                         'headers: { cookie: session, accept: "application/json" }')
    source = replace(source, r'const match = /^\/interaction\/([\w-]{1,128})$/.exec(req.url);',
                     r'const match = /^\/interaction\/([\w-]{1,128})(\?switch_account=1)?$/.exec(req.url);')
    source = replace(source, 'continueUrl: `${config.base}/interaction/${match[1]}`',
                     'continueUrl: `${config.base}/interaction/${match[1]}${match[2] || ""}`,\n        switching: Boolean(match[2])')
    prompt_guard = '''    if (prompt !== "login" && prompt !== "consent")
      return reply(res, 400, "Unsupported authorization request");'''
    source = replace(source, prompt_guard, prompt_guard + '''
    const switchedUser = Boolean(interaction.session?.accountId && interaction.session.accountId !== subject);
    const confirmAccount = prompt === "login" || switchedUser;''')
    source = replace(source, 'const heading = prompt === "login" ? "Continue with Supdance / 使用 Supdance 继续"',
                     'const heading = confirmAccount ? "Continue with Supdance / 使用 Supdance 继续"')
    source = replace(source, '        prompt,\n', '        prompt: confirmAccount ? "login" : "consent",\n')
    if '        canApproveReadOnly,\n' in source:
        source = replace(source, '        canApproveReadOnly,\n', '        canApproveReadOnly: canApproveReadOnly && !switchedUser,\n')
    error_args = 'false, undefined, 502' if 'sameOriginForm = false, callbackOrigin' in source else '502'
    post_decision = '''    if (input.get("decision") === "deny") {'''
    decision_read = '''    const decision = input.get("decision");
    if (decision === "deny") {'''
    switch_route = '''    if (input.get("decision") === "switch-account") {
      if (!await logoutSiteAccount(config.origin, siteSession(req), subject)) {
        return renderPage(res, renderAuthorizationError("切换账号失败", "当前账号未退出，请返回授权页重试。"), ERROR_ARGS);
      }
      expireBrowserCookies(res, ["open_ai_canvas_session"], "/", !config.local);
      res.writeHead(303, { Location: `${config.base}/interaction/${interaction.uid}?switch_account=1` });
      return res.end();
    }
'''.replace("ERROR_ARGS", error_args)
    if decision_read in source:
        source = replace(source, decision_read, switch_route + decision_read)
        source = replace(source, 'if (decision !== "allow" && !(readOnly && canApproveReadOnly))',
                         'if (decision !== "allow" && !(readOnly && canApproveReadOnly && !switchedUser))')
    else:
        source = replace(source, post_decision, switch_route + post_decision)
    source = replace(source, '    if (prompt === "login") {\n      return provider.interactionFinished',
                     '    if (confirmAccount) {\n      if (switchedUser)\n        await resetIssuerBrowserSession(provider, interaction, res, config);\n      return provider.interactionFinished')
    return automatic_account_return(source, helpers)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("original", type=Path)
    parser.add_argument("output", type=Path)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--auto-return", action="store_true", help="Update an issuer that already has account switching")
    mode.add_argument("--require-different", action="store_true", help="Update an issuer that already returns automatically")
    args = parser.parse_args()
    helpers = Path(__file__).with_name("issuer-account-switch.mjs").read_text()
    source = args.original.read_text()
    if not args.require_different:
        updater = automatic_account_return if args.auto_return else add_account_switch
        source = updater(source, helpers)
    args.output.write_text(distinct_account_return(source, helpers))
