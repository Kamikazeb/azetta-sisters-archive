import "server-only";
import fs from "node:fs";
import path from "node:path";
import type { Collection, LocaleCatalog, Product, Storefront } from "./types";

const DIR = path.join(process.cwd(), "data", "catalog");

type Index = { source: string; capturedAt: string; importedAt: string; defaultLocale: string; storefronts: Storefront[] };

let index: Index | null = null;
const cache = new Map<string, LocaleCatalog>();

export function getIndex(): Index {
  if (!index) index = JSON.parse(fs.readFileSync(path.join(DIR, "index.json"), "utf8"));
  return index!;
}

export function storefronts(): Storefront[] {
  return getIndex().storefronts;
}

export function isLocale(l: string) {
  return storefronts().some((s) => s.id === l);
}

export function getCatalog(locale: string): LocaleCatalog {
  let c = cache.get(locale);
  if (!c) {
    c = JSON.parse(fs.readFileSync(path.join(DIR, `${locale}.json`), "utf8")) as LocaleCatalog;
    cache.set(locale, c);
  }
  return c;
}

export function getProduct(locale: string, handle: string): Product | undefined {
  return getCatalog(locale).products.find((p) => p.handle === handle);
}

export function getCollection(locale: string, handle: string): Collection | undefined {
  return getCatalog(locale).collections.find((c) => c.handle === handle);
}

export function productsIn(locale: string, c: Collection): Product[] {
  const byHandle = new Map(getCatalog(locale).products.map((p) => [p.handle, p]));
  return c.productHandles.map((h) => byHandle.get(h)).filter(Boolean) as Product[];
}

/** Storefront path for a locale ("fr" lives at the root, like on the source). */
export function href(locale: string, p = "/") {
  const clean = p.startsWith("/") ? p : `/${p}`;
  if (locale === "fr") return clean;
  return `/${locale}${clean === "/" ? "" : clean}`;
}

/** hreflang alternates for a path that exists in every storefront with the same handle. */
export function alternates(p: string, available?: (locale: string) => boolean) {
  const languages: Record<string, string> = {};
  for (const s of storefronts()) {
    if (available && !available(s.id)) continue;
    languages[s.hreflang] = href(s.id, p);
  }
  languages["x-default"] = href("fr", p);
  return languages;
}
