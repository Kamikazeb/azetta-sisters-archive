// Needs cheerio, which is no longer a project dependency (its parsers had known
// vulnerabilities): run `npm install --no-save cheerio` before using this script.
/**
 * Import step: offline archive → normalized catalog + web-ready media + coverage report.
 *
 *   npm run import                 # reads ./archive (or $AZETTA_ARCHIVE_DIR)
 *   npm run import -- --no-media   # skip image processing (reuse existing derivatives)
 *
 * Inputs  (archive/):  capture-manifest.json, _source/html/**, _source/json/**, _assets/**
 * Outputs (committed): data/catalog/<locale>.json, data/catalog/index.json,
 *                      data/catalog/redirects.json, public/media/**, public/search/<locale>.json,
 *                      reports/coverage.md, reports/coverage.json
 *
 * The importer is independent of the storefront design: re-run it whenever the
 * archive is refreshed; the storefront only reads the normalized files.
 */
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import * as cheerio from "cheerio";
import type { AnyNode, Element } from "domhandler";
import pLimit from "p-limit";
import sharp from "sharp";
import {
  ARCHIVE_DIR,
  CATALOG_DIR,
  MEDIA_DIR,
  REPORTS_DIR,
  ROOT,
  SOURCE_ORIGIN,
  SOURCE_PREFIXES,
  SOURCE_STOREFRONTS,
  classify,
  htmlFileFor,
  routeLocale,
  splitPrefix,
} from "./lib/config";
import { assetKey } from "./lib/assets";
import { rebrand, REMOVED_PAGES, REMOVED_POLICIES, REMOVED_PRODUCTS } from "./lib/brand";
import { applyStory } from "./lib/story";
import type {
  Article,
  Collection,
  ContentPage,
  HomeCopy,
  LocaleCatalog,
  Media,
  Policy,
  Price,
  Product,
  ProductOption,
  Redirect,
  SearchDoc,
  Storefront,
  Variant,
} from "../src/lib/types";

const args = process.argv.slice(2);
const NO_MEDIA = args.includes("--no-media");

// ------------------------------------------------------------------ helpers
type ManifestEntry = { url: string; locale?: string; type?: string; status?: number; file?: string; error?: string };
type Gap = { locale: string; type: string; path: string; field: string; detail: string };
const gaps: Gap[] = [];
const gap = (locale: string, type: string, p: string, field: string, detail: string) =>
  gaps.push({ locale: routeLocale(locale), type, path: p, field, detail });

const readJson = async (rel: string) => JSON.parse(await fsp.readFile(path.join(ARCHIVE_DIR, rel), "utf8"));
const exists = (rel: string) => fs.existsSync(path.join(ARCHIVE_DIR, rel));
const text = (s: string | undefined | null) => (s ?? "").replace(/\s+/g, " ").trim();

function excerptOf(html: string, n = 220) {
  const t = text(cheerio.load(`<div>${html}</div>`)("div").text());
  return t.length > n ? t.slice(0, n).replace(/\s+\S*$/, "") + "…" : t;
}

function parseMoney(s: string | number | undefined | null): number | null {
  if (s === undefined || s === null || s === "") return null;
  const n = typeof s === "number" ? s : Number(String(s).replace(/[^\d.]/g, ""));
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : null;
}

function parseDims(value: string): { widthCm: number; lengthCm: number } | null {
  const m = value.replace(/,/g, ".").match(/(\d+(?:\.\d+)?)\s*[x×X]\s*(\d+(?:\.\d+)?)\s*cm/i);
  return m ? { widthCm: Number(m[1]), lengthCm: Number(m[2]) } : null;
}

/** Normalize size labels so "100 x 150 cm", "100×150cm" and "100 × 150 cm" match. */
export function normalizeSize(v: string) {
  const d = parseDims(v);
  return d ? `${d.widthCm} × ${d.lengthCm} cm` : v.trim();
}

// ------------------------------------------------------------------ media
type MediaEntry = { small: string; large: string; width: number; height: number };
const mediaIndex = new Map<string, MediaEntry | null>(); // asset key → derivatives
const collectionCountNotes: string[] = [];
const missingImages = new Map<string, { sourceUrl: string; usedBy: Set<string> }>();

async function buildMedia() {
  const assetDir = path.join(ARCHIVE_DIR, "_assets");
  const files: string[] = [];
  const walk = async (d: string) => {
    if (!fs.existsSync(d)) return;
    for (const e of await fsp.readdir(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) await walk(p);
      else if (/\.(jpe?g|png|webp|gif|avif|heic|heif)$/i.test(e.name)) files.push(p);
    }
  };
  await walk(assetDir);
  const limit = pLimit(4);
  let built = 0;
  await Promise.all(
    files.map((abs) =>
      limit(async () => {
        const rel = path.relative(assetDir, abs).split(path.sep).join("/"); // e.g. files/x.jpg
        const base = rel.replace(/\.[^.]+$/, "");
        const outLarge = `${base}-1280.webp`;
        const outSmall = `${base}-640.webp`;
        const absLarge = path.join(MEDIA_DIR, outLarge);
        const absSmall = path.join(MEDIA_DIR, outSmall);
        try {
          let meta: { width?: number; height?: number };
          if (NO_MEDIA || (fs.existsSync(absLarge) && fs.existsSync(absSmall))) {
            meta = await sharp(fs.existsSync(absLarge) ? absLarge : abs).metadata();
          } else {
            await fsp.mkdir(path.dirname(absLarge), { recursive: true });
            const img = sharp(abs, { failOn: "none" }).rotate();
            await img.clone().resize({ width: 1280, withoutEnlargement: true }).webp({ quality: 68, effort: 5 }).toFile(absLarge);
            await img.clone().resize({ width: 640, withoutEnlargement: true }).webp({ quality: 64, effort: 5 }).toFile(absSmall);
            meta = await sharp(absLarge).metadata();
            built++;
          }
          mediaIndex.set(rel, { small: `/media/${outSmall}`, large: `/media/${outLarge}`, width: meta.width ?? 0, height: meta.height ?? 0 });
        } catch (e) {
          console.warn(`  ! could not process ${rel}: ${e}`);
          mediaIndex.set(rel, null);
        }
      }),
    ),
  );
  console.log(`  media: ${mediaIndex.size} assets indexed (${built} newly encoded)`);
}

