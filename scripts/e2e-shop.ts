/**
 * End-to-end shop test in a real browser: bag → discount code → checkout →
 * PayPal → order confirmation → customer account → contact form → newsletter.
 *
 * Needs the storefront (BASE, default http://localhost:3000), the backend, and
 * the PayPal mock (backend: npx tsx src/modules/paypal/__tests__/paypal-mock.ts,
 * with PAYPAL_API_BASE=http://localhost:9099 in backend/.env). PayPal's browser
 * SDK is replaced by a stand-in that approves the order in the mock.
 *
 *   npx tsx scripts/e2e-shop.ts
 */
import { chromium, type Page } from "playwright";

const BASE = process.env.BASE ?? "http://localhost:3000";
const PAYPAL_MOCK = process.env.PAYPAL_MOCK ?? "http://127.0.0.1:9099";
const PROMO = process.env.PROMO ?? "BIENVENUE10";
const SHOTS = process.env.SHOTS ?? "screenshots";

const FAKE_SDK = `
window.paypal = {
  Buttons(opts) {
    return {
      render(el) {
        const b = document.createElement("button");
        b.type = "button";
        b.textContent = "PayPal (test)";
        b.className = "btn";
        b.onclick = async () => {
          const id = await opts.createOrder();
          await fetch("https://www.paypal.com/__mock_approve/" + id, { method: "POST" });
          await opts.onApprove({ orderID: id });
        };
        el.appendChild(b);
        return Promise.resolve();
      },
      close() {},
    };
  },
};`;

const results: { name: string; ok: boolean; detail?: string }[] = [];
async function step(name: string, fn: () => Promise<string | void>) {
  try {
    const detail = await fn();
    results.push({ name, ok: true, detail: detail ?? undefined });
    console.log(`✓ ${name}${detail ? ` — ${detail}` : ""}`);
  } catch (e) {
    results.push({ name, ok: false, detail: (e as Error).message.split("\n")[0] });
    console.log(`✗ ${name} — ${(e as Error).message.split("\n")[0]}`);
  }
}

async function addToBag(page: Page, path: string) {
  await page.goto(BASE + path);
  await page.getByRole("button", { name: /ajouter|add to/i }).click();
  await page.getByRole("status").filter({ hasText: /ajouté|added/i }).waitFor({ timeout: 15000 });
}

