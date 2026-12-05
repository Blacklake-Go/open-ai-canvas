#!/usr/bin/env python3
"""Restore the original consent view while retaining the currently deployed issuer."""

import argparse
import base64
import re
from pathlib import Path


def splice(text, pattern, replacement):
    matches = list(re.finditer(pattern, text, re.S | re.M))
    if len(matches) != 1:
        raise ValueError(f"Expected one match for {pattern!r}, got {len(matches)}")
    match = matches[0]
    return text[:match.start()] + replacement + text[match.end():]


CONSENT_VIEW = r"^function renderConsentHtml\(params\) \{\n.*?(?=^function renderSignInHtml\()"
CLIENT_BINDINGS = r"^  const \{ ([^\n]+) \} = params;"
CONSENT_STYLES = r"^const ORIGINAL_CONSENT_STYLES = `\n(.*?)\n`;"


def without_card_outline(styles):
    styles = re.sub(
        r"(?<![-\w])border(?:-(?:top|right|bottom|left|color|width|style))?\s*:\s*(?!\s*(?:none\b|0\b))[^;]+;",
        "",
        styles,
    )
    styles = styles.replace(", 0 0 0 1px rgba(255, 255, 255, 0.04)", "")
    return styles


def with_wrapping_account(styles):
    return splice(styles, r"^  \.actions-row \{ grid-template-columns: 1fr; \}$", """  .actions-row { grid-template-columns: 1fr; }
  .account-bar { gap: 8px; }
  .account-info, .account-info > :last-child { min-width: 0; }
  .account-info .avatar, .status-pill { flex: none; }
  .account-name { overflow-wrap: anywhere; }
  .status-pill { white-space: nowrap; }""")


def update_issuer_styles(source, update):
    styles = re.search(CONSENT_STYLES, source, re.M | re.S)[1]
    return splice(source, CONSENT_STYLES, f"const ORIGINAL_CONSENT_STYLES = `\n{update(styles)}\n`;")


def restore_issuer(original, live, mark):
    deployed_mark = re.search(r'^const SITE_MARK = "data:image/png;base64,([^"]+)";$', live, re.M)
    if deployed_mark is None or base64.b64decode(deployed_mark[1], validate=True) != mark:
        raise ValueError("The embedded SupDance mark does not match the official site asset")

    original_view = re.search(CONSENT_VIEW, original, re.M | re.S)[0]
    live_view = re.search(CONSENT_VIEW, live, re.M | re.S)[0]
    baseline_params = re.search(CLIENT_BINDINGS, original_view, re.M)[1]
    deployed_params = re.search(CLIENT_BINDINGS, live_view, re.M)[1]
    if baseline_params != deployed_params:
        raise ValueError("The live issuer and original consent view have different inputs")

    styles = re.search(r"^(?:const|var) BASE_STYLES = `\n(.*?)\n`;", original, re.M | re.S)[1]
    styles = with_wrapping_account(without_card_outline(styles))
    styles = splice(styles, r"^\.app-icon \{.*?(?=^\.app-name \{)", """.app-icon {
  display: block;
  width: 46px;
  height: 46px;
  object-fit: contain;
}
""")
    styles = splice(styles, r"^\.connector-link \{.*?(?=^\.heading-area \{)", """.connector-link {
  display: inline-flex;
  color: var(--text-muted);
}
.client-name { max-width: 14em; text-align: center; overflow-wrap: anywhere; }
""")
    consent = splice(original_view, r"^  const clientIcon = getClientIconSvg\(clientName\);\n",
                      '  const isStudio = clientName === "Supdance Studio";\n')
    consent = splice(consent, r"^  <style>\$\{BASE_STYLES\}</style>$", """  <link rel="icon" href="${SITE_MARK}">
  <style>${ORIGINAL_CONSENT_STYLES}</style>""")
    consent = splice(consent, r'^    <div class="connector-header">.*?(?=^    <div class="heading-area">)', """    <div class="connector-header">
      <div class="app-badge">
        <img class="app-icon" src="${SITE_MARK}" alt="" width="46" height="46">
        <span class="app-name">${isStudio ? "SupDance Studio" : "SupDance"}</span>
      </div>
      ${isStudio ? "" : `<span class="connector-link" aria-hidden="true">→</span>
      <span class="app-name client-name">${escapeHtml(clientName)}</span>`}
    </div>

""")
    # The account is signed in here. The OAuth grant has not been accepted yet.
    consent = splice(consent, r'(<span class="status-dot"></span>)[^\n]+', '<span class="status-dot"></span>已登录')

    block = f"const ORIGINAL_CONSENT_STYLES = `\n{styles}\n`;\n{consent}"
    return splice(live, r"^function getClientIconSvg\(clientName\) \{.*?(?=^function renderSignInHtml\()", block)


def restore_openid(original):
    original = splice(
        original, r'<link rel="icon" type="image/svg\+xml" href="/images/icons/meta-loop\.svg">',
        '<link rel="icon" type="image/png" href="/images/supdance-mark.png">',
    )
    original = splice(original, r"^    \.app-icon \{.*?(?=^    \.consent-title \{)", """    .app-icon {
      display: block;
      width: 54px;
      height: 54px;
      margin: 0 auto 16px;
      object-fit: contain;
    }
""")
    return splice(original, r'^  <div class="app-icon">.*?(?=^  <h1 class="consent-title">)', """  <% if (client.client_id === 'supdance-main') { %>
    <img class="app-icon" src="/images/supdance-mark.png" alt="" width="54" height="54">
  <% } %>

""")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("original", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--live", type=Path)
    parser.add_argument("--site-mark", type=Path)
    updates = parser.add_mutually_exclusive_group()
    updates.add_argument("--remove-outline", action="store_true", help="Remove the consent card outline")
    updates.add_argument("--wrap-mobile-account", action="store_true", help="Wrap long account names on narrow screens")
    args = parser.parse_args()
    source = args.original.read_text()
    if args.remove_outline and args.live is None and args.original.suffix == ".mjs":
        updated = update_issuer_styles(source, without_card_outline)
    elif args.wrap_mobile_account and args.live is None and args.original.suffix == ".mjs":
        updated = update_issuer_styles(source, with_wrapping_account)
    elif args.live is None and args.original.suffix == ".ejs":
        updated = restore_openid(source)
    elif args.live and args.site_mark:
        updated = restore_issuer(source, args.live.read_text(), args.site_mark.read_bytes())
    else:
        parser.error("Issuer mode requires --live and --site-mark")
    args.output.write_text(updated)


if __name__ == "__main__":
    main()
