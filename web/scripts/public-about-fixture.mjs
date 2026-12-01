import { spawn } from "node:child_process";
import { access, copyFile, mkdir, mkdtemp, readFile, readdir, rename, rm, symlink, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { once } from "node:events";
import { DEFAULT_HTML_SIDEBAR_DOCK_CONFIG, DEFAULT_HTML_SITE_FOOTER_CONFIG } from "../src/supdance/plugins/html-page-manager/api";

const plugin = "/api/plugins/supdance-html-page-manager";
const knownPages = new Set(["about", "refund", "last-bus", "custom-support"]);
const storedAboutLink = '<a href="https://www.supdance.com/html/about" data-uf-i18n="about" target="_top">关于我们</a>';
const aboutFooter = `
    <style>
      .footer-top { max-width: 1240px; margin-inline: auto; }
      .footer-nav-groups { display: grid; grid-template-columns: repeat(3, 1fr); gap: 28px; }
    </style>
    <footer class="site-footer"><div class="footer-top">
      <div class="footer-brand">SupDance<p class="footer-tagline notranslate" translate="no">Blacklake Global LLC</p></div>
      <div class="footer-nav-groups">
        <div class="footer-nav-group"><h3>Studio</h3><ul><li><a href="/projects">Drehbuch und Produktion</a></li></ul></div>
        <div class="footer-nav-group"><h3>Ecosystem</h3><ul><li><a href="/mcp">MCP-Protokollzentrum</a></li></ul></div>
        <div class="footer-nav-group"><h3>Support</h3><ul><li><a href="/legal">Rechtliche Informationen</a></li><li><a href="/privacy">Datenschutzerklärung</a></li></ul></div>
      </div>
    </div></footer>`;

function managedHtml(slug) {
    const refundMarkup =
        slug === "refund"
            ? `<img src="/supdance-footer-slow-fixture.png" width="1" height="1" alt="">
               <p data-public-chrome="support">Support</p>
               <script>
                   const publicChrome = { support: ["Refund support"] };
                   for (const node of document.querySelectorAll("[data-public-chrome]")) node.textContent = publicChrome[node.dataset.publicChrome][0];
               </script>`
            : "";
    const body =
        slug === "about"
            ? `<header class="site-header"><nav><a href="#suite">Creative Suite</a></nav></header><main style="height:200vh"><h1>SupDance</h1><img src="/supdance-footer-slow-fixture.png" width="1" height="1" alt=""></main><section id="suite" style="height:110vh"><h2>Creative Suite</h2></section>
           <script>const lang = new URLSearchParams(parent.location.search).get("lang");
           if (lang === "de-DE") { document.documentElement.lang = lang; document.querySelector("h2").textContent = "Kreativ-Suite"; }</script>${aboutFooter}`
            : slug === "custom-support"
              ? "<main><article><header><h1>Custom support article</h1></header><p>Original help content</p><footer>Article notes</footer></article></main>"
              : `<main><h1>${slug}</h1>${refundMarkup}</main><footer class="sd-unified-footer">${storedAboutLink}</footer>`;
    return `<!doctype html><html lang="en-US"><head><title>${slug}</title><style>body{margin:0}</style></head><body>${body}</body></html>`;
}

function fixtureResponse(request) {
    const { pathname } = new URL(request.url);
    const ok = (data) => Response.json({ code: 0, data, msg: "ok" });
    if (pathname.startsWith(plugin + "/pages/")) {
        const slug = pathname.split("/").at(-1);
        if (knownPages.has(slug)) return ok({ slug, title: slug, html: managedHtml(slug) });
    }
    if (pathname === plugin + "/sidebar-dock") {
        const config = DEFAULT_HTML_SIDEBAR_DOCK_CONFIG;
        return ok({ sidebarDock: { ...config, cards: config.cards.map((card) => (card.id === "about" ? { ...card, href: "/html/about" } : card)) } });
    }
    if (pathname === plugin + "/site-footer") return ok({ siteFooter: DEFAULT_HTML_SITE_FOOTER_CONFIG });
    if (pathname === "/api/plugins/supdance/status") return ok({ "supdance-html-page-manager": true });
    if (pathname === "/api/auth/session") return ok({ user: null, features: {}, runtimeLimits: {}, drawingEngine: {}, referralAvailable: false });
    return Response.json({ code: 404, msg: "Not in the About fixture" }, { status: 404 });
}

async function availablePort() {
    const socket = createServer().listen(0, "127.0.0.1");
    await once(socket, "listening");
    const { port } = socket.address();
    await new Promise((resolve, reject) => socket.close((error) => (error ? reject(error) : resolve())));
    return port;
}

export async function startAboutFixture(dist) {
    const source = resolve(dist);
    const root = await mkdtemp(join(tmpdir(), "supdance-about-e2e-"));
    const api = Bun.serve({ hostname: "127.0.0.1", port: 0, fetch: fixtureResponse });
    let nginx;
    let startupError;
    const close = async () => {
        if (nginx?.pid && nginx.exitCode === null) {
            const exited = once(nginx, "exit");
            nginx.kill();
            await exited;
        }
        api.stop(true);
        await rm(root, { recursive: true, force: true });
    };

    try {
        const html = join(root, "html");
        await mkdir(html);
        for (const name of await readdir(source)) {
            const target = join(html, name);
            if (name === "_about-entry.html") await copyFile(join(source, name), target);
            else await symlink(join(source, name), target);
        }
        const port = await availablePort();
        const nginxConfig = await readFile(new URL("../../nginx.conf", import.meta.url), "utf8");
        const config = nginxConfig
            .replace("listen 3000;", `listen 127.0.0.1:${port};`)
            .replace("root /usr/share/nginx/html;", `root "${html}";`)
            .replace("/var/log/nginx/access.log", `"${join(root, "access.log")}"`)
            .replaceAll("backend:8080", `127.0.0.1:${api.port}`);
        const mimeTypes = process.env.NGINX_MIME_TYPES ?? "/etc/nginx/mime.types";
        await access(mimeTypes);
        const file = join(root, "nginx.conf");
        await writeFile(file, `error_log stderr; pid "${join(root, "nginx.pid")}"; events {} http { include "${mimeTypes}"; ${config} }`);
        nginx = spawn(process.env.NGINX_BIN ?? "nginx", ["-p", root, "-c", file, "-g", "daemon off;"], { stdio: "inherit" });
        nginx.on("error", (error) => {
            startupError = error;
        });
        const origin = `http://127.0.0.1:${port}`;
        for (let attempt = 0; attempt < 100; attempt++) {
            if (startupError) throw startupError;
            if (nginx.exitCode !== null) throw new Error(`Nginx exited with status ${nginx.exitCode}`);
            const response = await fetch(origin).catch(() => null);
            if (response?.ok) {
                await response.body?.cancel();
                return { origin, close, hideAboutEntry: () => rename(join(html, "_about-entry.html"), join(root, "hidden-about.html")) };
            }
            await Bun.sleep(100);
        }
        throw new Error("Nginx did not start");
    } catch (error) {
        await close();
        throw error;
    }
}