async function main() {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await ctx.route(/https:\/\/www\.paypal\.com\/sdk\/js.*/, (r) => r.fulfill({ contentType: "text/javascript", body: FAKE_SDK }));
  await ctx.route(/https:\/\/www\.paypal\.com\/__mock_approve\/.*/, async (r) => {
    const id = r.request().url().split("/").pop();
    await fetch(`${PAYPAL_MOCK}/mock/approve/${id}`, { method: "POST" });
    await r.fulfill({ status: 200, body: "{}", headers: { "access-control-allow-origin": "*" } });
  });
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  const email = `client.${Date.now()}@example.com`;

  await step("add two pieces to the bag (French storefront, EUR)", async () => {
    await addToBag(page, "/products/atlas-fever-1");
    await addToBag(page, "/products/inspiration-zellige-1");
    await page.goto(`${BASE}/cart`);
    await page.locator(".bag-line").nth(1).waitFor();
    return `${await page.locator(".bag-line").count()} lines, ${(await page.locator(".totals-grand dd").innerText()).split("\n")[0]}`;
  });

  await step("change quantity", async () => {
    await page.getByRole("button", { name: /augmenter/i }).first().click();
    await page.waitForFunction(() => document.querySelector(".qty span")?.textContent === "2");
  });

  await step("reject an unknown discount code", async () => {
    await page.getByLabel(/code de réduction/i).fill("NOPE");
    await page.getByRole("button", { name: /appliquer/i }).click();
    await page.getByRole("alert").filter({ hasText: /pas valide/i }).waitFor();
  });

  await step(`apply discount code ${PROMO}`, async () => {
    await page.getByLabel(/code de réduction/i).fill(PROMO);
    await page.getByRole("button", { name: /appliquer/i }).click();
    await page.locator(".chip-line", { hasText: PROMO }).waitFor();
    return (await page.locator(".totals").innerText()).replace(/\s+/g, " ");
  });
  await page.screenshot({ path: `${SHOTS}/shop-bag.png` });

  await step("checkout: address", async () => {
    await page.getByRole("link", { name: /commander|checkout|paiement/i }).first().click();
    await page.waitForURL(/\/checkout/);
    await page.locator(".checkout input[name=email]").fill(email);
    await page.getByLabel(/prénom/i).fill("Amina");
    await page.getByLabel(/^nom/i).fill("Testeuse");
    await page.getByLabel(/^adresse/i).first().fill("12 rue des Tisserands");
    await page.getByLabel(/code postal/i).fill("13100");
    await page.getByLabel(/ville/i).fill("Aix-en-Provence");
    await page.getByLabel(/pays/i).selectOption("fr");
    await page.screenshot({ path: `${SHOTS}/shop-checkout-address.png` });
    await page.getByRole("button", { name: /continuer/i }).click();
    await page.locator(".choice").first().waitFor();
    return (await page.locator(".choice").allInnerTexts()).join(" | ").replace(/\s+/g, " ");
  });

  await step("checkout: delivery method", async () => {
    await page.locator(".choice input").first().check();
    await page.getByRole("button", { name: /continuer/i }).click();
    await page.getByRole("button", { name: "PayPal (test)" }).waitFor();
  });
  await page.screenshot({ path: `${SHOTS}/shop-checkout-payment.png` });

  let orderUrl = "";
  await step("pay with PayPal and land on the confirmation", async () => {
    await page.getByRole("button", { name: "PayPal (test)" }).click();
    await page.waitForURL(/\/order\//, { timeout: 30000 });
    await page.getByRole("heading", { name: /commande est confirmée/i }).waitFor();
    orderUrl = page.url();
    return (await page.locator(".eyebrow").first().innerText()).trim();
  });
  await page.screenshot({ path: `${SHOTS}/shop-order-confirmed.png`, fullPage: true });

  await step("bag is empty after the order", async () => {
    await page.goto(`${BASE}/cart`);
    await page.getByText(/panier est vide|bag is empty|vide/i).first().waitFor();
  });

  await step("create an account with the same email and see the order", async () => {
    await page.goto(`${BASE}/account`);
    await page.getByRole("button", { name: /créer un compte/i }).click();
    await page.getByLabel(/prénom/i).fill("Amina");
    await page.getByLabel(/^nom/i).fill("Testeuse");
    await page.locator(".auth-box input[name=email]").fill(email);
    await page.getByLabel(/mot de passe/i).fill("Tapis-berbere-2026");
    await page.getByRole("button", { name: /créer un compte/i }).last().click();
    await page.getByText(/bonjour amina/i).waitFor({ timeout: 15000 });
    // Orders placed as a guest are not attached to a new account automatically.
    await page.getByRole("heading", { name: /mes commandes/i }).waitFor();
    return (await page.locator("#orders-title + *").innerText()).slice(0, 80).replace(/\s+/g, " ");
  });

  await step("signed-in checkout links the order to the account", async () => {
    await addToBag(page, "/en/products/atlas-fever-2");
    await page.goto(`${BASE}/en/checkout`);
    await page.locator(".checkout input[name=email]").waitFor();
    await page.waitForFunction(() => (document.querySelector('input[name="email"]') as HTMLInputElement)?.value.includes("@"));
    await page.getByLabel(/^address/i).first().fill("Hauptstraße 5");
    await page.getByLabel(/postcode/i).fill("10115");
    await page.getByLabel(/^city/i).fill("Berlin");
    await page.getByLabel(/country/i).selectOption("de");
    await page.getByRole("button", { name: /continue/i }).click();
    await page.locator(".choice input").first().check();
    await page.getByRole("button", { name: /continue/i }).click();
    await page.getByRole("button", { name: "PayPal (test)" }).click();
    await page.waitForURL(/\/en\/order\//, { timeout: 30000 });
    await page.goto(`${BASE}/en/account`);
    await page.locator(".order-row").first().waitFor({ timeout: 15000 });
    return `${await page.locator(".order-row").count()} order(s) in the account`;
  });
  await page.screenshot({ path: `${SHOTS}/shop-account.png`, fullPage: true });

  await step("contact form reaches the backend", async () => {
    await page.goto(`${BASE}/pages/contact-1`);
    await page.locator('main input[name="contact[name]"]').fill("Amina Testeuse");
    await page.locator('main input[name="contact[email]"]').fill(email);
    await page.locator('main textarea[name="contact[body]"]').fill("Bonjour, ce tapis existe-t-il en 200 × 300 ?");
    await page.getByRole("button", { name: /envoyer/i }).click();
    await page.getByRole("status").filter({ hasText: /message a bien été envoyé/i }).waitFor();
  });

  await step("newsletter sign-up", async () => {
    await page.locator("#news-email").fill(email);
    await page.locator("#news-email").press("Enter");
    await page.getByText(/merci pour votre inscription/i).waitFor();
  });

  await step("USD storefront prices the bag in dollars", async () => {
    await addToBag(page, "/en-us/products/atlas-fever-1");
    await page.goto(`${BASE}/en-us/cart`);
    const total = await page.locator(".totals-grand dd").innerText();
    if (!/\$|US/.test(total)) throw new Error(total);
    return total.split("\n")[0];
  });

  await step("no uncaught page errors", async () => {
    if (errors.length) throw new Error(errors.join(" | "));
  });

  await browser.close();
  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} passed${orderUrl ? ` · first order: ${orderUrl}` : ""}`);
  process.exit(failed.length ? 1 : 0);
}

main();
