// Needs cheerio, which is no longer a project dependency (its parsers had known
// vulnerabilities): run `npm install --no-save cheerio` before using this script.
/**
 * Capture step: produce (or unpack) an offline archive of the source store.
 *
 *   npm run capture                       # use ./Azetta-Sisters-offline.zip if present, else crawl the live site
 *   npm run capture -- --zip path/to.zip  # unpack a specific offline archive
 *   npm run capture -- --live             # force a fresh crawl of the live site
 *   npm run capture -- --refresh          # re-download files that already exist in archive/
 *
 * Output layout (identical to Azetta-Sisters-offline.zip):
 *   archive/capture-manifest.json   one entry per captured page
 *   archive/_source/html/…          raw HTML per URL
 *   archive/_source/json/…          Shopify storefront JSON (structured catalog data)
 *   archive/_assets/…               original photography
 *
 * The archive directory is git-ignored; only the normalized catalog is committed.
 */
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import { execFileSync } from "node:child_process";
import * as cheerio from "cheerio";
import pLimit from "p-limit";
import { request, EnvHttpProxyAgent, Agent, type Dispatcher } from "undici";
import {
  ARCHIVE_DIR,
  ROOT,
  SOURCE_ORIGIN,
  SOURCE_PREFIXES,
  classify,
  htmlFileFor,
  splitPrefix,
} from "./lib/config";
import { assetKey } from "./lib/assets";

