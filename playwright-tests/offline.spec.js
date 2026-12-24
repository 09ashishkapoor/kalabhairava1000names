const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const { test, expect } = require("@playwright/test");

const DIST = path.join(__dirname, "..", "dist");
const TYPES = {
	".html": "text/html; charset=utf-8",
	".js": "text/javascript",
	".css": "text/css",
	".json": "application/json",
	".webmanifest": "application/manifest+json",
	".woff2": "font/woff2",
};

// Playwright's offline switch does not reach requests made by a service
// worker, so these tests have a server of their own that really goes away.
let server;
let origin;

test.beforeEach(async () => {
	server = http.createServer((request, response) => {
		let file = path.join(DIST, decodeURIComponent(new URL(request.url, "http://x").pathname));
		if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, "index.html");
		if (!fs.existsSync(file)) {
			response.writeHead(404).end();
			return;
		}
		response.writeHead(200, { "Content-Type": TYPES[path.extname(file)] ?? "application/octet-stream" });
		fs.createReadStream(file).pipe(response);
	});
	await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
	origin = `http://127.0.0.1:${server.address().port}`;
});

async function stopServer() {
	if (!server.listening) return;
	const closed = new Promise((resolve) => server.close(resolve));
	server.closeAllConnections();
	await closed;
}

test.afterEach(stopServer);

test.use({ serviceWorkers: "allow" });

async function openOnlineOnce(page) {
	await page.goto(`${origin}/`, { waitUntil: "load" });
	await page.evaluate(() => navigator.serviceWorker.ready);
	await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
}

test("after one visit the whole book reads offline", async ({ page }) => {
	await openOnlineOnce(page);
	await page.goto(`${origin}/names/bhairavaya/`, { waitUntil: "load" });
	await expect
		.poll(() => page.evaluate(async () => Boolean(await caches.match("/names/bhairavaya/"))))
		.toBe(true);
	await stopServer();

	// The far end of the book, never opened before.
	await page.goto(`${origin}/?set=91`, { waitUntil: "load" });
	await expect(page.locator("#headSet")).toHaveText("91");
	await expect(page.locator(".page-elab p").first()).not.toBeEmpty();
	await page.locator("#q").fill("destroyer of fear");
	await expect(page.locator("#toc button[data-pos]").first()).toBeVisible();
	expect(await page.evaluate(() => document.fonts.check('20px "Tiro Devanagari Sanskrit"', "भैरव"))).toBe(true);

	await page.goto(`${origin}/chant/?name=900`, { waitUntil: "load" });
	await expect(page.locator("#chantNo")).toHaveValue("900");

	await page.goto(`${origin}/names/bhairavaya/`, { waitUntil: "load" });
	await expect(page.locator("h1 .iast-title")).toHaveText("Bhairavāya");

	await page.goto(`${origin}/names/sometaraya/`, { waitUntil: "load" });
	await expect(page.getByRole("heading", { level: 1 })).toHaveText("This page is not on your device");
});

test("online readers get the current page, not the stored one", async ({ page }) => {
	await openOnlineOnce(page);
	await page.evaluate(async () => {
		const cache = await caches.open("kalabhairava-pages");
		await cache.put("/about/", new Response("<h1>old copy</h1>", { headers: { "Content-Type": "text/html" } }));
	});
	await page.goto(`${origin}/about/`, { waitUntil: "load" });
	await expect(page.getByRole("heading", { level: 1 })).not.toHaveText("old copy");
});

test("stores from earlier versions are cleared", async ({ page }) => {
	await openOnlineOnce(page);
	await page.evaluate(async () => {
		await caches.open("kalabhairava-shell-old");
		await (await navigator.serviceWorker.ready).unregister();
	});
	await openOnlineOnce(page);
	await expect
		.poll(() => page.evaluate(async () => (await caches.keys()).includes("kalabhairava-shell-old")))
		.toBe(false);
});
