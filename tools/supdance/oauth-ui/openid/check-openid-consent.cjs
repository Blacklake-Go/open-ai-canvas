const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const vm = require("node:vm");
const ejs = require(require.resolve("ejs", { paths: [process.cwd()] }));

const verifyBrand = process.argv.includes("--check-brand");
const verifySwitch = process.argv.includes("--check-switch");
const uiIndex = process.argv.indexOf("--check-ui");
const uiPath = uiIndex >= 0 ? process.argv[uiIndex + 1] : null;
const cssIndex = process.argv.indexOf("--check-css");
const cssPath = cssIndex >= 0 ? process.argv[cssIndex + 1] : null;
const issuersIndex = process.argv.indexOf("--check-issuers");
const issuersPath = issuersIndex >= 0 ? process.argv[issuersIndex + 1] : null;
const testClient = clientId => ({
    client_id: clientId,
    client_name: ({
        "supdance-main": "SupDance",
        "y-supdance": "Y.SupDance",
        "canvas-supdance": "Canvas",
        "test-app": "第三方应用",
    })[clientId] || "第三方应用",
    logo_url: "https://example.test/unverified-logo.png",
});
const locals = {
    title: "授权测试",
    user: { display_name: "测试账号", email: "fixture@example.test", avatar_url: "/images/fixture-avatar.png" },
    requestedScopes: ["openid", "profile", "email"],
    scope: "openid profile email",
    redirect_uri: "https://example.test/callback",
    state: "theme-check",
    nonce: "",
    code_challenge: "",
    code_challenge_method: "",
    csrfToken: "fixture-token",
};

async function verify(clientId) {
    const html = await ejs.renderFile(process.argv[2], {
        ...locals,
        client: testClient(clientId),
        ...(verifySwitch ? { authorization_return_to: "/oauth/authorize?client_id=test-app&state=theme-check" } : {}),
    });
    assert.match(html, /授权测试/);
    assert.equal((html.match(/class="scope-item"/g) ?? []).length, 3);
    assert.match(html, /name="action" value="approve"/);
    assert.match(html, /name="action" value="deny"/);
    if (verifySwitch) {
        assert.match(html, /<form action="\/auth\/logout" method="POST">\s*<input type="hidden" name="_csrf" value="fixture-token">/);
        assert.match(html, /name="authorization_return_to" value="\/oauth\/authorize\?client_id=test-app&amp;state=theme-check"/);
        assert.match(html, /<button type="submit" data-i18n="switchAccount"><\/button>/);
    }
    if (verifyBrand) {
        assert.doesNotMatch(html, /unverified-logo\.png|meta-loop\.svg/);
        const brandGraphic = /<img class="app-icon" src="\/images\/supdance-mark\.png"/;
        assert.equal(brandGraphic.test(html), clientId === "supdance-main");
        if (clientId !== "supdance-main") {
            const initial = Array.from(testClient(clientId).client_name.trim())[0];
            assert.match(html, new RegExp(`<span class="app-icon app-icon--client" aria-hidden="true">${initial}</span>`));
        }
        assert.match(html, /alt="测试账号 头像"/);
        assert.match(html, /data-i18n="asPrefix"><\/span><strong>测试账号<\/strong><span data-i18n="asSuffix">/);
        assert.doesNotMatch(html, /border\s*:\s*1px/);
        assert.match(html, /:focus-visible\s*\{[^}]*outline\s*:/s);
        assert.match(html, /class="auth-container"/);
        assert.match(html, /<script defer src="\/js\/authorize-ui\.js"><\/script>/);
        assert.match(html, /\.auth-language-menu\s*\{/);
        assert.match(html, /\.auth-language-menu\s*\{[^}]*position:\s*absolute[^}]*top:\s*16px[^}]*right:\s*16px/s);
        assert.match(html, /\.auth-language-options\s*\{[^}]*position:\s*absolute[^}]*grid-template-columns:\s*1fr[^}]*width:\s*min\(216px,\s*calc\(100vw - 32px\)\)/s);
        assert.match(html, /\.auth-container\s*\{[^}]*padding:\s*76px 32px 36px/s);
        assert.doesNotMatch(html, /\.auth-language-options\s*\{[^}]*position:\s*static/s);
        assert.doesNotMatch(html, /\.auth-language-options\s*\{[^}]*grid-template-columns:\s*repeat\(2/s);
        assert.match(html, /transform:\s*translateY\(1px\) scale\(\.985\)/);
    }
}