function media(src: string | null | undefined, alt: string | null, usedBy: string, dims?: { width?: number; height?: number }): Media | null {
  if (!src) return null;
  const k = assetKey(src);
  const sourceUrl = (src.startsWith("//") ? `https:${src}` : src).replace(/[?&]width=\d+/, "").replace(/\?$/, "");
  const entry = k ? mediaIndex.get(k.key) : undefined;
  if (!entry) {
    const m = missingImages.get(sourceUrl) ?? { sourceUrl, usedBy: new Set<string>() };
    m.usedBy.add(usedBy);
    missingImages.set(sourceUrl, m);
  }
  return {
    src: entry?.large ?? null,
    srcSmall: entry?.small ?? null,
    sourceUrl,
    width: entry?.width || dims?.width || null,
    height: entry?.height || dims?.height || null,
    alt: alt && alt.trim() ? alt.trim() : null,
  };
}

// ------------------------------------------------------------------ HTML sanitizing
const ALLOWED = new Set([
  "p", "h1", "h2", "h3", "h4", "h5", "h6", "ul", "ol", "li", "strong", "b", "em", "i", "a", "img", "br", "blockquote",
  "table", "thead", "tbody", "tr", "td", "th", "figure", "figcaption", "hr", "span", "div", "u", "sup", "sub",
]);
const DROP = new Set(["script", "style", "svg", "form", "button", "input", "select", "textarea", "noscript", "iframe", "template", "dialog", "label"]);