const args = process.argv.slice(2);
const flag = (n: string) => args.includes(`--${n}`);
const opt = (n: string) => {
  const i = args.indexOf(`--${n}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const REFRESH = flag("refresh");
const CONCURRENCY = Number(opt("concurrency") ?? 6);
/** Shopify's standard policy handles; they are not in the sitemaps, so seed them. */
const POLICY_HANDLES = ["privacy-policy", "terms-of-service", "refund-policy", "shipping-policy", "legal-notice", "contact-information", "terms-of-sale"];
const UA = "Mozilla/5.0 (compatible; catalog-importer/1.0)";

type ManifestEntry = {
  url: string;
  locale: string;
  type: string;
  status: number;
  file?: string;
  finalUrl?: string;
  bytes?: number;
  discoveredFrom: "sitemap" | "seed" | "link" | "pagination";
  error?: string;
};

/**
 * HTTP client. Uses undici.request rather than fetch(): fetch() always sends
 * `accept-language`, which makes Shopify geo-redirect every storefront to the
 * visitor's market (e.g. /de/... → /en-us/...). Redirects are followed manually
 * and only when they stay inside the same storefront prefix.
 */
const dispatcher: Dispatcher =
  process.env.HTTPS_PROXY || process.env.https_proxy ? new EnvHttpProxyAgent() : new Agent();

type SimpleResponse = { status: number; url: string; ok: boolean; text(): Promise<string>; buffer(): Promise<Buffer> };

async function fetchWithRetry(url: string, tries = 4, hops = 0): Promise<SimpleResponse> {
  let lastErr: unknown;
  for (let i = 0; i < tries; i++) {
    try {
      const res = await request(url, {
        dispatcher,
        headers: { "user-agent": UA, accept: "*/*" },
        headersTimeout: 60_000,
        bodyTimeout: 120_000,
      });
      if (res.statusCode === 429 || res.statusCode >= 500) {
        await res.body.dump();
        await sleep(1500 * (i + 1) * (res.statusCode === 429 ? 3 : 1));
        lastErr = new Error(`HTTP ${res.statusCode}`);
        continue;
      }
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location && hops < 3) {
        await res.body.dump();
        const loc = new URL(String(res.headers.location), url).toString();
        const samePrefix = splitPrefix(new URL(loc).pathname).prefix === splitPrefix(new URL(url).pathname).prefix;
        if (!samePrefix) return { status: res.statusCode, url: loc, ok: false, text: async () => "", buffer: async () => Buffer.alloc(0) };
        const r = await fetchWithRetry(loc, tries, hops + 1);
        return r;
      }
      const buf = Buffer.from(await res.body.arrayBuffer());
      return {
        status: res.statusCode,
        url,
        ok: res.statusCode >= 200 && res.statusCode < 300,
        text: async () => buf.toString("utf8"),
        buffer: async () => buf,
      };
    } catch (e) {
      lastErr = e;
      await sleep(1000 * (i + 1));
    }
  }
  throw lastErr;
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function writeFile(rel: string, data: string | Buffer) {
  const abs = path.join(ARCHIVE_DIR, rel);
  await fsp.mkdir(path.dirname(abs), { recursive: true });
  await fsp.writeFile(abs, data);
}

// ---------------------------------------------------------------- ZIP mode
function findZip(): string | undefined {
  const explicit = opt("zip");
  if (explicit) return path.resolve(explicit);
  if (flag("live")) return undefined;
  const candidates = [
    path.join(ROOT, "Azetta-Sisters-offline.zip"),
    path.join(ROOT, "..", "Azetta-Sisters-offline.zip"),
    path.join(process.env.HOME ?? "", "Azetta-Sisters-offline.zip"),
  ];
  const found = candidates.find((c) => fs.existsSync(c));
  if (found) return found;
  // Try the repository's GitHub Releases (requires an authenticated gh CLI).
  try {
    const repo = process.env.AZETTA_RELEASE_REPO ?? "Kamikazeb/azetta-sisters-archive";
    execFileSync("gh", ["release", "download", "--repo", repo, "--pattern", "Azetta-Sisters-offline.zip", "--dir", ROOT, "--skip-existing"], { stdio: "ignore" });
    const p = path.join(ROOT, "Azetta-Sisters-offline.zip");
    if (fs.existsSync(p)) return p;
  } catch {
    /* no release asset available */
  }
  return undefined;
}

async function unpackZip(zip: string) {
  console.log(`Unpacking offline archive ${zip} → ${ARCHIVE_DIR}`);
  await fsp.mkdir(ARCHIVE_DIR, { recursive: true });
  execFileSync("unzip", ["-q", "-o", zip, "-d", ARCHIVE_DIR], { stdio: "inherit" });
  // Some zips wrap everything in one top-level folder: flatten it.
  if (!fs.existsSync(path.join(ARCHIVE_DIR, "capture-manifest.json"))) {
    const dirs = (await fsp.readdir(ARCHIVE_DIR, { withFileTypes: true })).filter((d) => d.isDirectory());
    for (const d of dirs) {
      if (fs.existsSync(path.join(ARCHIVE_DIR, d.name, "capture-manifest.json"))) {
        execFileSync("bash", ["-c", `cp -a "${path.join(ARCHIVE_DIR, d.name)}"/. "${ARCHIVE_DIR}"/`]);
      }
    }
  }
  console.log("Archive ready. Run `npm run import` next.");
}

// ---------------------------------------------------------------- live crawl
async function sitemapUrls(): Promise<string[]> {
  const index = await (await fetchWithRetry(`${SOURCE_ORIGIN}/sitemap.xml`)).text();
  await writeFile("_source/sitemaps/sitemap.xml", index);
  const children = [...index.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].replace(/&amp;/g, "&"));
  const urls = new Set<string>();
  const limit = pLimit(CONCURRENCY);
  await Promise.all(
    children.map((child) =>
      limit(async () => {
        const xml = await (await fetchWithRetry(child)).text();
        const name = new URL(child).pathname.replace(/^\//, "").replace(/\//g, "__");
        await writeFile(`_source/sitemaps/${name}`, xml);
        for (const m of xml.matchAll(/<url>\s*<loc>([^<]+)<\/loc>/g)) {
          const u = m[1].replace(/&amp;/g, "&");
          if (u.startsWith(SOURCE_ORIGIN)) urls.add(u);
        }
      }),
    ),
  );
  return [...urls];
}

/** Normalize an internal link to a capturable URL (or null to ignore). */
function normalizeLink(href: string, base: string): { url: string; pagination: boolean } | null {
  let u: URL;
  try {
    u = new URL(href, base);
  } catch {
    return null;
  }
  if (u.origin !== SOURCE_ORIGIN) return null;
  const { prefix, rest } = splitPrefix(u.pathname);
  // Collapse /collections/x/products/y → /products/y (same product).
  const m = rest.match(/^\/collections\/[^/]+\/products\/([^/]+)$/);
  const cleanRest = m ? `/products/${m[1]}` : rest.replace(/\/+$/, "") || "/";
  const type = classify(cleanRest);
  if (type === "other") return null;
  if (/^\/collections\/(vendors|types)$/.test(cleanRest)) return null;
  if (/^\/blogs\/[^/]+\/tagged\//.test(cleanRest)) return null;
  const pathname = (prefix ? `/${prefix}` : "") + (cleanRest === "/" ? "" : cleanRest);
  const out = new URL(pathname || "/", SOURCE_ORIGIN);
  const page = u.searchParams.get("page");
  let pagination = false;
  if (page && /^\d+$/.test(page) && page !== "1" && /^\/(collections|blogs)\//.test(cleanRest) && u.searchParams.size === 1) {
    out.searchParams.set("page", page);
    pagination = true;
  } else if (u.search && u.searchParams.size > 0 && !(u.searchParams.size === 1 && page)) {
    // Filter/sort/variant permutations are not distinct content.
  }
  return { url: out.toString(), pagination };
}

async function crawl(seeds: { url: string; from: ManifestEntry["discoveredFrom"] }[]) {
  const seen = new Map<string, ManifestEntry>();
  const queue: { url: string; from: ManifestEntry["discoveredFrom"] }[] = [];
  const enqueue = (url: string, from: ManifestEntry["discoveredFrom"]) => {
    const n = normalizeLink(url, SOURCE_ORIGIN);
    if (!n || seen.has(n.url)) return;
    const u = new URL(n.url);
    const { prefix, rest } = splitPrefix(u.pathname);
    seen.set(n.url, { url: n.url, locale: prefix, type: classify(rest, u.search), status: 0, discoveredFrom: from });
    queue.push({ url: n.url, from });
  };
  seeds.forEach((s) => enqueue(s.url, s.from));

  const limit = pLimit(CONCURRENCY);
  let done = 0;
  const inflight = new Set<Promise<void>>();
  while (queue.length || inflight.size) {
    while (queue.length) {
      const job = queue.shift()!;
      const p: Promise<void> = limit(async () => {
        const entry = seen.get(job.url)!;
        const file = htmlFileFor(new URL(job.url));
        const abs = path.join(ARCHIVE_DIR, file);
        let html: string | undefined;
        try {
          if (!REFRESH && fs.existsSync(abs)) {
            html = await fsp.readFile(abs, "utf8");
            entry.status = 200;
          } else {
            const res = await fetchWithRetry(job.url);
            entry.status = res.status;
            entry.finalUrl = res.url;
            if (res.ok) {
              html = await res.text();
              const canon = html.match(/<link rel="canonical" href="([^"]+)"/)?.[1];
              if (canon && splitPrefix(new URL(canon).pathname).prefix !== entry.locale) {
                throw new Error(`served another storefront (${canon})`);
              }
              await writeFile(file, html);
            }
          }
          if (html) {
            entry.file = file;
            entry.bytes = Buffer.byteLength(html);
            const $ = cheerio.load(html);
            $("a[href]").each((_, a) => {
              const href = $(a).attr("href")!;
              const n = normalizeLink(href, job.url);
              if (n) enqueue(n.url, n.pagination ? "pagination" : "link");
            });
            $('link[rel="alternate"][hreflang]').each((_, l) => {
              const href = $(l).attr("href");
              if (href) enqueue(href, "link");
            });
          }
        } catch (e) {
          entry.error = String(e);
        }
        done++;
        if (done % 100 === 0) console.log(`  captured ${done} / ${seen.size}`);
      });
      inflight.add(p);
      p.finally(() => inflight.delete(p));
    }
    if (inflight.size) await Promise.race(inflight);
  }
  return [...seen.values()];
}

async function getJson(url: string, rel: string) {
  const abs = path.join(ARCHIVE_DIR, rel);
  if (!REFRESH && fs.existsSync(abs)) return JSON.parse(await fsp.readFile(abs, "utf8"));
  const res = await fetchWithRetry(url);
  if (!res.ok) throw new Error(`${url} → ${res.status}`);
  const txt = await res.text();
  await writeFile(rel, txt);
  return JSON.parse(txt);
}

/** Structured data: products, collections and collection membership. */
async function captureJson() {
  const products: any[] = [];
  for (let page = 1; ; page++) {
    const d = await getJson(`${SOURCE_ORIGIN}/products.json?limit=250&page=${page}`, `_source/json/products/page-${page}.json`);
    products.push(...d.products);
    if (d.products.length < 250) break;
  }
  const collections: any[] = [];
  for (let page = 1; ; page++) {
    const d = await getJson(`${SOURCE_ORIGIN}/collections.json?limit=250&page=${page}`, `_source/json/collections/page-${page}.json`);
    collections.push(...d.collections);
    if (d.collections.length < 250) break;
  }
  const limit = pLimit(CONCURRENCY);
  await Promise.all(
    collections.map((c) =>
      limit(async () => {
        for (let page = 1; ; page++) {
          const d = await getJson(
            `${SOURCE_ORIGIN}/collections/${c.handle}/products.json?limit=250&page=${page}`,
            `_source/json/collection-products/${c.handle}/page-${page}.json`,
          );
          if (d.products.length < 250) break;
        }
      }),
    ),
  );
  // Product .js per handle: media alt text + media dimensions for the default storefront.
  await Promise.all(
    products.map((p) =>
      limit(() => getJson(`${SOURCE_ORIGIN}/products/${p.handle}.js`, `_source/json/product-js/${p.handle}.json`).catch(() => null)),
    ),
  );
  console.log(`  JSON: ${products.length} products, ${collections.length} collections`);
  return { products, collections };
}

async function captureAssets(entries: ManifestEntry[], json: { products: any[]; collections: any[] }) {
  const wanted = new Map<string, string>(); // file → source url
  const add = (src?: string | null) => {
    if (!src) return;
    const k = assetKey(src);
    if (!k) return;
    if (!wanted.has(k.file)) {
      const u = new URL(src.startsWith("//") ? `https:${src}` : src);
      const clean = `https://cdn.shopify.com/s/files${u.pathname.includes("/s/files/") ? u.pathname.split("/s/files")[1] : ""}`;
      wanted.set(k.file, u.pathname.includes("/s/files/") ? clean : `${SOURCE_ORIGIN}${u.pathname}`);
    }
  };
  for (const p of json.products) p.images.forEach((i: any) => add(i.src));
  for (const c of json.collections) add(c.image?.src);
  // Images embedded in editorial content (pages, articles, blog listing, collection banners).
  for (const e of entries) {
    if (!e.file || !["page", "article", "blog", "collection", "policy", "home"].includes(e.type)) continue;
    if (e.locale !== "") continue; // images are shared across locales
    const $ = cheerio.load(await fsp.readFile(path.join(ARCHIVE_DIR, e.file), "utf8"));
    $("main img[src], main img[data-src]").each((_, img) => add($(img).attr("src") ?? $(img).attr("data-src")));
    $('meta[property="og:image"]').each((_, m) => add($(m).attr("content")));
  }
  const limit = pLimit(CONCURRENCY);
  let ok = 0;
  const failed: string[] = [];
  await Promise.all(
    [...wanted].map(([file, url]) =>
      limit(async () => {
        const abs = path.join(ARCHIVE_DIR, file);
        if (!REFRESH && fs.existsSync(abs)) return void ok++;
        try {
          // HEIC/HEIF originals are converted to JPEG by the CDN so every asset is web-decodable.
          const heic = /\.(heic|heif)(\?|$)/i.test(url);
          const res = await fetchWithRetry(`${url}${url.includes("?") ? "&" : "?"}width=2000${heic ? "&format=jpg" : ""}`);
          if (!res.ok) throw new Error(String(res.status));
          await writeFile(file, await res.buffer());
          ok++;
        } catch (e) {
          failed.push(`${url} (${e})`);
        }
      }),
    ),
  );
  await writeFile("_assets/asset-manifest.json", JSON.stringify(Object.fromEntries(wanted), null, 1));
  console.log(`  assets: ${ok} stored, ${failed.length} failed`);
  if (failed.length) console.log(failed.slice(0, 20).join("\n"));
}

