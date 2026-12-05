function expireBrowserCookies(res, names, path, secure) {
  const existing = res.getHeader("Set-Cookie");
  const expired = names.map((name) =>
    `${name}=; Path=${path}; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT; HttpOnly; SameSite=Lax${secure ? "; Secure" : ""}`);
  res.setHeader("Set-Cookie", [...(Array.isArray(existing) ? existing : existing ? [existing] : []), ...expired]);
}

function accountSwitchLoginPath(interactionPath, retry = false) {
  const params = new URLSearchParams({ next: interactionPath + "?switch_account=1" });
  if (retry)
    params.set("account_switch_retry", "1");
  return "/login?" + params;
}

function setAccountSwitchIntent(res, name, proof, path, secure) {
  res.appendHeader("Set-Cookie", `${name}=${proof}; Path=${path}; Max-Age=600; HttpOnly; SameSite=Lax${secure ? "; Secure" : ""}`);
}

function readAccountSwitchIntent(req, name, sign) {
  const prefix = name + "=";
  const matches = (req.headers.cookie || "").split(";").map((part) => part.trim()).filter((part) => part.startsWith(prefix));
  const value = matches.length === 1 ? matches[0].slice(prefix.length) : "";
  const match = /^([a-f0-9]{64})\.([a-f0-9]{64})$/.exec(value);
  if (!match || !timingSafeEqual(Buffer.from(sign(match[1])), Buffer.from(match[2])))
    return undefined;
  return match[1];
}

async function logoutSiteAccount(origin, session, subject) {
  if (!session)
    return false;
  try {
    const result = await fetch(origin + "/api/auth/logout", {
      method: "POST",
      headers: { cookie: session, origin, accept: "application/json", "X-Canvas-Expected-User": subject },
      redirect: "error",
      signal: AbortSignal.timeout(5000)
    });
    if (!result.ok)
      return false;
    const body = await result.json();
    return body?.code === 0 && body.data?.ok === true;
  } catch {
    return false;
  }
}

async function resetIssuerBrowserSession(provider, interaction, res, config) {
  // Reuse the stored authorization request, including PAR and PKCE. Discard only
  // the previous principal's interaction state, without revoking earlier grants.
  interaction.session = undefined;
  interaction.grantId = undefined;
  interaction.lastSubmission = undefined;
  const prompts = String(interaction.params.prompt || "").split(/\s+/).filter((prompt) => prompt && prompt !== "none");
  interaction.params.prompt = [...new Set([...prompts, "consent"])].join(" ");
  await interaction.persist();
  const cookieName = provider.cookieName("session");
  expireBrowserCookies(res, [cookieName, cookieName + ".sig"], config.base, !config.local);
}