/** Turn a source href into a storefront-relative href in the current locale. */
function rewriteHref(href: string, prefix: string): string {
  if (!href) return href;
  if (/^(mailto:|tel:|#)/.test(href)) return href;
  let u: URL;
  try {
    u = new URL(href, `${SOURCE_ORIGIN}/`);
  } catch {
    return href;
  }
  if (u.origin !== SOURCE_ORIGIN) return href;
  const { prefix: linkPrefix, rest } = splitPrefix(u.pathname);
  // Links written without a locale prefix inside translated content point at the
  // French store on the source; keep readers in their own storefront instead.
  const p = linkPrefix || prefix;
  const m = rest.match(/^\/collections\/[^/]+\/products\/([^/]+)$/);
  const r = m ? `/products/${m[1]}` : rest;
  return `${p ? `/${p}` : ""}${r === "/" ? "" : r}${u.search}${u.hash}` || "/";
}

function sanitize($: cheerio.CheerioAPI, root: cheerio.Cheerio<AnyNode>, prefix: string, usedBy: string): string {
  const out: string[] = [];
  const walk = (nodes: AnyNode[]) => {
    for (const n of nodes) {
      if (n.type === "text") {
        out.push(escapeHtml((n as any).data));
        continue;
      }
      if (n.type !== "tag") continue;
      const el = n as Element;
      const tag = el.name.toLowerCase();
      if (DROP.has(tag)) continue;
      if (!ALLOWED.has(tag)) {
        walk(el.children as AnyNode[]);
        continue;
      }
      if (tag === "img") {
        const src = el.attribs["src"] || el.attribs["data-src"];
        const m = media(src, el.attribs["alt"] ?? null, usedBy, { width: Number(el.attribs.width) || undefined, height: Number(el.attribs.height) || undefined });
        if (m) {
          const s = m.src ?? m.sourceUrl;
          out.push(
            `<img src="${escapeAttr(s)}" alt="${escapeAttr(m.alt ?? "")}"${m.width ? ` width="${m.width}"` : ""}${m.height ? ` height="${m.height}"` : ""} loading="lazy">`,
          );
        }
        continue;
      }
      if (tag === "span" || tag === "div") {
        // Strip presentational wrappers; keep their content.
        if (tag === "div") out.push("");
        walk(el.children as AnyNode[]);
        continue;
      }
      const attrs: string[] = [];
      if (tag === "a" && el.attribs.href) {
        const href = rewriteHref(el.attribs.href, prefix);
        attrs.push(`href="${escapeAttr(href)}"`);
        if (/^https?:/.test(href)) attrs.push('rel="noopener" target="_blank"');
      }
      if ((tag === "td" || tag === "th") && el.attribs.colspan) attrs.push(`colspan="${escapeAttr(el.attribs.colspan)}"`);
      const t = tag === "b" ? "strong" : tag === "i" ? "em" : tag;
      out.push(`<${t}${attrs.length ? " " + attrs.join(" ") : ""}>`);
      if (tag !== "br" && tag !== "hr") {
        walk(el.children as AnyNode[]);
        out.push(`</${t}>`);
      }
    }
  };
  root.each((_, r) => walk(((r as Element).children ?? []) as AnyNode[]));
  return out
    .join("")
    .replace(/<p>\s*(<br>)?\s*<\/p>/g, "")
    .replace(/(<br>\s*){3,}/g, "<br><br>")
    .replace(/\s{2,}/g, " ")
    .trim();
}
const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const escapeAttr = (s: string) => escapeHtml(s).replace(/"/g, "&quot;");

function jsonLd($: cheerio.CheerioAPI): any[] {
  const out: any[] = [];
  $('script[type="application/ld+json"]').each((_, s) => {
    try {
      const d = JSON.parse($(s).text());
      (Array.isArray(d) ? d : [d]).forEach((x) => out.push(x));
    } catch {
      /* ignore malformed */
    }
  });
  return out;
}

function seo($: cheerio.CheerioAPI) {
  return {
    seoTitle: text($("head title").first().text()) || null,
    seoDescription: $('meta[name="description"]').attr("content")?.trim() || null,
  };
}

function alternates($: cheerio.CheerioAPI): Record<string, string> {
  const t: Record<string, string> = {};
  $('link[rel="alternate"][hreflang]').each((_, l) => {
    const hl = $(l).attr("hreflang")!;
    const href = $(l).attr("href");
    if (!href || hl === "x-default") return;
    const { prefix, rest } = splitPrefix(new URL(href).pathname);
    t[routeLocale(prefix)] = rest;
  });
  return t;
}

const availabilityOf = (s?: string) => (s ? /InStock|PreOrder|LimitedAvailability/i.test(s) : null);

// ------------------------------------------------------------------ facet vocab
const MATERIAL_TAGS: Record<string, string> = { laine: "wool", wool: "wool", coton: "cotton", cotton: "cotton", poterie: "ceramic", zellige: "zellige", zouaq: "painted-wood", zouak: "painted-wood", bois: "wood" };
const STYLE_TAGS: Record<string, string> = { azilal: "azilal", beniouarain: "beni-ouarain", "beni ouarain": "beni-ouarain", boujaad: "boujaad", kilim: "kilim", tamegroute: "tamegroute", "géométriques": "geometric" };
const COLOR_TAGS: Record<string, string> = { white: "white", whitecarpet: "white", pink: "pink", blue: "blue", bluehome: "blue", orange: "orange", kaki: "khaki", vert: "green", "vert olive": "green", multicolore: "multicolour", "brun acajou": "brown" };
const pick = (tags: string[], vocab: Record<string, string>) => [...new Set(tags.map((t) => vocab[t.toLowerCase()]).filter(Boolean))];

function kindOf(type: string | null): Product["kind"] {
  const t = (type ?? "").toLowerCase();
  if (t === "tapis") return "rug";
  if (t === "zellige") return "zellige";
  if (t === "decoration") return "decor";
  return "other";
}
function optionKey(name: string) {
  const n = name.toLowerCase();
  if (/^tai+lle$|size|größe|taglia|tamaño|maat|rozmiar|storlek|størrelse|dimension/.test(n)) return "size";
  if (/frange|fringe|fransen|flecos|frange|franje|frędzl|fransar|frynser|nappe/.test(n)) return "fringes";
  if (n === "title") return "title";
  return n.replace(/\W+/g, "-");
}

// ------------------------------------------------------------------ main
async function main() {
  if (!exists("capture-manifest.json")) {
    console.error(`No archive at ${ARCHIVE_DIR}. Run \`npm run capture\` first (or unpack Azetta-Sisters-offline.zip there).`);
    process.exit(1);
  }
  const manifest = await readJson("capture-manifest.json");
  const entries: ManifestEntry[] = (manifest.pages ?? manifest.entries ?? manifest).map((e: any) => {
    const u = new URL(e.url);
    const { prefix, rest } = splitPrefix(u.pathname);
    return { ...e, locale: e.locale ?? prefix, type: e.type ?? classify(rest, u.search), file: e.file ?? htmlFileFor(u) };
  });
  const capturedAt: string = manifest.capturedAt ?? new Date().toISOString();
  console.log(`Archive: ${entries.length} manifest entries, captured ${capturedAt}`);

  await buildMedia();

  // ---------------- base structured data (default storefront JSON)
  const baseProducts: any[] = [];
  for (let i = 1; exists(`_source/json/products/page-${i}.json`); i++) baseProducts.push(...(await readJson(`_source/json/products/page-${i}.json`)).products);
  const baseCollections: any[] = [];
  for (let i = 1; exists(`_source/json/collections/page-${i}.json`); i++) baseCollections.push(...(await readJson(`_source/json/collections/page-${i}.json`)).collections);
  const membership = new Map<string, string[]>(); // collection → ordered product handles
  for (const c of baseCollections) {
    const handles: string[] = [];
    for (let i = 1; exists(`_source/json/collection-products/${c.handle}/page-${i}.json`); i++) {
      handles.push(...(await readJson(`_source/json/collection-products/${c.handle}/page-${i}.json`)).products.map((p: any) => p.handle));
    }
    membership.set(c.handle, handles);
  }
  for (const c of baseCollections) {
    const listed = membership.get(c.handle)?.length ?? 0;
    if (typeof c.products_count === "number" && c.products_count !== listed) {
      collectionCountNotes.push(`${c.handle}: collections.json declares ${c.products_count} products, the public listing contains ${listed} (the difference is products not published to the online store)`);
    }
  }
  const productCollections = new Map<string, string[]>();
  for (const [c, hs] of membership) for (const h of hs) productCollections.set(h, [...(productCollections.get(h) ?? []), c]);
  const baseByHandle = new Map(baseProducts.map((p) => [p.handle, p]));
  const baseById = new Map(baseProducts.map((p) => [p.id, p]));
  const productJs = new Map<string, any>();
  for (const p of baseProducts) if (exists(`_source/json/product-js/${p.handle}.json`)) productJs.set(p.handle, await readJson(`_source/json/product-js/${p.handle}.json`));

  const loadHtml = async (e: ManifestEntry) => {
    if (!e.file || !exists(e.file)) return null;
    return cheerio.load(await fsp.readFile(path.join(ARCHIVE_DIR, e.file), "utf8"));
  };

  // ---------------- per-locale parse
  const storefronts: Storefront[] = [];
  const catalogs: LocaleCatalog[] = [];
  const imported: Record<string, Record<string, number>> = {};
  const routeOf = new Map<string, string>(); // source url → storefront path (for coverage)
  const unimported: { url: string; type: string; reason: string }[] = [];

  for (const prefix of SOURCE_PREFIXES) {
    const loc = routeLocale(prefix);
    const sf0 = SOURCE_STOREFRONTS[prefix];
    const mine = entries.filter((e) => e.locale === prefix);
    const byType = (t: string) => mine.filter((e) => e.type === t);
    const count = (t: string) => ((imported[loc] ??= {})[t] = (imported[loc][t] ?? 0) + 1);

    // storefront metadata from the captured homepage
    const homeEntry = mine.find((e) => e.type === "home");
    const $home = homeEntry ? await loadHtml(homeEntry) : null;
    let currency = sf0.currency;
    let country = sf0.country;
    if ($home) {
      const h = $home.html();
      currency = h.match(/Shopify\.currency = \{"active":"(\w+)"/)?.[1] ?? currency;
      country = h.match(/Shopify\.country = "(\w+)"/)?.[1] ?? country;
    }
    const sf: Storefront = {
      id: loc,
      sourcePrefix: prefix,
      lang: sf0.lang,
      country,
      currency,
      label: sf0.label,
      hreflang: prefix === "" ? "fr" : prefix.includes("-") ? `${prefix.split("-")[0]}-${prefix.split("-")[1].toUpperCase()}` : prefix,
    };
    storefronts.push(sf);

    // ---- home copy
    const home: HomeCopy = { seoTitle: null, seoDescription: null, sections: [] };
    if ($home && homeEntry) {
      Object.assign(home, seo($home));
      $home("main section.shopify-section").each((_, s) => {
        const cls = $home(s).attr("class") ?? "";
        if (/footer-group|header-group/.test(cls)) return;
        const type = cls.match(/shopify-section--([\w-]+)/)?.[1] ?? "section";
        const texts: string[] = [];
        $home(s)
          .find("h1,h2,h3,h4,p,blockquote")
          .each((_, t) => {
            if ($home(t).parents("h1,h2,h3,h4,p,blockquote").length) return;
            const v = text($home(t).text()).replace(/^★+\s*/, "");
            if (v && !texts.includes(v)) texts.push(v);
          });
        const img = $home(s).find("img").first().attr("src");
        const products: string[] = [];
        $home(s)
          .find('a[href*="/products/"]')
          .each((_, a) => {
            const h = ($home(a).attr("href") ?? "").split("/products/")[1]?.split(/[?#/]/)[0];
            if (h && !products.includes(h)) products.push(h);
          });
        const collections: string[] = [];
        $home(s)
          .find('a[href*="/collections/"]')
          .each((_, a) => {
            const h = ($home(a).attr("href") ?? "").split("/collections/")[1]?.split(/[?#/]/)[0];
            if (h && !collections.includes(h)) collections.push(h);
          });
        if (texts.length || products.length)
          home.sections.push({ type, texts, image: media(img, $home(s).find("img").first().attr("alt") ?? null, `home:${loc}`), products, collections });
      });
      count("home");
      routeOf.set(homeEntry.url, `/${loc}`);
    }

    // ---- products
    const products: Product[] = [];
    for (const e of byType("product")) {
      const $ = await loadHtml(e);
      const handle = new URL(e.url).pathname.split("/").pop()!;
      if (REMOVED_PRODUCTS.has(handle)) continue;
      if (!$) {
        unimported.push({ url: e.url, type: "product", reason: e.error ?? `HTTP ${e.status ?? "?"} at capture` });
        continue;
      }
      const lds = jsonLd($);
      const ld = lds.find((d) => d["@type"] === "ProductGroup" || d["@type"] === "Product");
      const pid = Number($('[data-product-id]').first().attr("data-product-id")) || Number(($.html().match(/"productId":\s*(\d+)/) ?? [])[1]) || null;
      const base = baseByHandle.get(handle) ?? (pid ? baseById.get(pid) : undefined);
      if (!base) {
        unimported.push({ url: e.url, type: "product", reason: "not present in products.json (unpublished or removed)" });
        continue;
      }
      const sourcePath = new URL(e.url).pathname;
      const title = text($("h1.product-title").first().text()) || ld?.name || base.title;
      const descEl = $('[data-block-type="description"] .prose').first();
      const descriptionHtml = descEl.length ? sanitize($, descEl, prefix, sourcePath) : sanitize($, cheerio.load(`<div>${base.body_html ?? ""}</div>`)("div"), prefix, sourcePath);
      if (!descriptionHtml) gap(prefix, "product", sourcePath, "description", "empty in source");

      // Localized option names / values (main form only).
      const picker = $("variant-picker").first();
      const legends = picker.find("fieldset legend").map((_, l) => text($(l).text()).replace(/:$/, "")).get();
      const localizedValues: string[][] = picker
        .find("fieldset")
        .map((_, f) => [$(f).find(".variant-picker__option-values label span, .variant-picker__option-values option").map((__, sp) => text($(sp).text())).get()])
        .get() as any;
      const options: ProductOption[] = base.options
        .filter((o: any) => !(o.name === "Title" && o.values.length === 1 && o.values[0] === "Default Title"))
        .map((o: any, i: number) => ({
          name: legends[i] || o.name,
          key: optionKey(o.name),
          values: o.values.map((v: string, j: number) => {
            const lv = localizedValues[i]?.[j] || v;
            return optionKey(o.name) === "size" ? normalizeSize(lv) : lv;
          }),
        }));
      // Localized variant titles from the variant <select>.
      const selectTitles = new Map<number, string>();
      $('select[name="id"]')
        .first()
        .find("option")
        .each((_, o) => {
          const id = Number($(o).attr("value"));
          const t = text($(o).text()).replace(/\s+-\s+[^-]*$/, "");
          if (id) selectTitles.set(id, t);
        });
      // Localized prices / availability from structured data.
      const offers = new Map<number, any>();
      const ldVariants = ld?.["@type"] === "ProductGroup" ? ld.hasVariant ?? [] : ld ? [ld] : [];
      for (const v of ldVariants) {
        const offerList = Array.isArray(v.offers) ? v.offers : v.offers ? [v.offers] : [];
        for (const of of offerList) {
          const id = Number(String(of["@id"] ?? of.url ?? v["@id"] ?? "").match(/variant=(\d+)/)?.[1]);
          if (id) offers.set(id, { ...of, sku: v.sku ?? of.sku });
        }
        if (offerList.length === 1 && base.variants.length === 1 && !offers.size) offers.set(base.variants[0].id, offerList[0]);
      }
      const variants: Variant[] = base.variants.map((bv: any) => {
        const of = offers.get(bv.id);
        const optVals = [bv.option1, bv.option2, bv.option3].filter((x) => x !== null && x !== undefined);
        const locVals = optVals.map((v: string, i: number) => {
          const o = base.options[i];
          const j = o ? o.values.indexOf(v) : -1;
          return options[i] && j >= 0 ? options[i].values[j] : v;
        });
        const amount = parseMoney(of?.price);
        if (!of) gap(prefix, "product", sourcePath, "price", `variant ${bv.id} has no offer in localized structured data`);
        const sizeIdx = base.options.findIndex((o: any) => optionKey(o.name) === "size");
        const imgIdx = bv.featured_image ? base.images.findIndex((im: any) => im.id === bv.featured_image.id) : -1;
        return {
          id: bv.id,
          title: selectTitles.get(bv.id) || (bv.title === "Default Title" ? title : locVals.join(" / ")),
          options: bv.title === "Default Title" ? [] : locVals,
          sku: bv.sku || of?.sku || null,
          price: amount !== null ? { amount, currency: of?.priceCurrency ?? currency } : null,
          compareAtPrice: null,
          available: of ? availabilityOf(of.availability) : bv.available ?? null,
          dimensions: sizeIdx >= 0 ? parseDims(optVals[sizeIdx] ?? "") : null,
          imageIndex: imgIdx >= 0 ? imgIdx : null,
        } satisfies Variant;
      });
      // compare-at prices are only exposed in the default currency JSON
      if (currency === "EUR") variants.forEach((v, i) => {
        const ca = parseMoney(base.variants[i].compare_at_price);
        if (ca && v.price && ca > v.price.amount) v.compareAtPrice = { amount: ca, currency };
      });

      // Images with alt text: localized gallery alt → default-store media alt → none.
      const galleryAlts = new Map<string, string>();
      $("product-gallery img, .product-gallery img").each((_, im) => {
        const k = assetKey($(im).attr("src") ?? "");
        const alt = $(im).attr("alt");
        if (k && alt && !galleryAlts.has(k.key)) galleryAlts.set(k.key, alt);
      });
      const js = productJs.get(base.handle);
      const images: Media[] = base.images.map((im: any) => {
        const k = assetKey(im.src);
        const jsAlt = js?.media?.find((m: any) => m.id === im.id || assetKey(m.src ?? "")?.key === k?.key)?.alt;
        const alt = (k && galleryAlts.get(k.key)) || jsAlt || im.alt || null;
        const m = media(im.src, alt, sourcePath, { width: im.width, height: im.height })!;
        if (!m.alt) gap(prefix, "product", sourcePath, "image alt", `no alt text for ${k?.name ?? im.src}`);
        return m;
      });
      if (!images.length) gap(prefix, "product", sourcePath, "images", "product has no photography in source");

      const prices = variants.map((v) => v.price).filter(Boolean) as Price[];
      const min = prices.length ? prices.reduce((a, b) => (b.amount < a.amount ? b : a)) : null;
      const max = prices.length ? prices.reduce((a, b) => (b.amount > a.amount ? b : a)) : null;
      if (variants.every((v) => !v.sku)) gap(prefix, "product", sourcePath, "sku", "no SKU in source");
      const plain = text(cheerio.load(`<div>${descriptionHtml}</div>`)("div").text());
      const titleDims = [...title.matchAll(/\d+(?:[.,]\d+)?(?:\s*[x×]\s*\d+(?:[.,]\d+)?)*\s*(?:cm|mm)\b/gi)].map((m) => m[0]);
      const dimensionNotes = [
        ...titleDims,
        ...[...plain.matchAll(/[^.;:!?]*\d+(?:[.,]\d+)?\s*(?:cm|mm|m)\b[^.;!?]*/gi)].map((m) => text(m[0])),
      ]
        .map((s) => s.replace(/^[–—-]\s*/, ""))
        .filter((s, i, a) => s.length < 160 && a.indexOf(s) === i)
        .slice(0, 4);
      const tags: string[] = base.tags;
      const kind = kindOf(base.product_type);
      const materials = pick(tags, MATERIAL_TAGS);
      if (kind === "zellige" && !materials.includes("zellige")) materials.push("zellige");
      if (/zouaq/.test(base.handle) && !materials.includes("painted-wood")) materials.push("painted-wood");
      if (/poterie|jarre/.test(base.handle) && !materials.includes("ceramic")) materials.push("ceramic");
      if (!materials.length) gap(prefix, "product", sourcePath, "materials", "no material in source tags");
      const s = seo($);
      products.push({
        id: base.id,
        handle: base.handle,
        sourcePath,
        title,
        descriptionHtml,
        excerpt: excerptOf(descriptionHtml),
        ...s,
        vendor: base.vendor ?? null,
        productType: base.product_type || null,
        kind,
        category: (typeof ld?.category === "string" ? ld.category : null) ?? null,
        tags,
        materials,
        styles: pick(tags, STYLE_TAGS),
        colors: pick(tags, COLOR_TAGS),
        dimensionNotes: kind === "rug" ? [] : dimensionNotes,
        options,
        variants,
        images,
        priceMin: min,
        priceMax: max,
        available: variants.some((v) => v.available === true) ? true : variants.every((v) => v.available === false) ? false : null,
        collections: productCollections.get(base.handle) ?? [],
        publishedAt: base.published_at ?? null,
        createdAt: base.created_at ?? null,
        translations: alternates($),
      });
      routeOf.set(e.url, `/${loc}/products/${base.handle}`);
      count("product");
    }
    // Products in the JSON feed but never captured as HTML for this storefront.
    const seenHandles = new Set(products.map((p) => p.handle));
    for (const b of baseProducts) if (!seenHandles.has(b.handle)) unimported.push({ url: `${SOURCE_ORIGIN}${prefix ? `/${prefix}` : ""}/products/${b.handle}`, type: "product", reason: "in products.json but no captured HTML for this storefront" });

    // ---- collections
    const collections: Collection[] = [];
    for (const e of byType("collection")) {
      const $ = await loadHtml(e);
      const handle = new URL(e.url).pathname.split("/").pop()!;
      if (!$) {
        unimported.push({ url: e.url, type: "collection", reason: e.error ?? `HTTP ${e.status}` });
        continue;
      }
      const base = baseCollections.find((c) => c.handle === handle);
      const sourcePath = new URL(e.url).pathname;
      const banner = $("collection-banner, .collection-banner").first();
      const title = text(banner.find("h1").first().text()) || text($("main h1").first().text()) || base?.title || handle;
      const descEl = banner.find(".collection-description").first();
      const descriptionHtml = descEl.length ? sanitize($, descEl, prefix, sourcePath) : base?.body_html ? sanitize($, cheerio.load(`<div>${base.body_html}</div>`)("div"), prefix, sourcePath) : "";
      const imgEl = banner.find("img").first();
      const image = media(imgEl.attr("src") ?? base?.image?.src, imgEl.attr("alt") ?? base?.image?.alt ?? null, sourcePath);
      let productHandles = membership.get(handle);
      if (!productHandles) {
        // Collection without JSON (e.g. "all"): use the product grid of every captured page.
        productHandles = [];
        const pages = mine.filter((x) => (x.type === "collection" || x.type === "collection-page") && new URL(x.url).pathname === sourcePath);
        for (const pe of pages.sort((a, b) => a.url.localeCompare(b.url, undefined, { numeric: true }))) {
          const $p = await loadHtml(pe);
          $p?.("main a[href*='/products/']").each((_, a) => {
            const h = ($p(a).attr("href") ?? "").split("/products/")[1]?.split(/[?#]/)[0];
            if (h && !productHandles!.includes(h)) productHandles!.push(h);
          });
        }
      }
      if (!descriptionHtml) gap(prefix, "collection", sourcePath, "description", "empty in source");
      const known = productHandles.filter((h) => seenHandles.has(h));
      const lineHandles = new Set(["tous-nos-tapis", "nos-zelliges", "nos-objets-decoration-et-mobilier", "all", "les-sisters-en-shineshine"]);
      collections.push({
        id: base?.id ?? null,
        handle,
        sourcePath,
        title,
        descriptionHtml,
        ...seo($),
        image,
        productHandles: known,
        kind: handle === "all" ? "all" : lineHandles.has(handle) ? "category" : "line",
        translations: alternates($),
      });
      routeOf.set(e.url, `/${loc}/collections/${handle}`);
      count("collection");
    }
    for (const e of byType("collection-page")) {
      const handle = new URL(e.url).pathname.split("/").pop()!;
      if (collections.some((c) => c.handle === handle) && e.file && exists(e.file)) {
        routeOf.set(e.url, `/${loc}/collections/${handle}?page=${new URL(e.url).searchParams.get("page")}`);
        count("collection-page");
      } else unimported.push({ url: e.url, type: "collection-page", reason: "parent collection not imported" });
    }
    // Synthetic "all products" collection (Shopify's implicit /collections/all).
    if (!collections.some((c) => c.handle === "all")) {
      collections.push({
        id: null,
        handle: "all",
        sourcePath: `${prefix ? `/${prefix}` : ""}/collections/all`,
        title: "",
        descriptionHtml: "",
        seoTitle: null,
        seoDescription: null,
        image: null,
        productHandles: [...products].sort((a, b) => (b.publishedAt ?? "").localeCompare(a.publishedAt ?? "")).map((p) => p.handle),
        kind: "all",
        translations: {},
      });
    }
    // Index the collection titles on products for convenience.
    for (const e of byType("collections-index")) {
      routeOf.set(e.url, `/${loc}/collections`);
      count("collections-index");
    }

    // ---- pages
    const pages: ContentPage[] = [];
    for (const e of byType("page")) {
      const $ = await loadHtml(e);
      const handle = new URL(e.url).pathname.split("/").pop()!;
      if (!$) {
        unimported.push({ url: e.url, type: "page", reason: e.error ?? `HTTP ${e.status}` });
        continue;
      }
      const sourcePath = new URL(e.url).pathname;
      const sections = $("main section.shopify-section").filter((_, s) => !/footer-group|header-group/.test($(s).attr("class") ?? ""));
      const seoBase = seo($).seoTitle?.split(/\s[|–—-]\s/)[0] ?? null;
      const title =
        text(sections.find("h1").first().text()) ||
        text(sections.find(".section-header h2, .section-header .h2").first().text()) ||
        seoBase ||
        handle;
      // Main page content; other template sections (image-with-text, rich text…) are appended in order.
      const parts: string[] = [];
      sections.each((_, s) => {
        const proses = $(s).find(".prose");
        const target = proses.length ? proses : $(s).find(".section-stack, .container").first();
        target.each((__, p) => {
          if ($(p).parents(".prose").length) return;
          const clone = $(p).clone();
          clone.find("h1").first().remove();
          clone.find(".section-header h2, h2.h2").filter((___, h) => text($(h).text()) === title).remove();
          const html = sanitize($, clone, prefix, sourcePath);
          if (html) parts.push(html);
        });
      });
      const form = sections.find("form").filter((_, f) => /contact|customer/.test($(f).attr("action") ?? "") || $(f).find("textarea").length > 0).first();
      const formFields: ContentPage["formFields"] = [];
      form.find("input, textarea, select").each((_, i) => {
        const el = $(i);
        const type = el.is("textarea") ? "textarea" : el.is("select") ? "select" : el.attr("type") ?? "text";
        if (["hidden", "submit"].includes(type)) return;
        const id = el.attr("id");
        const label = text((id && form.find(`label[for="${id}"]`).text()) || el.attr("placeholder") || el.attr("aria-label") || el.attr("name") || "");
        formFields.push({ name: el.attr("name") ?? "", label, type, required: el.is("[required]") });
      });
      const bodyHtml = parts.join("\n");
      if (!bodyHtml && !formFields.length) gap(prefix, "page", sourcePath, "body", "no textual content found in page template");
      const firstImg = sections.find("img").first();
      pages.push({
        handle,
        sourcePath,
        title,
        bodyHtml,
        excerpt: excerptOf(bodyHtml),
        ...seo($),
        image: firstImg.length ? media(firstImg.attr("src"), firstImg.attr("alt") ?? null, sourcePath) : null,
        hasForm: form.length > 0,
        formFields,
        translations: alternates($),
      });
      routeOf.set(e.url, `/${loc}/pages/${handle}`);
      count("page");
    }

    // ---- blog + articles
    let blogTitle: string | null = null;
    for (const e of byType("blog")) {
      const $ = await loadHtml(e);
      if (!$) {
        unimported.push({ url: e.url, type: "blog", reason: e.error ?? `HTTP ${e.status}` });
        continue;
      }
      blogTitle = text($("main h1").first().text()) || null;
      routeOf.set(e.url, `/${loc}${new URL(e.url).pathname.replace(/^\/[^/]+(?=\/blogs)/, "")}`);
      count("blog");
    }
    const articles: Article[] = [];
    for (const e of byType("article")) {
      const $ = await loadHtml(e);
      const [, , blogHandle, handle] = splitPrefix(new URL(e.url).pathname).rest.split("/");
      if (!$) {
        unimported.push({ url: e.url, type: "article", reason: e.error ?? `HTTP ${e.status}` });
        continue;
      }
      const sourcePath = new URL(e.url).pathname;
      const ld = jsonLd($).find((d) => /Article|BlogPosting/.test(d["@type"]));
      const wrap = $(".article__wrapper").first();
      const title = text(wrap.find("h1").first().text()) || ld?.headline || handle;
      const body = wrap.find(".prose").first();
      const bodyHtml = body.length ? sanitize($, body, prefix, sourcePath) : "";
      if (!bodyHtml) gap(prefix, "article", sourcePath, "body", "article body not found");
      const img = $(".article__image img").first();
      const tags = wrap.find('a[href*="/tagged/"]').map((_, a) => text($(a).text())).get();
      articles.push({
        handle,
        blogHandle,
        sourcePath,
        title,
        bodyHtml,
        excerpt: excerptOf(bodyHtml),
        ...seo($),
        image: img.length ? media(img.attr("src"), img.attr("alt") ?? title, sourcePath) : null,
        hasForm: false,
        formFields: [],
        translations: alternates($),
        publishedAt: ld?.datePublished ?? null,
        dateLabel: text(wrap.find("time").first().text()) || null,
        author: typeof ld?.author === "string" ? ld.author : ld?.author?.name ?? null,
        tags: [...new Set(tags)],
      });
      routeOf.set(e.url, `/${loc}/blogs/${blogHandle}/${handle}`);
      count("article");
    }

    // ---- policies
    const policies: Policy[] = [];
    for (const e of byType("policy")) {
      const $ = await loadHtml(e);
      const handle = new URL(e.url).pathname.split("/").pop()!;
      if (!$) {
        unimported.push({ url: e.url, type: "policy", reason: e.status === 404 ? "policy not published on source (404)" : e.error ?? `HTTP ${e.status}` });
        continue;
      }
      const sourcePath = new URL(e.url).pathname;
      const title = text($(".shopify-policy__title").first().text()) || text($("h1").first().text());
      const body = $(".shopify-policy__body").first();
      const bodyHtml = body.length ? sanitize($, body, prefix, sourcePath) : "";
      if (!bodyHtml) {
        unimported.push({ url: e.url, type: "policy", reason: "policy page has no body (not configured on source)" });
        continue;
      }
      policies.push({ handle, sourcePath, title, bodyHtml, translations: alternates($) });
      routeOf.set(e.url, `/${loc}/policies/${handle}`);
      count("policy");
    }

    // collection display titles for "all"
    const all = collections.find((c) => c.handle === "all")!;
    if (!all.title) all.title = "";

    // Brand normalization (former name, contact email, domain) — see scripts/lib/brand.ts.
    home.sections = home.sections.filter((x) => !x.texts.some((t) => /@azetta_sisters/i.test(t)));
    // Brand story (village weavers' cooperative) — see scripts/lib/story.ts.
    // Pages taken off the site (see REMOVED_PAGES in scripts/lib/brand.ts).
    const shownPages = pages.filter((x) => !REMOVED_PAGES.has(x.handle));
    const shownPolicies = policies.filter((x) => !REMOVED_POLICIES.has(x.handle));
    catalogs.push(
      applyStory(rebrand({ storefront: sf, capturedAt, home, blogTitle, products, collections, pages: shownPages, articles, policies: shownPolicies })),
    );
    console.log(
      `  [${loc.padEnd(5)}] ${products.length} products · ${collections.length} collections · ${pages.length} pages · ${articles.length} articles · ${policies.length} policies · ${sf.currency}`,
    );
  }

  // Entries whose type has no storefront equivalent.
  for (const e of entries) {
    if (e.type === "other") unimported.push({ url: e.url, type: "other", reason: "no storefront equivalent for this source URL" });
    if (!e.file && !unimported.some((u) => u.url === e.url)) unimported.push({ url: e.url, type: e.type ?? "?", reason: e.error ?? `HTTP ${e.status}` });
  }

  // ---------------- write catalog
  await fsp.mkdir(CATALOG_DIR, { recursive: true });
  await fsp.mkdir(path.join(ROOT, "public", "search"), { recursive: true });
  for (const c of catalogs) {
    await fsp.writeFile(path.join(CATALOG_DIR, `${c.storefront.id}.json`), JSON.stringify(c));
    const colTitle = new Map(c.collections.map((x) => [x.handle, x.title]));
    const docs: SearchDoc[] = [
      ...c.products.map((p) => ({
        h: p.handle,
        t: p.title,
        k: p.kind,
        c: p.collections.map((h) => colTitle.get(h) ?? "").join(" "),
        x: [p.category, ...p.materials, ...p.styles, ...p.colors, p.excerpt].filter(Boolean).join(" "),
        p: p.priceMin?.amount ?? null,
        img: p.images[0]?.srcSmall ?? p.images[0]?.sourceUrl ?? null,
        type: "product" as const,
      })),
      ...c.collections.filter((x) => x.kind !== "all").map((x) => ({ h: x.handle, t: x.title, k: "collection", c: "", x: excerptOf(x.descriptionHtml, 140), p: null, img: x.image?.srcSmall ?? null, type: "collection" as const })),
      ...c.articles.map((a) => ({ h: `${a.blogHandle}/${a.handle}`, t: a.title, k: "article", c: "", x: a.excerpt, p: null, img: a.image?.srcSmall ?? null, type: "article" as const })),
      ...c.pages.map((a) => ({ h: a.handle, t: a.title, k: "page", c: "", x: a.excerpt, p: null, img: null, type: "page" as const })),
    ];
    await fsp.writeFile(path.join(ROOT, "public", "search", `${c.storefront.id}.json`), JSON.stringify(docs));
  }

  // ---------------- redirects for paths that changed
  const redirects: Redirect[] = [];
  for (const sf of storefronts) {
    const p = sf.sourcePrefix ? `/${sf.sourcePrefix}` : "";
    redirects.push({ from: `${p}/collections/:collection/products/:product`, to: `${p}/products/:product`, permanent: true, reason: "collection-scoped product URLs collapse to the canonical product URL" });
    redirects.push({ from: `${p}/collections/vendors`, to: `${p}/collections/all`, permanent: true, reason: "vendor filter pages are not reproduced" });
    redirects.push({ from: `${p}/collections/types`, to: `${p}/collections/all`, permanent: true, reason: "type filter pages are not reproduced" });
    redirects.push({ from: `${p}/blogs/:blog/tagged/:tag`, to: `${p}/blogs/:blog`, permanent: true, reason: "tag archives are merged into the journal" });
    // Shopify account sub-pages: sign-in, register, orders and addresses all live on /account now.
    for (const section of ["login", "register", "addresses", "orders", "activate", "recover"]) {
      redirects.push({ from: `${p}/account/${section}/:path*`, to: `${p}/account`, permanent: true, reason: "Shopify account pages are merged into /account" });
    }
    for (const h of REMOVED_PAGES) redirects.push({ from: `${p}/pages/${h}`, to: p || "/", permanent: true, reason: "page taken off the site" });
    for (const h of REMOVED_POLICIES) redirects.push({ from: `${p}/policies/${h}`, to: p || "/", permanent: true, reason: "page taken off the site" });
    redirects.push({ from: `${p}/account/reset/:id/:token`, to: `${p}/account`, permanent: true, reason: "Shopify password-reset links do not carry over: request a new one from /account" });
  }
  redirects.push({ from: "/fr", to: "/", permanent: true, reason: "the default French storefront lives at / (as on the source)" });
  redirects.push({ from: "/fr/:path*", to: "/:path*", permanent: true, reason: "the default French storefront lives at / (as on the source)" });
  await fsp.writeFile(path.join(CATALOG_DIR, "redirects.json"), JSON.stringify(redirects, null, 1));

  await fsp.writeFile(
    path.join(CATALOG_DIR, "index.json"),
    JSON.stringify(
      {
        source: SOURCE_ORIGIN,
        capturedAt,
        importedAt: new Date().toISOString(),
        defaultLocale: "fr",
        storefronts,
      },
      null,
      1,
    ),
  );

  await writeCoverage({ entries, imported, unimported, routeOf, catalogs, capturedAt });
}

// ------------------------------------------------------------------ coverage
async function writeCoverage(o: {
  entries: ManifestEntry[];
  imported: Record<string, Record<string, number>>;
  unimported: { url: string; type: string; reason: string }[];
  routeOf: Map<string, string>;
  catalogs: LocaleCatalog[];
  capturedAt: string;
}) {
  await fsp.mkdir(REPORTS_DIR, { recursive: true });
  const types = ["home", "product", "collection", "collection-page", "collections-index", "page", "blog", "article", "policy"];
  const source: Record<string, Record<string, number>> = {};
  for (const e of o.entries) {
    if (!e.file || !exists(e.file)) continue;
    const l = routeLocale(e.locale ?? "");
    (source[l] ??= {})[e.type!] = (source[l][e.type!] ?? 0) + 1;
  }
  const locales = o.catalogs.map((c) => c.storefront.id);
  const totalCaptured = o.entries.filter((e) => e.file && exists(e.file)).length;
  const totalRouted = o.routeOf.size;
  const unrouted = o.entries.filter((e) => e.file && exists(e.file) && !o.routeOf.has(e.url));
  const missing = [...missingImages.values()].map((m) => ({ sourceUrl: m.sourceUrl, usedBy: [...m.usedBy].slice(0, 5), usedByCount: m.usedBy.size }));

  const gapSummary: Record<string, Record<string, number>> = {};
  for (const g of gaps) (gapSummary[g.field] ??= {})[g.locale] = (gapSummary[g.field][g.locale] ?? 0) + 1;

  const json = {
    capturedAt: o.capturedAt,
    generatedAt: new Date().toISOString(),
    totals: { manifestEntries: o.entries.length, captured: totalCaptured, routed: totalRouted, unrouted: unrouted.length, notImported: o.unimported.length },
    byLocale: Object.fromEntries(locales.map((l) => [l, Object.fromEntries(types.map((t) => [t, { source: source[l]?.[t] ?? 0, imported: o.imported[l]?.[t] ?? 0 }]))])),
    notImported: o.unimported,
    unroutedCaptures: unrouted.map((e) => ({ url: e.url, type: e.type })),
    missingImages: missing,
    collectionCountNotes,
    fieldGaps: gapSummary,
    fieldGapDetails: gaps,
    routes: Object.fromEntries(o.routeOf),
  };
  await fsp.writeFile(path.join(REPORTS_DIR, "coverage.json"), JSON.stringify(json, null, 1));

  const md: string[] = [];
  md.push(`# Catalog coverage report`, "");
  md.push(`Source: ${SOURCE_ORIGIN} · captured ${o.capturedAt} · generated ${json.generatedAt}`, "");
  md.push(`Prices and availability are snapshots from the capture date. Fields missing in the source are left empty.`, "");
  md.push(`## Totals`, "");
  md.push(`| | count |`, `|---|---:|`);
  md.push(`| Manifest entries | ${o.entries.length} |`, `| Captured pages (HTML on disk) | ${totalCaptured} |`, `| Captured pages with a storefront route | ${totalRouted} |`, `| Captured pages without a route | ${unrouted.length} |`, `| Source URLs not imported (with reason) | ${o.unimported.length} |`, "");
  md.push(`## Source vs imported, by page type and locale`, "");
  md.push(`Each cell is \`imported / source\`.`, "");
  md.push(`| locale | ${types.join(" | ")} |`, `|---|${types.map(() => "---:").join("|")}|`);
  for (const l of locales) md.push(`| ${l} | ${types.map((t) => `${o.imported[l]?.[t] ?? 0} / ${source[l]?.[t] ?? 0}`).join(" | ")} |`);
  const sum = (m: Record<string, Record<string, number>>, t: string) => locales.reduce((a, l) => a + (m[l]?.[t] ?? 0), 0);
  md.push(`| **all** | ${types.map((t) => `**${sum(o.imported, t)} / ${sum(source, t)}**`).join(" | ")} |`, "");
  md.push(`## Not imported`, "");
  if (!o.unimported.length) md.push("None.", "");
  else {
    const byReason = new Map<string, string[]>();
    for (const u of o.unimported) byReason.set(`${u.type}: ${u.reason}`, [...(byReason.get(`${u.type}: ${u.reason}`) ?? []), u.url]);
    for (const [r, urls] of byReason) {
      md.push(`- **${r}** — ${urls.length} URL(s)`);
      urls.slice(0, 15).forEach((u) => md.push(`  - ${u}`));
      if (urls.length > 15) md.push(`  - … ${urls.length - 15} more (see coverage.json)`);
    }
    md.push("");
  }
  if (unrouted.length) {
    md.push(`## Captured pages without a route`, "");
    unrouted.slice(0, 50).forEach((e) => md.push(`- ${e.url} (${e.type})`));
    md.push("");
  }
  md.push(`## Missing images`, "");
  if (!missing.length) md.push("All referenced images are available locally.", "");
  else {
    md.push(`${missing.length} referenced image(s) are not in the archive's _assets and are served from the source CDN URL instead:`, "");
    missing.slice(0, 100).forEach((m) => md.push(`- ${m.sourceUrl} — used by ${m.usedByCount} page(s), e.g. ${m.usedBy[0]}`));
    md.push("");
  }
  if (collectionCountNotes.length) {
    md.push(`## Collection membership`, "");
    md.push(`Membership is imported from each collection's public product listing. Declared counts differ for:`, "");
    collectionCountNotes.forEach((n) => md.push(`- ${n}`));
    md.push("");
  }
  md.push(`## Field gaps (source does not provide the value)`, "");
  md.push(`Counts of records per locale with an empty field. Details in \`coverage.json → fieldGapDetails\`.`, "");
  md.push(`| field | ${locales.join(" | ")} |`, `|---|${locales.map(() => "---:").join("|")}|`);
  for (const [f, m] of Object.entries(gapSummary)) md.push(`| ${f} | ${locales.map((l) => m[l] ?? 0).join(" | ")} |`);
  md.push("");
  md.push(`### Notes on derived fields`, "");
  md.push(`- **Dimensions** come from the size option of each variant (rugs) or from dimension phrases in the description (decor).`);
  md.push(`- **Materials, styles, colours** are derived from the source product tags (e.g. \`Laine\` → wool, \`Azilal\` → azilal). Products without such tags have no value.`);
  md.push(`- **Localized prices/availability** come from each storefront's structured data (JSON-LD offers) at capture time; compare-at prices are only exposed for EUR.`);
  md.push(`- **Image alt text** is taken from the storefront gallery; the source uses French alt text in every locale.`);
  md.push("");
  await fsp.writeFile(path.join(REPORTS_DIR, "coverage.md"), md.join("\n"));
  console.log(`Coverage: ${totalRouted}/${totalCaptured} captured pages routed · ${o.unimported.length} not imported · ${missing.length} missing images · report in reports/coverage.md`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
