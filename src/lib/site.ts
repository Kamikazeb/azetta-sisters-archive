/** Public facts about the site and shop, shared by metadata, structured data and the files agents read. */
export const SITE_URL = (process.env.SITE_URL || "https://taraknasisters.org").replace(/\/$/, "");
export const SITE_NAME = "Tarakna Sisters";
export const EMAIL = "info@taraknasisters.org";
export const PHONE = "+33659161729";
export const PHONE_LABEL = "+33 6 59 16 17 29";

/**
 * Full URLs of the shop's own profiles (Instagram, Pinterest, Google Business, …), published as
 * schema.org `sameAs`. Only list profiles the shop controls: agents use them to confirm its identity.
 */
export const PROFILES: string[] = [];

export const absolute = (path: string) => (/^https?:/.test(path) ? path : `${SITE_URL}${path === "/" ? "/" : path}`);
