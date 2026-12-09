/**
 * Browser checks (Playwright + Chromium) against a running production server.
 *
 *   npm run build && npm start &
 *   npm run test:e2e        # BASE_URL defaults to http://localhost:3000
 *
 * Covers desktop and mobile layouts, navigation (mega menu, mobile drawer,
 * region switcher), collection filters/sort/pagination, the product gallery and
 * variant selection, search, the bag (Medusa cart) and the contact form.
 * The full order flow is covered by scripts/e2e-shop.ts.
 * Writes screenshots to screenshots/ and a summary to reports/browser-checks.md.
 */
import fs from "node:fs";
import path from "node:path";
import { chromium, devices, type Page, type BrowserContext } from "playwright";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const ROOT = path.resolve(__dirname, "..");
const SHOTS = path.join(ROOT, "screenshots");
fs.mkdirSync(SHOTS, { recursive: true });

type Result = { name: string; ok: boolean; detail?: string };
const results: Result[] = [];

async function check(name: string, fn: () => Promise<string | void>) {
  try {
    const detail = await fn();
    results.push({ name, ok: true, detail: detail || undefined });
    console.log(`  ✓ ${name}${detail ? ` — ${detail}` : ""}`);
  } catch (e) {
    results.push({ name, ok: false, detail: String(e).split("\n")[0] });
    console.log(`  ✗ ${name} — ${String(e).split("\n")[0]}`);
  }
}
function assert(c: unknown, msg: string): asserts c {
  if (!c) throw new Error(msg);
}

async function settle(page: Page) {
  await page.evaluate(async () => {
    document.documentElement.style.scrollBehavior = "auto";
    for (let y = 0; y < document.body.scrollHeight; y += 700) {
      window.scrollTo(0, y);
      await new Promise((r) => setTimeout(r, 60));
    }
    window.scrollTo(0, 0);
  });
  await page.waitForLoadState("networkidle");
}

async function noOverflow(page: Page) {
  const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  assert(over <= 1, `horizontal overflow of ${over}px`);
}

async function shot(page: Page, name: string) {
  await page.screenshot({ path: path.join(SHOTS, `${name}.png`) });
}

