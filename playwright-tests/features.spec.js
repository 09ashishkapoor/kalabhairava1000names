const { test, expect } = require("@playwright/test");
const AxeBuilder = require("@axe-core/playwright").default;
const { gotoHome, gotoName } = require("./helpers/site");

const eyebrow = (page) => page.locator(".page-eyebrow").first();

async function expectNoSidewaysScroll(page) {
	const extra = await page.evaluate(
		() => document.documentElement.scrollWidth - document.documentElement.clientWidth,
	);
	expect(extra).toBeLessThanOrEqual(0);
}

test("the text size steps up, persists and returns to standard", async ({ page }) => {
	await gotoHome(page);
	const button = page.locator("[data-text-size]");
	const size = () =>
		page.locator(".page-one").evaluate((node) => parseFloat(getComputedStyle(node).fontSize));
	const standard = await size();
	await button.click();
	expect(await size()).toBeCloseTo(standard * 1.2, 1);
	await button.click();
	await expect(button).toHaveAttribute("aria-label", /larger\. Return to standard/);
	await page.reload({ waitUntil: "load" });
	expect(await size()).toBeCloseTo(standard * 1.4, 1);
	await button.click();
	expect(await size()).toBeCloseTo(standard, 1);
});

for (const path of ["/", "/names/bhairavaya/", "/names/301-400/", "/chant/", "/saved/"]) {
	test(`the largest text fits a small phone: ${path}`, async ({ page }) => {
		await page.setViewportSize({ width: 320, height: 640 });
		await page.addInitScript(() => {
			localStorage.setItem("pothi-text", "larger");
			localStorage.setItem("pothi-saved", "[378,951]");
		});
		await page.goto(path, { waitUntil: "networkidle" });
		await expectNoSidewaysScroll(page);
	});
}

test("a name saved in the reader is listed on the saved page and can be removed", async ({ page }) => {
	await gotoHome(page);
	await expect(page.locator("[data-saved-link]")).toBeHidden();
	await page.locator("#toc button").nth(2).click();
	await page.locator("[data-save]").click();
	await expect(page.locator("[data-save]")).toHaveText("Saved");
	await page.locator("#toc button").nth(3).click();
	await expect(page.locator("[data-save]")).toHaveText("Save");
	await page.locator("[data-saved-link]").click();

	await expect(page.locator("#savedList .no")).toHaveText(["3"]);
	await expect(page.locator("#savedEmpty")).toBeHidden();
	await page.getByRole("button", { name: /^Remove/ }).click();
	await expect(page.locator("#savedList li")).toHaveCount(0);
	await expect(page.locator("#savedEmpty")).toBeVisible();
});

test("a name page shows whether the name is saved", async ({ page }) => {
	await gotoName(page);
	await page.locator("[data-save]").click();
	await page.reload({ waitUntil: "load" });
	await expect(page.locator("[data-save]")).toHaveText("Saved");
	await page.locator("[data-save]").click();
	await expect(page.locator("[data-save]")).toHaveText("Save");
});

test("share hands the open name to the device's share menu", async ({ page }) => {
	await page.addInitScript(() => {
		navigator.share = async (data) => {
			window.shared = data;
		};
	});
	await gotoHome(page);
	await page.locator("#nextName").click();
	await page.locator("[data-share]").click();
	const shared = await page.evaluate(() => window.shared);
	expect(shared.url).toMatch(/\/names\/bhutanathaya\/$/);
	expect(shared.text).toContain("Bhūtanāthāya");
	expect(shared.text).toContain("Salutations to");
});

test("share copies the name when there is no share menu", async ({ page, context }) => {
	await context.grantPermissions(["clipboard-read", "clipboard-write"]);
	await page.addInitScript(() => {
		Object.defineProperty(Navigator.prototype, "share", { value: undefined, configurable: true });
	});
	await gotoName(page);
	await page.locator("[data-share]").click();
	await expect(page.locator(".act-status")).toHaveText("Copied, ready to paste.");
	expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(
		/Bhairavāya[\s\S]*\/names\/bhairavaya\/$/,
	);
});

