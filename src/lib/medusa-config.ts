/** Shared (server + browser) settings for talking to the Medusa backend. */
export const MEDUSA_URL = (process.env.NEXT_PUBLIC_MEDUSA_BACKEND_URL || "").replace(/\/$/, "");
export const MEDUSA_KEY = process.env.NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY || "";
export const PAYPAL_CLIENT_ID = process.env.NEXT_PUBLIC_PAYPAL_CLIENT_ID || "";

/** Storefront language → Medusa locale (French is the backend's base language). */
const LOCALES: Record<string, string> = {
  fr: "fr-FR",
  en: "en-GB",
  de: "de-DE",
  es: "es-ES",
  it: "it-IT",
  nl: "nl-NL",
  pl: "pl-PL",
  sv: "sv-SE",
  da: "da-DK",
};
export function medusaLocale(lang: string) {
  return LOCALES[lang] ?? "fr-FR";
}

/** Seeded product images also ship with the storefront (public/media): use the local small copy. */
export function localImage(url: string | null | undefined, small = true) {
  if (!url) return null;
  // Catalog photos (seeded as <site>/media/... or, earlier, <backend>/static/media/...) are served by the website itself.
  const local = url.match(/^(?:https?:\/\/[^/]+)?(?:\/static)?(\/media\/[^?#]+)/)?.[1];
  if (!local) return url;
  return small ? local.replace(/-1280\.webp$/, "-640.webp") : local;
}