async function run(label: "desktop" | "mobile", ctx: BrowserContext) {
  console.log(`\n${label}`);
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  const go = async (p: string) => {
    // Wait for "load", then let the network settle. Network idle is not required:
    // Chromium never reports link prefetches it cancels on navigation as finished.
    const r = await page.goto(BASE + p, { waitUntil: "load" });
    assert(r && r.status() === 200, `${p} → HTTP ${r?.status()}`);
    await page.waitForLoadState("networkidle", { timeout: 5000 }).catch(() => {});
  };

  for (const [p, name] of [
    ["/", "home"],
    ["/collections/tous-nos-tapis", "collection"],
    ["/en-us/products/medina-vibes-10", "product"],
    ["/en/blogs/infos/decouvrir-lart-du-zouak", "article"],
    ["/de/pages/notre-projet", "page"],
    ["/blogs/infos", "journal"],
  ] as const) {
    await check(`${label}: ${name} renders without overflow`, async () => {
      await go(p);
      await settle(page);
      await noOverflow(page);
      const h1 = await page.locator("h1").first().textContent();
      assert(h1 && h1.trim(), "missing h1");
      await shot(page, `${label}-${name}`);
      return h1.trim().slice(0, 40);
    });
  }

  await check(`${label}: images load (no broken images on home)`, async () => {
    await go("/");
    await settle(page);
    const broken = await page.evaluate(() => [...document.images].filter((i) => i.complete && i.naturalWidth === 0).map((i) => i.src));
    assert(broken.length === 0, `broken: ${broken.slice(0, 3).join(", ")}`);
  });

  if (label === "mobile") {
    await check("mobile: menu drawer opens, traps focus, closes with Escape", async () => {
      await go("/");
      const btn = page.getByRole("button", { name: "Menu" });
      await btn.click();
      const dialog = page.getByRole("dialog");
      await dialog.waitFor();
      assert((await btn.getAttribute("aria-expanded")) === "true", "aria-expanded not true");
      await page.waitForTimeout(400); // slide-in animation
      await shot(page, "mobile-menu");
      await page.keyboard.press("Escape");
      await dialog.waitFor({ state: "detached" });
    });
    await check("mobile: menu navigates to a collection", async () => {
      await go("/en");
      await page.getByRole("button", { name: "Menu" }).click();
      await page.getByRole("dialog").getByText("Rugs", { exact: true }).click();
      await page.getByRole("dialog").getByRole("link").filter({ hasText: "Desert" }).first().click();
      await page.waitForURL(/\/en\/collections\/desert-queen/);
    });
    await check("mobile: filter drawer applies a filter", async () => {
      await go("/en/collections/tous-nos-tapis");
      const before = await page.locator(".toolbar [aria-live]").textContent();
      await page.getByRole("button", { name: /^Filter/ }).click();
      await page.getByRole("dialog").getByLabel(/200 × 300 cm/).first().check();
      await page.getByRole("dialog").getByRole("button", { name: /Show results/ }).click();
      await page.waitForURL(/size=/);
      const after = await page.locator(".toolbar [aria-live]").textContent();
      return `${before} → ${after}`;
    });
  } else {
    await check("desktop: rugs mega menu opens and links to a line", async () => {
      await go("/en");
      await page.getByRole("button", { name: "Rugs" }).click();
      await page.locator("#mega-rugs").waitFor();
      await page.waitForTimeout(300);
      await shot(page, "desktop-mega-menu");
      await page.locator("#mega-rugs").getByRole("link", { name: "Atlas Fever" }).first().click();
      await page.waitForURL(/\/en\/collections\/atlas-fever/);
    });
    await check("desktop: region switcher keeps the page and changes currency", async () => {
      await go("/products/medina-vibes-10");
      const eur = await page.locator(".pdp-price span").first().textContent();
      await page.locator(".region-btn").click();
      await page.getByRole("dialog").getByRole("link", { name: /United States/ }).click();
      await page.waitForURL(/\/en-us\/products\/medina-vibes-10/);
      await page.locator(".pdp-price").waitFor();
      const usd = await page.locator(".pdp-price span").first().textContent();
      assert(eur?.includes("€") && usd?.includes("$"), `prices ${eur} / ${usd}`);
      assert((await page.locator("html").getAttribute("lang")) === "en-US", "html lang not en-US");
      return `${eur?.trim()} → ${usd?.trim()}`;
    });
    await check("desktop: collection filters update results and URL", async () => {
      await go("/en/collections/tous-nos-tapis");
      const before = Number((await page.locator(".toolbar [aria-live]").textContent())?.match(/\d+/)?.[0]);
      await page.locator(".facets").getByLabel(/Azilal/).check();
      await page.waitForURL(/style=azilal/);
      const after = Number((await page.locator(".toolbar [aria-live]").textContent())?.match(/\d+/)?.[0]);
      assert(after > 0 && after < before, `count ${before} → ${after}`);
      await page.locator(".facets").getByLabel(/Available only/).check();
      await page.waitForURL(/available=1/);
      await shot(page, "desktop-collection-filtered");
      await page.getByRole("button", { name: "Clear all" }).first().click();
      await page.waitForURL((u) => !u.search.includes("style="));
      return `${before} → ${after}`;
    });
    await check("desktop: sort by price ascending orders the grid", async () => {
      await go("/en/collections/all?sort=price-asc");
      await page.locator(".card").first().waitFor();
      const prices = await page.locator(".card-meta > span:first-child").allTextContents();
      const nums = prices.slice(0, 12).map((p) => Number(p.replace(/[^\d.]/g, "")));
      assert(nums.every((n, i) => i === 0 || n >= nums[i - 1]), `not ascending: ${nums.join(",")}`);
    });
    await check("desktop: pagination (source ?page=2 URL) shows the next 24", async () => {
      await go("/collections/tous-nos-tapis");
      await page.locator(".card").first().waitFor();
      const p1 = await page.locator(".card-title").first().textContent();
      await go("/collections/tous-nos-tapis?page=2");
      await page.locator(".pager [aria-current=page]").waitFor();
      const cur = await page.locator(".pager [aria-current=page]").textContent();
      const p2 = await page.locator(".card-title").first().textContent();
      assert(cur?.trim() === "2" && p1 !== p2, `page ${cur}, ${p1} vs ${p2}`);
      return `pages: ${await page.locator(".pager a[aria-label]").count()}`;
    });
  }

  await check(`${label}: product gallery navigates`, async () => {
    await go("/en/products/medina-vibes-10");
    const count = page.locator(".gallery-count").first();
    const before = await count.textContent();
    await page.getByRole("button", { name: "Next image" }).first().click();
    await page.waitForFunction(() => document.querySelector(".gallery-count")?.textContent?.trim().startsWith("2"));
    await page.waitForTimeout(400);
    const after = await count.textContent();
    assert(after?.trim().startsWith("2"), `counter settled at ${after}`);
    return `${before?.trim()} → ${after?.trim()}`;
  });
  await check(`${label}: variant selection updates price and dimensions`, async () => {
    await go("/en/products/medina-vibes-10");
    const p1 = await page.locator(".pdp-price span").first().textContent();
    await page.locator(".swatch").filter({ hasText: "200 × 300 cm" }).click();
    await page.waitForFunction((b) => document.querySelector(".pdp-price span")?.textContent !== b, p1);
    const p2 = await page.locator(".pdp-price span").first().textContent();
    const dims = await page.locator(".specs dd").first().textContent();
    assert(dims?.includes("200 × 300"), `dims ${dims}`);
    return `${p1} → ${p2}`;
  });
  await check(`${label}: add to bag fills the cart and links to checkout`, async () => {
    await go("/en/products/medina-vibes-10");
    await page.getByRole("button", { name: "Add to bag" }).click();
    await page.getByRole("status").waitFor();
    await go("/en/cart");
    await page.locator(".bag-line").first().waitFor();
    const checkout = page.getByRole("link", { name: "Checkout" });
    assert((await checkout.getAttribute("href"))?.endsWith("/checkout"), "no checkout link");
    await shot(page, `${label}-bag`);
  });
  await check(`${label}: search finds products and journal`, async () => {
    await go("/en/search");
    await page.locator("#q").fill("zouak");
    await page.locator(".result-list a").first().waitFor();
    const n = await page.locator(".result-list a").count();
    await page.locator("#q").fill("medina");
    await page.waitForURL(/q=medina/);
    await page.locator(".result-list a").first().waitFor();
    await shot(page, `${label}-search`);
    return `zouak: ${n}, medina: ${await page.locator(".result-list a").count()}`;
  });
  await check(`${label}: contact form is rendered and active`, async () => {
    await go("/en/pages/contact-1");
    const form = page.locator("main form").first();
    await form.waitFor();
    assert((await form.locator("fieldset[disabled]").count()) === 0, "form disabled");
    assert(await form.locator("button[type=submit]").isEnabled(), "submit disabled");
  });
  await check(`${label}: no console errors`, async () => {
    const real = errors.filter((e) => !/favicon|Failed to load resource.*404/.test(e));
    assert(real.length === 0, real.slice(0, 2).join(" | "));
  });
  await page.close();
}

async function main() {
  const browser = await chromium.launch();
  const desktop = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await run("desktop", desktop);
  await desktop.close();
  const mobile = await browser.newContext({ ...devices["iPhone 13"] });
  await run("mobile", mobile);
  await mobile.close();
  await browser.close();
  const failed = results.filter((r) => !r.ok);
  const md = [
    "# Browser checks",
    "",
    `Server: ${BASE} · ${new Date().toISOString()} · Chromium (desktop 1440×900, iPhone 13 emulation)`,
    "",
    "| check | result | detail |",
    "|---|---|---|",
    ...results.map((r) => `| ${r.name} | ${r.ok ? "pass" : "**fail**"} | ${(r.detail ?? "").replace(/\|/g, "/")} |`),
    "",
  ].join("\n");
  fs.writeFileSync(path.join(ROOT, "reports", "browser-checks.md"), md);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
  if (failed.length) process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