const clients = verifyBrand ? ["supdance-main", "y-supdance", "canvas-supdance", "test-app"] : ["test-app"];
Promise.all(clients.map(verify)).catch(error => {
    console.error(error.message);
    process.exitCode = 1;
});
if (cssIndex >= 0) {
    assert.ok(cssPath, "--check-css requires a stylesheet path");
    const css = readFileSync(cssPath, "utf8");
    assert.doesNotMatch(css, /(?<![-\w])border(?:-(?:top|right|bottom|left|color|width|style))?\s*:\s*(?!\s*(?:0\b|none\b))[^;]+;/i);
    assert.match(css, /:focus-visible\s*\{[^}]*outline\s*:/s);
    assert.match(css, /\.auth-language-menu\s*\{[^}]*position:\s*absolute[^}]*top:\s*16px[^}]*right:\s*16px/s);
    assert.match(css, /\.auth-language-options\s*\{[^}]*position:\s*absolute[^}]*grid-template-columns:\s*1fr[^}]*width:\s*min\(216px,\s*calc\(100vw - 32px\)\)/s);
}
if (uiIndex >= 0) {
    assert.ok(uiPath, "--check-ui requires a UI script path");
    const ui = readFileSync(uiPath, "utf8");
    for (const locale of ["zh-CN", "en-US", "zh-TW", "es-ES", "fr-FR", "de-DE", "ja-JP", "ko-KR"]) {
        assert.ok(ui.includes(`"${locale}"`), `missing supported locale: ${locale}`);
    }
    for (const label of ["中文", "EN", "繁中", "ES", "FR", "DE", "日本語", "한국어"]) {
        assert.ok(ui.includes(`"${label}"`), `missing site auth trigger label: ${label}`);
    }
    assert.match(ui, /url\.searchParams\.set\("lang", code\)/);
    assert.match(ui, /localStorage\.setItem\("yingce:locale", locale\)/);
    for (const text of ["正在授权…", "Authorizing…", "正在授權…", "Autorizando…", "Autorisation…", "Wird autorisiert…", "承認しています…", "승인 중…"]) {
        assert.ok(ui.includes(text), "missing localized submit feedback: " + text);
    }
    assert.match(ui, /classList\.add\("is-submitting"\)/);
    assert.match(ui, /setAttribute\("aria-busy", "true"\)/);
    assert.match(ui, /requestSubmit\(authorizeButton\)/);
    assert.match(ui, /\}, 180\)/);
}
if (issuersIndex >= 0) {
    assert.ok(issuersPath, "--check-issuers requires an issuer directory");
    for (const name of ["openai", "gpt-codex", "workbuddy", "qoder", "antigravity"]) {
        const source = readFileSync(`${issuersPath}/${name}.mjs`, "utf8");
        const styles = source.match(/^const ORIGINAL_CONSENT_STYLES = `\n([\s\S]*?)\n`;/m)?.[1];
        assert.ok(styles, `${name}: missing consent styles`);
        assert.match(styles, /\.card\s*\{[^}]*position:\s*relative/s, `${name}: card must anchor the menu`);
        assert.match(styles, /\.card\s*\{[^}]*padding-top:\s*68px/s, `${name}: content must clear the trigger`);
        assert.match(styles, /\.language-menu\s*\{[^}]*position:\s*absolute[^}]*top:\s*16px[^}]*right:\s*16px/s, `${name}: menu must sit at card corner`);
        assert.match(styles, /\.language-options\s*\{[^}]*position:\s*absolute[^}]*grid-template-columns:\s*1fr[^}]*width:\s*min\(216px,\s*calc\(100vw - 32px\)\)/s, `${name}: language list must overlay as one column`);
        assert.match(styles, /\.language-menu details\[open\] summary \.chevron/);
        assert.match(source, /currentLanguage\.short/);
        for (const [code, short] of [["zh-CN", "中文"], ["en-US", "EN"], ["zh-TW", "繁中"], ["es-ES", "ES"], ["fr-FR", "FR"], ["de-DE", "DE"], ["ja-JP", "日本語"], ["ko-KR", "한국어"]]) {
            assert.match(source, new RegExp(`code: "${code}"[^\\n]*short: "${short}"`), `${name}: ${code} label mismatch`);
        }
        assert.match(source, /avatarUrl: z[23]\.string\(\)\.nullish\(\)/, `${name}: session schema must retain the signed-in avatar URL`);
        assert.match(source, /avatarMode: z[23]\.string\(\)\.nullish\(\)/, `${name}: session schema must retain avatar mode`);
        assert.match(source, /avatarPreset: z[23]\.string\(\)\.nullish\(\)/, `${name}: session schema must retain avatar preset`);
        assert.match(source, /function safeAvatarUrl\(value\)/, `${name}: avatar URL must be validated`);
        const avatarFunction = source.match(/function safeAvatarUrl\(value\) \{[\s\S]*?\n\}/)?.[0];
        assert.ok(avatarFunction, `${name}: missing avatar URL validator`);
        const avatarContext = vm.createContext({ URL, config: { origin: "https://www.supdance.com" } });
        vm.runInContext(`${avatarFunction}; globalThis.validateAvatar = safeAvatarUrl;`, avatarContext);
        const validateAvatar = avatarContext.validateAvatar;
        assert.equal(validateAvatar("/api/auth/profile/avatar/user-1?v=1"), "https://www.supdance.com/api/auth/profile/avatar/user-1?v=1");
        assert.equal(validateAvatar("https://cdn.example.test/avatar.png"), "https://cdn.example.test/avatar.png");
        for (const value of ["http://cdn.example.test/avatar.png", "javascript:alert(1)", "https://user:pass@cdn.example.test/avatar.png", "data:image/svg+xml,test"]) {
            assert.equal(validateAvatar(value), "", `${name}: reject unsafe avatar URL ${value}`);
        }
        assert.match(source, /const accountAvatarUrl = avatarMode === "default" \? "" : safeAvatarUrl\(avatarUrl\)/, `${name}: honor site avatar mode`);
        assert.match(source, /const defaultAvatarIcon = DEFAULT_AVATAR_ICONS\[Object\.prototype\.hasOwnProperty\.call\(DEFAULT_AVATAR_ICONS, avatarPreset\) \? avatarPreset : "person"\]/, `${name}: map site avatar presets safely`);
        assert.match(source, /const accountAvatarMarkup = `<img src="\$\{escapeHtml\(accountAvatarUrl \|\| defaultAvatarIcon\)\}"/, `${name}: render the signed-in avatar or site preset`);
        assert.match(source, /avatarUrl: user\.avatarUrl/, `${name}: pass the signed-in session avatar into consent rendering`);
        assert.match(source, /avatarMode: user\.avatarMode,/, `${name}: pass the signed-in avatar mode into consent rendering`);
        assert.match(source, /avatarPreset: user\.avatarPreset,/, `${name}: pass the signed-in avatar preset into consent rendering`);
        for (const preset of ["person", "director", "camera", "cat", "rabbit", "robot", "rocket", "sparkles"]) {
            assert.match(source, new RegExp(`"${preset}"\\s*:\\s*"data:image/svg\\+xml;base64,`), `${name}: missing site avatar preset icon ${preset}`);
        }
        assert.match(source, /img-src 'self' data: https:/, `${name}: CSP must permit same-origin and HTTPS profile images`);
        assert.match(styles, /\.avatar > img \{[^}]*object-fit: cover/s, `${name}: profile image must fit the avatar`);
        assert.match(source, /const clientIconMarkup = clientIcon/, `${name}: use the registered client icon when available`);
        assert.match(source, /<img class="app-icon client" src="\$\{escapeHtml\(clientIcon\)\}"/, `${name}: escape client icon URLs`);
        assert.doesNotMatch(source, /logo_uri|logo_url/, `${name}: do not trust client-supplied logo URLs`);
    }
    const openai = readFileSync(`${issuersPath}/openai.mjs`, "utf8");
    assert.match(openai, /clientIcon = clientId === config\.webId \|\| chrome \? SITE_MARK/, "OpenAI issuer: SupDance Assistant must use the SupDance mark");
    assert.match(openai, /redirect\.href === mcpCallback \? "\/icons\/openai\.svg"/, "OpenAI issuer: ChatGPT must use the OpenAI mark");
    assert.match(openai, /isApprovedRedirect\(redirect\.href\) \? CODEX_ICON/, "OpenAI issuer: Codex must use the Codex mark");
    const gptCodex = readFileSync(`${issuersPath}/gpt-codex.mjs`, "utf8");
    assert.match(gptCodex, /const clientIcon = clientId === config\.webId \? SITE_MARK/, "GPT Codex issuer: SupDance must use the SupDance mark");
    assert.match(gptCodex, /redirect\.href === mcpCallback \? "\/icons\/openai\.svg"/, "GPT Codex issuer: ChatGPT must use the OpenAI mark");
    assert.match(gptCodex, /isApprovedRedirect\(redirect\.href\) \? CODEX_ICON/, "GPT Codex issuer: Codex must use the Codex mark");
    for (const name of ["workbuddy", "qoder", "antigravity"]) {
        const source = readFileSync(`${issuersPath}/${name}.mjs`, "utf8");
        assert.match(source, /const clientIcon = clientId === config\.webId \? SITE_MARK/, `${name}: first-party app must use the SupDance mark`);
        assert.match(source, new RegExp(`connect\\?\\.platform\\.id === "${name}" \\? ${name.toUpperCase()}_ICON`), `${name}: registered platform must use its matching mark`);
    }
}
