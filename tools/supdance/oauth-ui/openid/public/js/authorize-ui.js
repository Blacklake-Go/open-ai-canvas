(() => {
  const languages = [
    ["zh-CN", "简体中文", "Chinese (Simplified)", "中文"],
    ["en-US", "English", "English", "EN"],
    ["zh-TW", "繁體中文", "Chinese (Traditional)", "繁中"],
    ["es-ES", "Español", "Spanish", "ES"],
    ["fr-FR", "Français", "French", "FR"],
    ["de-DE", "Deutsch", "German", "DE"],
    ["ja-JP", "日本語", "Japanese", "日本語"],
    ["ko-KR", "한국어", "Korean", "한국어"],
  ];
  const text = {
    "zh-CN": { language: "语言", options: "语言选项", title: "授权 {app}", subtitle: "该应用申请使用您的 SupDance 账户进行单点登录和身份验证。", asPrefix: "以 ", asSuffix: " 的身份授权", switchAccount: "切换账号", permissionsTitle: "应用将获得以下权限：", openidTitle: "OpenID 唯一身份识别：", openidDescription: "确认并关联您的账户基础数字身份。", profileTitle: "公开资料访问：", profileDescription: "读取您的昵称、头像和主页公开设置。", emailTitle: "主邮箱地址：", emailPrefix: "获取您绑定的电子邮箱（", emailSuffix: "）。", submitting: "正在授权…", authorize: "同意并授权", deny: "拒绝" },
    "en-US": { language: "Choose interface language", options: "Language options", title: "Authorize {app}", subtitle: "This app requests access to your SupDance account for single sign-on and identity verification.", asPrefix: "Authorize as ", asSuffix: "", switchAccount: "Switch account", permissionsTitle: "This app will receive:", openidTitle: "OpenID identity:", openidDescription: "Confirm and link your basic account identity.", profileTitle: "Public profile:", profileDescription: "Read your display name, avatar, and public profile settings.", emailTitle: "Primary email:", emailPrefix: "Read your verified email address (", emailSuffix: ").", submitting: "Authorizing…", authorize: "Agree and authorize", deny: "Deny" },
    "zh-TW": { language: "切換介面語言", options: "語言選項", title: "授權 {app}", subtitle: "此應用程式申請使用您的 SupDance 帳戶進行單一登入與身分驗證。", asPrefix: "以 ", asSuffix: " 的身分授權", switchAccount: "切換帳戶", permissionsTitle: "此應用程式將取得以下權限：", openidTitle: "OpenID 唯一身分識別：", openidDescription: "確認並連結您的基本帳戶身分。", profileTitle: "公開個人資料：", profileDescription: "讀取您的暱稱、頭像與公開個人資料設定。", emailTitle: "主要電子郵件：", emailPrefix: "讀取您已驗證的電子郵件（", emailSuffix: "）。", submitting: "正在授權…", authorize: "同意並授權", deny: "拒絕" },
    "es-ES": { language: "Cambiar idioma", options: "Opciones de idioma", title: "Autorizar {app}", subtitle: "Esta aplicación solicita acceso a tu cuenta de SupDance para el inicio de sesión único y la verificación de identidad.", asPrefix: "Autorizar como ", asSuffix: "", switchAccount: "Cambiar cuenta", permissionsTitle: "Esta aplicación recibirá:", openidTitle: "Identidad OpenID:", openidDescription: "Confirma y vincula la identidad básica de tu cuenta.", profileTitle: "Perfil público:", profileDescription: "Leer tu nombre, avatar y configuración del perfil público.", emailTitle: "Correo principal:", emailPrefix: "Leer tu correo verificado (", emailSuffix: ").", submitting: "Autorizando…", authorize: "Aceptar y autorizar", deny: "Rechazar" },
    "fr-FR": { language: "Changer de langue", options: "Options de langue", title: "Autoriser {app}", subtitle: "Cette application demande l’accès à votre compte SupDance pour l’authentification unique et la vérification d’identité.", asPrefix: "Autoriser en tant que ", asSuffix: "", switchAccount: "Changer de compte", permissionsTitle: "Cette application pourra :", openidTitle: "Identité OpenID :", openidDescription: "Confirmer et associer l’identité de base de votre compte.", profileTitle: "Profil public :", profileDescription: "Lire votre nom, votre avatar et les paramètres publics de votre profil.", emailTitle: "Adresse e-mail principale :", emailPrefix: "Lire votre adresse vérifiée (", emailSuffix: ").", submitting: "Autorisation…", authorize: "Accepter et autoriser", deny: "Refuser" },
    "de-DE": { language: "Sprache ändern", options: "Sprachauswahl", title: "{app} autorisieren", subtitle: "Diese App bittet um Zugriff auf dein SupDance-Konto für die einmalige Anmeldung und Identitätsprüfung.", asPrefix: "Autorisieren als ", asSuffix: "", switchAccount: "Konto wechseln", permissionsTitle: "Diese App erhält:", openidTitle: "OpenID-Identität:", openidDescription: "Die grundlegende Kontoidentität bestätigen und verknüpfen.", profileTitle: "Öffentliches Profil:", profileDescription: "Anzeigename, Avatar und öffentliche Profileinstellungen lesen.", emailTitle: "Primäre E-Mail-Adresse:", emailPrefix: "Verifizierte E-Mail-Adresse lesen (", emailSuffix: ").", submitting: "Wird autorisiert…", authorize: "Zustimmen und autorisieren", deny: "Ablehnen" },
    "ja-JP": { language: "表示言語を選択", options: "言語の選択肢", title: "{app} を承認", subtitle: "このアプリは、シングルサインオンと本人確認のために SupDance アカウントへのアクセスを要求しています。", asPrefix: "承認するアカウント：", asSuffix: "", switchAccount: "アカウントを切り替え", permissionsTitle: "このアプリに許可する内容：", openidTitle: "OpenID 識別：", openidDescription: "基本アカウント ID を確認して連携します。", profileTitle: "公開プロフィール：", profileDescription: "表示名、アバター、公開プロフィール設定を読み取ります。", emailTitle: "メインメールアドレス：", emailPrefix: "確認済みメールアドレスを読み取ります（", emailSuffix: "）。", submitting: "承認しています…", authorize: "同意して承認", deny: "拒否" },
    "ko-KR": { language: "표시 언어 선택", options: "언어 옵션", title: "{app} 승인", subtitle: "이 앱은 싱글 사인온 및 신원 확인을 위해 SupDance 계정 액세스를 요청합니다.", asPrefix: "다음 계정으로 승인: ", asSuffix: "", switchAccount: "계정 전환", permissionsTitle: "이 앱에 허용되는 권한:", openidTitle: "OpenID 신원:", openidDescription: "기본 계정 신원을 확인하고 연결합니다.", profileTitle: "공개 프로필:", profileDescription: "표시 이름, 아바타 및 공개 프로필 설정을 읽습니다.", emailTitle: "기본 이메일:", emailPrefix: "인증된 이메일 주소 읽기 (", emailSuffix: ").", submitting: "승인 중…", authorize: "동의하고 승인", deny: "거부" },
  };
  const supported = new Map(languages.map(([code]) => [code.toLowerCase(), code]));
  const matchLocale = (value) => {
    const normalized = String(value || "").trim().replaceAll("_", "-").toLowerCase();
    if (/^zh-(tw|hk|mo|hant)(-|$)/.test(normalized)) return "zh-TW";
    if (supported.has(normalized)) return supported.get(normalized);
    const primary = normalized.split(/[-,;]/)[0];
    return languages.find(([code]) => code.toLowerCase().split("-")[0] === primary)?.[0];
  };
  let stored = "";
  try { stored = localStorage.getItem("yingce:locale") || localStorage.getItem("supdance:i18n:locale") || ""; } catch {}
  const requested = new URL(location.href).searchParams.get("lang");
  const locale = matchLocale(requested) || matchLocale(stored) || navigator.languages.map(matchLocale).find(Boolean) || "en-US";
  try { localStorage.setItem("yingce:locale", locale); } catch {}
  document.documentElement.lang = locale;

  const root = document.querySelector(".auth-container");
  if (!root) return;
  const copy = text[locale];
  const appName = root.dataset.appName || "SupDance";
  document.title = `${copy.title.replace("{app}", appName)} · SupDance`;
  root.querySelector(".consent-title").textContent = copy.title.replace("{app}", appName);
  root.querySelector(".consent-subtitle").textContent = copy.subtitle;
  for (const item of root.querySelectorAll("[data-i18n]")) {
    if (item.dataset.i18n !== "title") item.textContent = copy[item.dataset.i18n] || "";
  }

  const menu = document.createElement("details");
  menu.className = "auth-language-menu";
  const trigger = document.createElement("summary");
  trigger.setAttribute("aria-label", copy.language);
  trigger.setAttribute("title", copy.language);
  trigger.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10"></circle><path d="M2 12h20"></path><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"></path></svg><span></span><svg class="chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"></path></svg>';
  trigger.querySelector("span").textContent = languages.find(([code]) => code === locale)[3];
  const options = document.createElement("div");
  options.className = "auth-language-options";
  options.setAttribute("role", "listbox");
  options.setAttribute("aria-label", copy.options);
  for (const [code, label, english] of languages) {
    const url = new URL(location.href);
    url.searchParams.set("lang", code);
    const option = document.createElement("a");
    option.className = "auth-language-option";
    option.href = url.href;
    option.lang = code;
    option.setAttribute("role", "option");
    option.setAttribute("aria-selected", String(code === locale));
    option.innerHTML = '<span><strong></strong><small></small></span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 4 4L19 6"></path></svg>';
    option.querySelector("strong").textContent = label;
    option.querySelector("small").textContent = english;
    options.append(option);
  }
  menu.append(trigger, options);
  root.prepend(menu);

  const authorizeForm = root.querySelector(".authorize-form");
  const authorizeButton = authorizeForm?.querySelector(".btn-primary");
  if (authorizeForm && authorizeButton) {
    let pending = false;
    let replay = false;
    authorizeForm.addEventListener("submit", (event) => {
      if (replay) {
        replay = false;
        return;
      }
      event.preventDefault();
      if (pending) return;
      pending = true;
      authorizeButton.classList.add("is-submitting");
      authorizeButton.setAttribute("aria-busy", "true");
      authorizeButton.textContent = copy.submitting;
      window.setTimeout(() => {
        replay = true;
        authorizeForm.requestSubmit(authorizeButton);
      }, 180);
    });
  }
})();
