/**
 * Shared configuration for the capture + import pipeline.
 *
 * The source store exposes 13 regional storefronts (Shopify Markets):
 * the default French/EUR store at "/" plus 12 locale/market prefixes.
 */
import path from "node:path";

export const SOURCE_ORIGIN = "https://www.azettasisters.com";

export const ROOT = path.resolve(__dirname, "..", "..");
/** Offline archive layout (same layout as Azetta-Sisters-offline.zip). Git-ignored. */
export const ARCHIVE_DIR = process.env.AZETTA_ARCHIVE_DIR
  ? path.resolve(process.env.AZETTA_ARCHIVE_DIR)
  : path.join(ROOT, "archive");
/** Normalized catalog consumed by the storefront. Committed. */
export const CATALOG_DIR = path.join(ROOT, "data", "catalog");
/** Web-ready derivatives of catalog photography. Committed. */
export const MEDIA_DIR = path.join(ROOT, "public", "media");
export const REPORTS_DIR = path.join(ROOT, "reports");

/**
 * Source prefix ("" = default storefront) → storefront metadata.
 * `lang` is the content language; currency/country are captured from each
 * storefront at import time and these values are only fallbacks.
 */
export const SOURCE_STOREFRONTS: Record<
  string,
  { lang: string; country: string; currency: string; label: string }
> = {
  "": { lang: "fr", country: "FR", currency: "EUR", label: "France · Français" },
  en: { lang: "en", country: "FR", currency: "EUR", label: "Europe · English" },
  de: { lang: "de", country: "FR", currency: "EUR", label: "Europa · Deutsch" },
  es: { lang: "es", country: "FR", currency: "EUR", label: "Europa · Español" },
  it: { lang: "it", country: "FR", currency: "EUR", label: "Europa · Italiano" },
  nl: { lang: "nl", country: "FR", currency: "EUR", label: "Europa · Nederlands" },
  pl: { lang: "pl", country: "FR", currency: "EUR", label: "Europa · Polski" },
  sv: { lang: "sv", country: "FR", currency: "EUR", label: "Europa · Svenska" },
  da: { lang: "da", country: "FR", currency: "EUR", label: "Europa · Dansk" },
  "en-us": { lang: "en", country: "US", currency: "USD", label: "United States · English" },
  "en-ca": { lang: "en", country: "CA", currency: "CAD", label: "Canada · English" },
  "fr-ca": { lang: "fr", country: "CA", currency: "CAD", label: "Canada · Français" },
  "fr-ch": { lang: "fr", country: "CH", currency: "CHF", label: "Suisse · Français" },
};

export const SOURCE_PREFIXES = Object.keys(SOURCE_STOREFRONTS);

/**
 * Storefront route segment for a source prefix. The default French store
 * lives at "/" on the source; the new storefront keeps every locale under a
 * prefix and serves French at "/" via middleware rewrite to "/fr".
 */
export function routeLocale(prefix: string): string {
  return prefix === "" ? "fr" : prefix;
}

export type PageType =
  | "home"
  | "product"
  | "collection"
  | "collection-page"
  | "collections-index"
  | "page"
  | "blog"
  | "article"
  | "policy"
  | "other";

/** Split a source pathname into storefront prefix + remainder. */
export function splitPrefix(pathname: string): { prefix: string; rest: string } {
  const seg = pathname.split("/").filter(Boolean);
  if (seg.length && SOURCE_PREFIXES.includes(seg[0].toLowerCase()) && seg[0] !== "") {
    return { prefix: seg[0].toLowerCase(), rest: "/" + seg.slice(1).join("/") };
  }
  return { prefix: "", rest: "/" + seg.join("/") };
}

export function classify(rest: string, search = ""): PageType {
  if (rest === "/" || rest === "") return "home";
  if (/^\/products\/[^/]+$/.test(rest)) return "product";
  if (/^\/collections\/?$/.test(rest)) return "collections-index";
  if (/^\/collections\/[^/]+$/.test(rest)) return /[?&]page=([2-9]|\d\d)/.test(search) ? "collection-page" : "collection";
  if (/^\/collections\/[^/]+\/products\/[^/]+$/.test(rest)) return "product";
  if (/^\/pages\/[^/]+$/.test(rest)) return "page";
  if (/^\/blogs\/[^/]+$/.test(rest)) return "blog";
  if (/^\/blogs\/[^/]+\/[^/]+$/.test(rest)) return "article";
  if (/^\/policies\/[^/]+$/.test(rest)) return "policy";
  return "other";
}

/** Archive file path for a source URL (mirrors _source/html/<path>.html). */
export function htmlFileFor(url: URL): string {
  let p = decodeURIComponent(url.pathname).replace(/\/+$/, "");
  if (!p) p = "/index";
  const page = url.searchParams.get("page");
  if (page && page !== "1") p += `__page-${page}`;
  return path.posix.join("_source/html", p.replace(/^\//, "") + ".html");
}
