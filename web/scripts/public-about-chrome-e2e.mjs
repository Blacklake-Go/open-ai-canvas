import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const entries = [
    ["home sidebar", "/", "a.sd-dock-card"],
    ["create sidebar", "/create", "a.sd-dock-card"],
    ["MCP header", "/mcp", ".mcp-header-nav a"],
    ["MCP body", "/mcp", "a.mcp-btn-pill-dark-outline"],
    ["MCP footer", "/mcp", "footer a"],
    ["legal footer", "/legal", "footer a"],
    ["terms footer", "/terms", "footer a"],
    ["privacy footer", "/privacy", "footer a"],
    ["AUP footer", "/aup", "footer a"],
    ["pricing footer", "/pricing.html", "footer a"],
    ["credits footer", "/welcome/credits.html", "footer a"],
    ["refund footer", "/html/refund", 'a[data-uf-i18n="about"]', true],
    ["last-bus footer", "/html/last-bus", 'a[data-uf-i18n="about"]', true],
    ["refund alternate URL footer", "/p/refund", 'a[data-uf-i18n="about"]', true],
    ["last-bus alternate URL footer", "/p/last-bus", 'a[data-uf-i18n="about"]', true],
];
const aliases = ["/html/about", "/p/about", "/about.html", "/about/"];
const canonicalUrl = "https://www.supdance.com/about";
const suffix = "?lang=de-DE&utm_source=about-qa#suite";
const normalEntry = (html) => html.replace(/(<link rel="canonical" href=")[^"]+/, `$1${canonicalUrl}`).replace(/(<meta property="og:url" content=")[^"]+/, `$1${canonicalUrl}`);

