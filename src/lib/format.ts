import type { Price } from "./types";

export function intlLocale(lang: string, country: string) {
  return `${lang}-${country}`;
}

export function formatPrice(p: Price | null | undefined, lang: string, country: string) {
  if (!p) return "";
  try {
    return new Intl.NumberFormat(intlLocale(lang, country), {
      style: "currency",
      currency: p.currency,
      maximumFractionDigits: Number.isInteger(p.amount) ? 0 : 2,
    }).format(p.amount);
  } catch {
    return `${p.amount} ${p.currency}`;
  }
}

export function formatDate(iso: string, lang: string, country: string) {
  try {
    return new Intl.DateTimeFormat(intlLocale(lang, country), { dateStyle: "long" }).format(new Date(iso));
  } catch {
    return iso.slice(0, 10);
  }
}

/** Storefront path helper usable from client components. */
export function localePath(locale: string, p = "/") {
  const clean = p.startsWith("/") ? p : `/${p}`;
  if (locale === "fr") return clean;
  return `/${locale}${clean === "/" ? "" : clean}`;
}