test("chanting moves by tap, key and number, and keeps its own place", async ({ page }) => {
	await page.goto("/chant/?name=11", { waitUntil: "networkidle" });
	const number = page.locator("#chantNo");
	await expect(number).toHaveValue("11");
	await page.locator("#stage").click();
	await expect(number).toHaveValue("12");
	await page.keyboard.press("ArrowRight");
	await page.keyboard.press("Space");
	await expect(number).toHaveValue("14");
	await page.keyboard.press("ArrowLeft");
	await expect(number).toHaveValue("13");
	// Space on a focused button presses it once, not twice.
	await page.locator("#chantNext").focus();
	await page.keyboard.press("Space");
	await expect(number).toHaveValue("14");

	await number.fill("1000");
	await number.press("Enter");
	await expect(page.locator("#chantNext")).toBeDisabled();
	await expect(page.locator("#chantStatus")).toContainText("last of the thousand");
	await number.fill("4000");
	await number.press("Enter");
	await expect(number).toHaveValue("1000");

	await page.reload({ waitUntil: "networkidle" });
	await expect(number).toHaveValue("1000");
	expect(await page.evaluate(() => localStorage.getItem("pothi-place"))).toBeNull();
	await page.locator("#chantRestart").click();
	await expect(number).toHaveValue("1");
});

test("the reader opens the chanting view at the open name", async ({ page }) => {
	await gotoHome(page);
	await page.locator("#toc button").nth(4).click();
	await expect(eyebrow(page)).toContainText("Name 05 of");
	await page.locator("[data-chant]").click();
	await expect(page.locator("#chantNo")).toHaveValue("5");
});

test("every name fits the chanting view on a small phone", async ({ page }) => {
	await page.setViewportSize({ width: 320, height: 640 });
	await page.goto("/chant/", { waitUntil: "networkidle" });
	const tooWide = await page.evaluate(async () => {
		const next = document.getElementById("chantNext");
		const name = document.getElementById("chantDev");
		const wide = [];
		for (let n = 1; n <= 1000; n++) {
			if (name.scrollWidth > name.clientWidth + 1) wide.push(n);
			next.click();
		}
		return wide;
	});
	expect(tooWide).toEqual([]);
});

test("the chanting view asks for the screen to stay on", async ({ page }) => {
	await page.addInitScript(() => {
		Object.defineProperty(navigator, "wakeLock", {
			value: { request: async () => new EventTarget() },
		});
	});
	await page.goto("/chant/", { waitUntil: "networkidle" });
	await expect(page.locator("#chantAwake")).toBeVisible();
});

test("fonts come from this site only", async ({ page }) => {
	const outside = [];
	page.on("request", (request) => {
		if (!request.url().startsWith("http://127.0.0.1")) outside.push(request.url());
	});
	await page.goto("/", { waitUntil: "networkidle" });
	expect(outside).toEqual([]);
	const loaded = await page.evaluate(() =>
		[...document.fonts].filter((f) => f.status === "loaded").map((f) => f.family.replace(/"/g, "")),
	);
	expect(loaded).toContain("Tiro Devanagari Sanskrit");
	expect(loaded).toContain("Crimson Pro");
});

for (const path of ["/chant/", "/saved/"]) {
	for (const theme of ["day", "night"]) {
		test(`${path} passes an axe scan by ${theme}`, async ({ page }) => {
			await page.addInitScript((value) => {
				localStorage.setItem("pothi-theme", value);
				localStorage.setItem("pothi-saved", "[1,12]");
			}, theme);
			await page.goto(path, { waitUntil: "networkidle" });
			const results = await new AxeBuilder({ page })
				.include("main")
				.withTags(["wcag2a", "wcag2aa", "wcag21aa"])
				.analyze();
			expect(results.violations, JSON.stringify(results.violations, null, 2)).toEqual([]);
		});
	}
}