async function verifyEntries(request, origin) {
    const requestHtml = async (path) => {
        const response = await request.get(origin + path, { headers: { Accept: "text/html" }, maxRedirects: 0 });
        assert.equal(response.status(), 200, path);
        return response.text();
    };
    const index = await requestHtml("/");
    const about = await requestHtml("/about");
    assert.match(about, /<link rel="canonical" href="https:\/\/www\.supdance\.com\/about"/);
    assert.match(index, /<script type="module" crossorigin src="\/assets\//);
    assert.equal(normalEntry(index), about, "the two HTML entries must share the same frontend build");
}

async function verifyFooter(page, origin, fixture) {
    for (const width of [1440, 390]) {
        await page.setViewportSize({ width, height: 900 });
        await page.goto(origin + "/about?lang=de-DE", { waitUntil: "domcontentloaded" });
        const footer = page.frameLocator("iframe[srcdoc]").locator("footer.site-footer");
        await footer.locator("[data-footer-discovery=models]").waitFor();
        await page.waitForFunction(() => {
            const document = window.document.querySelector("iframe[srcdoc]")?.contentDocument;
            return document && Array.from(document.styleSheets).some(({ href }) => href?.endsWith("/supdance-footer-static.css"));
        });
        const links = footer.locator("[data-footer-link-section] a[href], [data-footer-link-section] summary");
        await footer.locator("[data-footer-link-section] a[href]").first().waitFor();
        const overlaps = await links.evaluateAll((items) =>
            items.flatMap((link, index) => {
                const box = link.getBoundingClientRect();
                return items.slice(index + 1).flatMap((other) => {
                    const next = other.getBoundingClientRect();
                    const overlap = Math.min(box.right, next.right) - Math.max(box.left, next.left) > 1 && Math.min(box.bottom, next.bottom) - Math.max(box.top, next.top) > 1;
                    return overlap ? [[link.textContent, other.textContent]] : [];
                });
            }),
        );
        assert.deepEqual(overlaps, [], `About footer at ${width}px has overlapping controls`);
        await Promise.all([page.waitForURL(origin + "/legal"), footer.locator('a[href="/legal"]').click()]);

        const shared = page.locator("footer.supdance-site-footer");
        const privacy = shared.locator('a[href="/privacy"]');
        const inView = page.locator("footer.supdance-site-footer[data-footer-in-view]");
        await privacy.waitFor();
        if (fixture) {
            await page.evaluate(() => {
                const promo = document.createElement("div");
                promo.id = "sdSignupPromoRoot";
                promo.style.cssText = "position:fixed;inset:0;z-index:10000;";
                document.body.append(promo);
            });
            assert.equal(await page.locator("#sdSignupPromoRoot").isVisible(), true);
        }
        await privacy.scrollIntoViewIfNeeded();
        await inView.waitFor();
        assert.equal(await page.locator("#sdSignupPromoRoot").isVisible(), false);
        await page.evaluate(() => window.scrollTo(0, 0));
        await inView.waitFor({ state: "detached" });
        if (fixture) assert.equal(await page.locator("#sdSignupPromoRoot").isVisible(), true);
        await Promise.all([page.waitForURL(origin + "/privacy"), privacy.click()]);
        console.log(`PASS About and legal footer at ${width}px: link hit targets and promo visibility`);
    }
}

async function run(page, origin) {
    const frame = page.frameLocator("iframe[srcdoc]");
    const go = (path) => page.goto(origin + path, { waitUntil: "domcontentloaded" });
    await verifyEntries(page.request, origin);
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));

    for (const [name, source, selector, embedded] of entries) {
        await go(source + "?lang=zh-CN");
        const link = (embedded ? frame : page).locator(`${selector}[href="/about"]`).first();
        try {
            await link.waitFor();
        } catch (error) {
            throw new Error(`${name} at ${page.url()}: ${(await page.locator("body").innerText()).slice(0, 300)}`, { cause: error });
        }
        if (name === "MCP body") {
            const dismiss = page.locator('#sdSignupPromoRoot .sd-sp-card:not(.is-hidden) button[data-sdsp="close"]');
            if (await dismiss.isVisible()) await dismiss.click();
        }
        const [response] = await Promise.all([page.waitForResponse((response) => response.request().isNavigationRequest() && response.url() === origin + "/about"), link.click()]);
        assert.equal(response.status(), 200, name);
        assert.equal(response.request().redirectedFrom(), null, name);
        await frame.locator("h1").waitFor();
        assert.equal(page.url(), origin + "/about", name);
        assert.equal(await page.locator('link[rel="canonical"]').getAttribute("href"), canonicalUrl, name);
        console.log(`PASS ${name}: ${source} → /about (direct HTTP 200)`);
    }

    for (const path of aliases) {
        const redirect = await page.request.get(origin + path + suffix, { maxRedirects: 0 });
        assert.equal(redirect.status(), 308, path);
        assert.equal(redirect.headers().location, "/about?lang=de-DE&utm_source=about-qa", path);
        const response = await go(path + suffix);
        assert.equal(response.status(), 200, path);
        assert.equal((await response.request().redirectedFrom()?.response())?.status(), 308, path);
        assert.equal(page.url(), origin + "/about" + suffix, path);
        await page.waitForFunction(() => {
            const document = window.document.querySelector("iframe[srcdoc]")?.contentDocument;
            const top = document?.getElementById("suite")?.getBoundingClientRect().top;
            return document?.documentElement?.lang === "de-DE" && top >= 0 && top <= 100;
        });
        console.log(`PASS ${path}: HTTP 308 → /about${suffix} (German, Suite anchor)`);
    }
    const privateEntry = await page.request.get(origin + "/_about-entry.html", { maxRedirects: 0 });
    assert.equal(privateEntry.status(), 404, "internal HTML entry must not be public");
    assert.deepEqual(errors, []);
}

let fixture;
let browser;
try {
    const configuredOrigin = process.env.ABOUT_TEST_ORIGIN;
    if (!configuredOrigin) {
        const { startAboutFixture } = await import("./public-about-fixture.mjs");
        fixture = await startAboutFixture(process.env.ABOUT_TEST_DIST ?? "dist");
    }
    const origin = fixture?.origin ?? new URL(configuredOrigin).origin;
    const executablePath = process.env.CHROME_BIN;
    browser = await chromium.launch(executablePath ? { executablePath } : { channel: "chrome" });
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, reducedMotion: "reduce" });
    page.setDefaultTimeout(20_000);
    await run(page, origin);
    await verifyFooter(page, origin, fixture);
    if (fixture) {
        await fixture.hideAboutEntry();
        const response = await page.request.get(origin + "/about");
        assert.equal(response.status(), 404, "missing About entry must not fall back to ordinary index");
        console.log("PASS missing About entry fails closed");
    }
} finally {
    await browser?.close();
    await fixture?.close();
}
