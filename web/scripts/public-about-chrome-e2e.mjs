import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import footerContent from "../public/supdance-footer-content.json";

const publicFooter = "footer[data-public-site-footer]";
const footerLink = publicFooter + " a";

const entries = [
    ["home sidebar", "/", "a.sd-dock-card"],
    ["create sidebar", "/create", "a.sd-dock-card"],
    ["MCP header", "/mcp", "[data-public-site-header] nav a"],
    ["MCP body", "/mcp", "a.mcp-btn-pill-dark-outline"],
    ["MCP footer", "/mcp", footerLink],
    ["legal footer", "/legal", footerLink],
    ["terms footer", "/terms", footerLink],
    ["privacy footer", "/privacy", footerLink],
    ["AUP footer", "/aup", footerLink],
    ["pricing footer", "/pricing.html", footerLink],
    ["credits footer", "/welcome/credits.html", footerLink],
    ["refund footer", "/html/refund", footerLink, true],
    ["last-bus footer", "/html/last-bus", footerLink, true],
    ["refund alternate URL footer", "/p/refund", footerLink, true],
    ["last-bus alternate URL footer", "/p/last-bus", footerLink, true],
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
        const footer = page.frameLocator("iframe[srcdoc]").locator(publicFooter);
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

async function verifyUnifiedFooters(page, origin, fixture) {
    const frame = page.frameLocator("iframe[srcdoc]");
    const routes = [["About", "/about", footerLink, true], ...entries.filter(([, , selector]) => selector === footerLink)];
    if (fixture) routes.push(["Custom support without authored chrome", "/html/custom-support", footerLink, true]);
    await page.addInitScript(() => localStorage.setItem("yingce:locale", JSON.stringify({ state: { locale: "de-DE" }, version: 0 })));
    for (const width of [1440, 390]) {
        await page.setViewportSize({ width, height: 900 });
        let expected;
        for (const [name, path, , embedded] of routes) {
            await page.goto(origin + path + "?lang=de-DE", { waitUntil: "domcontentloaded" });
            const footer = (embedded ? frame : page).locator(publicFooter);
            const header = (embedded ? frame : page).locator("header[data-public-site-header]");
            await footer.locator('a[href="/about"]').filter({ hasText: "Über uns" }).waitFor();
            if (name === "About") {
                await frame.locator("header.site-header").waitFor();
                assert.equal(await header.count(), 0, name);
            } else {
                await header.locator(".sd-public-header-language").waitFor();
                assert.equal(await header.count(), 1, name);
                assert.equal(await header.locator(".sd-public-header-language").inputValue(), "de-DE", name);
                if (width === 390) await header.locator(".sd-public-header-menu").click();
                assert.equal(await header.locator('nav a[href="/about"]').textContent(), "Über uns", name);
            }
            assert.equal(await footer.count(), 1, name);
            assert.equal(await footer.locator(".supdance-footer-brand .supdance-footer-company").textContent(), "Blacklake Global LLC", name);
            assert.equal(await footer.locator(".supdance-footer-bottom > span").textContent(), "© 2026 Blacklake Global LLC. All rights reserved.", name);
            assert.equal(await footer.locator('a[href*="beian.miit.gov.cn"]').count(), 0, name);
            const state = await footer.evaluate((node) => ({
                sections: [...node.querySelectorAll("[data-footer-section] > h2")].map((element) => element.textContent),
                links: [...node.querySelectorAll("a[href]")].map((element) => [element.getAttribute("href"), element.textContent]),
                socials: [...node.querySelectorAll("[data-social]")].map((element) => element.getAttribute("data-social")),
                background: getComputedStyle(node).backgroundColor,
                grid: getComputedStyle(node.querySelector(".supdance-footer-grid")).gridTemplateColumns.split(" ").length,
                width: Math.round(node.getBoundingClientRect().width),
            }));
            expected ??= state;
            assert.deepEqual(state, expected, name + " at " + width + "px");
            if (name === "About") {
                const drawer = width === 390 && (await frame.locator("#mobile-menu-btn").isVisible());
                if (drawer) await frame.locator("#mobile-menu-btn").click();
                const menu = frame.locator(drawer ? "#mobile-drawer" : "header.site-header");
                await Promise.all([page.waitForURL(origin + "/about?lang=de-DE#suite"), menu.locator('a[data-about-section="#suite"]').click()]);
            }
            const details = footer.locator("[data-model-category=image] > details");
            await details.locator("summary").click();
            assert.notEqual(await details.getAttribute("open"), null, name);
            await details.locator("summary").click();
            assert.equal(await details.getAttribute("open"), null, name);
            const destination = path === "/legal" ? "/privacy" : "/legal";
            await Promise.all([page.waitForURL(origin + destination), footer.locator(`a[href="${destination}"]`).click()]);
            console.log(`PASS ${name}: shared footer at ${width}px, model disclosure and direct ${destination} link`);
        }
    }

    for (const [locale, copy] of Object.entries(footerContent.copy)) {
        await page.goto(origin + "/pricing.html?lang=" + locale, { waitUntil: "domcontentloaded" });
        const footer = page.locator(publicFooter);
        await footer.getByRole("heading", { name: copy.support, exact: true }).waitFor();
        assert.equal(await footer.locator('a[href="/about"]').textContent(), footerContent.navigationLabels[locale].production.at(-1));
        console.log(`PASS ${locale}: localized shared footer headings and About link`);
    }

    if (fixture) {
        const configPath = "**/api/plugins/supdance-html-page-manager/site-footer";
        const overrides = async (route) => {
            await route.fulfill({
                json: {
                    code: 0,
                    data: {
                        siteFooter: {
                            enabled: true,
                            header: { enabled: true, links: [{ label: "Support index", href: "/legal" }] },
                            sitePages: [
                                { path: "/html/custom-support", showHeader: false, showFooter: true },
                                { path: "/welcome/credits.html", showHeader: true, showFooter: false },
                            ],
                        },
                    },
                },
            });
        };
        await page.route(configPath, overrides);
        await page.goto(origin + "/p/custom-support", { waitUntil: "domcontentloaded" });
        await frame.locator(publicFooter).waitFor();
        assert.equal(await frame.locator("header[data-public-site-header]").count(), 0);
        assert.equal(await frame.locator("article header h1").textContent(), "Custom support article");
        assert.equal(await frame.locator("article > footer").textContent(), "Article notes");
        await page.goto(origin + "/welcome/credits.html", { waitUntil: "domcontentloaded" });
        const staticHeader = page.locator("header[data-public-site-header]");
        await staticHeader.locator(".sd-public-header-menu").click();
        await staticHeader.getByRole("link", { name: "Support index" }).waitFor();
        assert.equal(await page.locator("footer:visible").count(), 0);
        await page.unroute(configPath, overrides);
        console.log("PASS saved navigation and independent overrides on custom, alias and static pages");

        let releaseResource;
        const heldResource = new Promise((resolve) => (releaseResource = resolve));
        const slowResource = "**/supdance-footer-slow-fixture.png";
        const holdRequest = async (route) => {
            await heldResource;
            await route.abort().catch(() => undefined);
        };
        await page.route(slowResource, holdRequest);
        try {
            await page.goto(origin + "/about?lang=de-DE", { waitUntil: "domcontentloaded" });
            const section = frame.locator('header.site-header a[data-about-section="#suite"]');
            await section.waitFor();
            assert.equal(await section.evaluate((node) => node.ownerDocument.readyState), "interactive");
            await Promise.all([page.waitForURL(origin + "/about?lang=de-DE#suite", { waitUntil: "commit" }), section.click()]);
            console.log("PASS original About header keeps the language query before iframe resources finish loading");

            await page.goto(origin + "/html/refund", { waitUntil: "domcontentloaded" });
            const earlyLink = frame.locator(`${footerLink}[href="/legal"]`);
            await earlyLink.waitFor();
            assert.equal(await earlyLink.evaluate((node) => node.ownerDocument.readyState), "interactive");
            await Promise.all([page.waitForURL(origin + "/legal", { waitUntil: "domcontentloaded" }), earlyLink.click()]);
            console.log("PASS managed footer navigation before iframe resources finish loading");
        } finally {
            releaseResource();
            await page.unroute(slowResource, holdRequest);
        }

        await page.route("**/api/plugins/supdance-html-page-manager/site-footer", async (route) => {
            await route.fulfill({ json: { code: 0, data: { siteFooter: { enabled: false } } } });
        });
        for (const path of ["/pricing.html", "/mcp", "/html/refund", "/about"]) {
            await page.goto(origin + path, { waitUntil: "networkidle" });
            const document = path.startsWith("/html/") || path === "/about" ? frame : page;
            assert.equal(
                await document
                    .locator("footer:visible")
                    .filter({ has: document.locator('a[href="/about"]') })
                    .count(),
                0,
                path,
            );
        }
        console.log("PASS disabled footer configuration on all rendering paths");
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
    page.setDefaultTimeout(45_000);
    await run(page, origin);
    await verifyFooter(page, origin, fixture);
    await verifyUnifiedFooters(page, origin, fixture);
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