async function main() {
  const zip = findZip();
  if (zip) return unpackZip(zip);

  console.log(`No offline archive found — capturing ${SOURCE_ORIGIN} into ${ARCHIVE_DIR}`);
  await fsp.mkdir(ARCHIVE_DIR, { recursive: true });
  const fromSitemap = await sitemapUrls();
  console.log(`  sitemaps list ${fromSitemap.length} URLs`);
  const seeds: { url: string; from: ManifestEntry["discoveredFrom"] }[] = fromSitemap.map((url) => ({ url, from: "sitemap" }));
  for (const p of SOURCE_PREFIXES) {
    const base = `${SOURCE_ORIGIN}${p ? `/${p}` : ""}`;
    for (const s of ["", "/collections", "/blogs/infos", ...POLICY_HANDLES.map((h) => `/policies/${h}`)]) {
      seeds.push({ url: base + s || "/", from: "seed" });
    }
  }
  const json = await captureJson();
  const entries = await crawl(seeds);
  entries.sort((a, b) => a.url.localeCompare(b.url));
  const counts: Record<string, number> = {};
  for (const e of entries) if (e.file) counts[e.type] = (counts[e.type] ?? 0) + 1;
  if (!flag("skip-assets")) await captureAssets(entries, json);
  await writeFile(
    "capture-manifest.json",
    JSON.stringify(
      {
        source: SOURCE_ORIGIN,
        capturedAt: new Date().toISOString(),
        storefronts: SOURCE_PREFIXES.map((p) => p || "/"),
        totals: { pages: entries.filter((e) => e.file).length, byType: counts, errors: entries.filter((e) => !e.file).length },
        pages: entries,
      },
      null,
      1,
    ),
  );
  console.log(`Captured ${entries.filter((e) => e.file).length} pages across ${SOURCE_PREFIXES.length} storefronts`, counts);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
