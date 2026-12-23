const { test, expect } = require("@playwright/test");
const { blockExternalTelemetry, gotoHome, gotoName, gotoRange } = require("./helpers/site");

test("the homepage server-renders the first set of eleven", async ({ page }) => {
	await gotoHome(page);
	await expect(page.locator("#headSet")).toHaveText("01");
	await expect(page.locator("#headRange")).toHaveText("1–11");
	await expect(page.locator("#toc button")).toHaveCount(11);
	await expect(page.locator(".reader .leaf-right .page-name")).toHaveText("भैरवाय");
	await expect(page.locator(".reader .leaf-right .page-iast")).toHaveText("Bhairavāya");
});

test("the reader pages to the next set and back", async ({ page }) => {
	await gotoHome(page);
	await page.locator("#next").click();
	await expect(page.locator("#headSet")).toHaveText("02");
	await expect(page.locator("#headRange")).toHaveText("12–22");
	await expect(page.locator("#toc button")).toHaveCount(11);
	await page.locator("#prev").click();
	await expect(page.locator("#headSet")).toHaveText("01");
});

test("the reader search spans all 1,000 names, tokenizes, and is accent-insensitive", async ({ page }) => {
	await gotoHome(page);
	await page.locator("#q").fill("destroyer of fear");
	await expect(page.locator("#toc button[data-pos] .i").first()).toHaveText("Bhairavāya");
	await expect(page.locator("#toc button[data-pos] .m").first()).toContainText(/fear/i);
	await expect(page.locator("#findCount")).not.toHaveText("0/1000");

	await page.locator("#q").fill("sivaya");
	await expect(page.locator("#toc button[data-pos] .i").first()).toContainText("Śivāya");

	await page.locator("#q").fill("bhairava");
	await expect(page.locator("#findCount")).not.toHaveText("4/1000");

	await page.locator("#q").fill("zzzznotaname");
	await expect(page.locator("#findCount")).toHaveText("0/1000");
	await expect(page.locator("#toc .none.on")).toHaveText(
		"No name in the book matches that search.",
	);
});

test("the reader turns name by name across a set boundary", async ({ page }) => {
	await gotoHome(page);
	const iast = page.locator(".reader .leaf-right .page-iast");
	await expect(page.locator("#prevName")).toBeDisabled();
	await page.locator("#toc button").nth(10).click();
	const last = await iast.textContent();
	await page.locator("#nextName").click();
	await expect(page.locator("#headSet")).toHaveText("02");
	await expect(page.locator(".page-eyebrow").first()).toContainText("Name 12 of");
	await expect(page.locator("#nextName")).toBeFocused();
	await page.locator("#prevName").click();
	await expect(page.locator("#headSet")).toHaveText("01");
	await expect(iast).toHaveText(last);
});

test("a failed set load keeps the open name", async ({ page }) => {
	await gotoHome(page);
	await page.locator("#toc button").nth(10).click();
	await page.route("**/data_chunk_*.json", (route) => route.abort());
	await page.locator("#nextName").click();
	await expect(page.locator("#readerStatus")).toContainText("Could not load set 2");
	await expect(page.locator(".page-eyebrow").first()).toContainText("Name 11 of");
});

test("a returning reader can continue where they stopped", async ({ page }) => {
	await gotoHome(page);
	await expect(page.locator("#resume")).toBeHidden();
	await page.locator("#next").click();
	await expect(page.locator("#headSet")).toHaveText("02");
	await page.locator("#toc button").nth(2).click();
	await page.goto("/", { waitUntil: "load" });
	await expect(page.locator("#resume")).toContainText("Continue from name 14");
	await page.locator("#resume").click();
	await expect(page.locator(".page-eyebrow").first()).toContainText("Name 14 of");
});

test("clicking a search result opens that name in the reader", async ({ page }) => {
	await gotoHome(page);
	await page.locator("#q").fill("fear");
	await expect(page.locator("#toc button[data-pos]").first()).toBeVisible();
	const iast = await page.locator("#toc button[data-pos] .i").first().textContent();
	await page.locator("#toc button[data-pos]").first().click();
	await expect(page.locator(".reader .leaf-right .page-iast")).toHaveText(iast);
});

test("a name page renders Devanagari, IAST, the spelling table and the pager", async ({ page }) => {
	await gotoName(page);
	await expect(page.locator("h1 .dev-title")).toHaveText("भैरवाय");
	await expect(page.getByRole("heading", { level: 1 })).toContainText("Bhairavāya");
	await expect(page.locator(".iast-title")).toHaveText("Bhairavāya");
	await expect(page.locator(".spellings dt")).toHaveText([
		"Devanagari",
		"IAST",
		"Common spelling",
		"Source form",
		"Also spelled",
	]);
	await expect(page.locator(".pager a.next")).toHaveAttribute("href", "/names/bhutanathaya/");
});

test("a range page lists one hundred names in two columns with range tabs", async ({ page }) => {
	await gotoRange(page);
	await expect(page.locator(".index-cols .nrow")).toHaveCount(100);
	await expect(page.locator('.rtabs a[aria-current="page"]')).toHaveText("1–100");
	await expect(page.locator(".nrow#name-1")).toBeVisible();
});

test("words stay separated from inline emphasis and links", async ({ page }) => {
	await gotoHome(page);
	await expect(page.locator(".cover .lede")).toContainText("explanations for chanting");
	await expect(page.locator("#about")).toContainText("Read the sources and editorial notes");
});

test("the night control persists the reader's choice", async ({ page }) => {
	await gotoHome(page);
	await expect(page.locator("html")).not.toHaveAttribute("data-theme", "night");
	await expect(page.locator(".theme .moon")).toBeVisible();
	await expect(page.locator(".theme .sun")).toBeHidden();
	await page.locator("[data-theme-toggle]").click();
	await expect(page.locator(".theme .sun")).toBeVisible();
	await expect(page.locator(".theme .moon")).toBeHidden();
	await expect(page.locator("html")).toHaveAttribute("data-theme", "night");
	await expect(page.locator("[data-theme-toggle]")).toHaveAttribute("aria-pressed", "true");
	await page.reload({ waitUntil: "load" });
	await expect(page.locator("html")).toHaveAttribute("data-theme", "night");
	await page.locator("[data-theme-toggle]").click();
	await expect(page.locator("html")).not.toHaveAttribute("data-theme", "night");
});

test("unknown URLs return a real 404", async ({ page }) => {
	await blockExternalTelemetry(page);
	const response = await page.goto("/this-page-does-not-exist/", { waitUntil: "load" });
	expect(response.status()).toBe(404);
});

test("no page loads analytics", async ({ page }) => {
	const trackers = [];
	page.on("request", (request) => {
		if (/googletagmanager|google-analytics/.test(request.url())) trackers.push(request.url());
	});
	for (const path of ["/", "/names/bhairavaya/"]) {
		await page.goto(path, { waitUntil: "networkidle" });
	}
	expect(trackers).toEqual([]);
});

test("there are no failed same-origin requests on a page", async ({ page }) => {
	const failed = [];
	page.on("requestfailed", (request) => {
		const url = request.url();
		if (url.startsWith("http://127.0.0.1") || url.startsWith("http://localhost")) {
			failed.push(url);
		}
	});
	await page.goto("/names/bhairavaya/", { waitUntil: "networkidle" });
	expect(failed).toEqual([]);
});
