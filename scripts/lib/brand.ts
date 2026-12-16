/**
 * Brand normalization applied to all imported content.
 *
 * The source site still carries the former "Azetta Sisters" name. The storefront
 * trades as Tarakna Sisters, so every visible string from the import is rewritten
 * here (names, contact email, website domain), the paragraphs that explained the
 * old name's meaning are dropped, and the old Instagram handle is removed.
 * Provenance fields (source URLs and paths) are left untouched.
 */
export const BRAND = {
  name: "Tarakna Sisters",
  word: "Tarakna",
  email: "info@taraknasisters.fr",
  domain: "www.taraknasisters.fr",
  /** Owner and publication director, named in the legal notices and terms. */
  owner: "Ouafaa Sehbani",
  /** Contact phone, everywhere on the site. */
  phone: "+33 6 59 16 17 29",
};

/** Pages and policies taken off the site (the legal notice); their addresses redirect to the home page. */
export const REMOVED_PAGES = new Set(["mentions-legales"]);
export const REMOVED_POLICIES = new Set(["legal-notice"]);

/** Keys whose values record where data came from; never shown on the site. */
const PROVENANCE_KEYS = new Set(["sourceUrl", "sourcePath", "src", "srcSmall", "translations", "handle", "productHandles"]);

export function rebrandText(s: string): string {
  return (
    scrubContactDetails(s)
      // Paragraphs explaining the meaning of the old name ("Azetta (ⴰⵥⵟⵟⴰ), in Tamazight, evokes weaving…").
      .replace(/<p>(?:<strong>)?\s*Azetta\s*\(ⴰⵥⵟⵟⴰ\)(?:<\/strong>)?[^]*?<\/p>\s*/g, "")
      // Contact details.
      .replace(/azettasisters@gmail\.com/gi, BRAND.email)
      .replace(/(?:https?:\/\/)?(?:www\.)?azettasisters\.com/gi, BRAND.domain)
      .replace(/@azetta_sisters/gi, "")
      // Owner / publication director in the legal pages (the source named the former owner).
      .replace(/Directeur de la publication : Sophie Ingen Housz/gi, `Directrice de la publication : ${BRAND.owner}`)
      .replace(/Sophie Ingen Housz/gi, BRAND.owner)
      // Contact phone, in every way the source wrote the old number.
      .replace(/(?:\+33[\s.]*(?:\(0\)\s*)?|\b0)6[ .]?30[ .]?23[ .]?83[ .]?06\b/g, BRAND.phone)
      // Old name written in Tifinagh.
      .replace(/\s*\(ⴰⵥⵟⵟⴰ\)/g, "")
      .replace(/ⴰⵥⵟⵟⴰ/g, "")
      // French elision: "d'Azetta" → "de Tarakna".
      .replace(/\bd['’]\s*(<\/?strong>)?Azetta/g, (_m, tag) => `de ${tag ?? ""}${BRAND.word}`)
      // The name itself.
      .replace(/AZETTA/g, BRAND.word.toUpperCase())
      .replace(/Azettasisters/g, "Taraknasisters")
      .replace(/Azetta/g, BRAND.word)
      .replace(/azetta/g, BRAND.word.toLowerCase())
  );
}

/** Deep-rewrite every visible string in an object graph. */
export function rebrand<T>(value: T, key = ""): T {
  if (PROVENANCE_KEYS.has(key)) return value;
  if (typeof value === "string") return rebrandText(value) as unknown as T;
  if (Array.isArray(value)) return value.map((v) => rebrand(v)).filter((v) => v !== "") as unknown as T;
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) out[k] = rebrand(v, k);
    // Summaries follow the (cleaned) body.
    if (typeof out.bodyHtml === "string" && typeof out.excerpt === "string") out.excerpt = excerptOf(out.bodyHtml);
    return out as T;
  }
  return value;
}

function excerptOf(html: string, n = 220) {
  const t = html
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
  return t.length > n ? t.slice(0, n).replace(/\s+\S*$/, "") + "…" : t;
}

/*
 * Contact details: the site shows only BRAND.phone and BRAND.email. The source pages carried the
 * former company's street address, registration numbers (SIRET, RCS, EUID, VAT, share capital) and
 * named Shopify as the host; all of that is removed, and the host is now Hostinger.
 */
const MARK = "\u2063ADDR\u2063";
const COUNTRY = "France|FR|Francia|Frankreich|Frankrijk|Frankrike|Frankrig|Francja|Francie|França";
const STREET_ADDRESS = new RegExp(
  "(?:38,?\\s*)?[Aa]venue des [ÉéEe]coles [Mm]ilitaires(?:,?\\s*[Hh]ameaux de la Torse)?(?:,?\\s*[Bb]2)?,?\\s*" +
    "(?:13100\\s*)?Aix-?\\s?en-?\\s?Provence(?:,?\\s*13100)?(?:,?\\s*(?:" + COUNTRY + ")\\b)?",
  "g",
);
const SHOPIFY_HOST =
  /Shopify Inc\.\s*151 O.Connor Street[^<]*?<a [^>]*>https?:\/\/www\.shopify\.com\/?<\/a>/g;
const HOSTINGER =
  'Hostinger International Ltd. <a href="https://www.hostinger.com/" rel="noopener" target="_blank">https://www.hostinger.com</a>';
const plain = (h: string) => h.replace(/<[^>]+>/g, "").replace(/&nbsp;|\u00a0/g, " ").replace(/\s+/g, " ").trim();
/** A line that only carries the former company's registration details. */
const isRegistration = (t: string) =>
  /994042885/.test(t.replace(/[\s.]/g, "")) || /\b(capital|kapita[lł]|capitale|stammkapital|aktiekapital|selskabskapital)\b[^:]*:\s*(EUR\s*)?100\s*(EUR|€)?/i.test(t);

export function scrubContactDetails(html: string): string {
  if (!/Militaires|militaires|994|O.Connor|Aix-en-Provence/.test(html)) return html;
  let s = html.replace(SHOPIFY_HOST, HOSTINGER).replace(STREET_ADDRESS, MARK);
  // "Label : <address>" (also when another "Label :" follows on the same line).
  s = s.replace(new RegExp("(^|>|\\n)(\\s*)[^<>:\\n]{0,60}:\\s*" + MARK + "\\s*", "g"), "$1$2");
  // ", whose registered office is at <address>" → dropped clause.
  s = s.replace(new RegExp(",\\s*[^,<>:]{0,90}" + MARK, "g"), "");
  // "… <a>email</a> or write to us at <address> For the purposes…" → end the sentence after the email.
  s = s.replace(new RegExp("(</a>)[^<,.:]{0,70}" + MARK + "\\s*", "g"), "$1. ");
  // Lines (<br>-separated) and paragraphs that held only an address, a city or registration details.
  s = s.replace(/<(p|li)(\s[^>]*)?>([\s\S]*?)<\/\1>/g, (whole, tag, attrs = "", inner) => {
    const parts = inner.split(/<br\s*\/?>/i);
    const kept = parts.filter((part: string) => {
      const t = plain(part.split(MARK).join(""));
      if (part.includes(MARK) && t === "") return false;
      if (t === "Aix-en-Provence") return false;
      return !isRegistration(t);
    });
    if (kept.every((part: string) => plain(part.split(MARK).join("")) === "")) return "";
    return kept.length === parts.length ? whole : `<${tag}${attrs}>${kept.join("<br>")}</${tag}>`;
  });
  // Returns: the address was the only content of this sentence.
  s = s.replace(
    /Veuillez noter que les retours devront être envoyés à l’adresse suivante : Tarakna Sisters,?\s*/g,
    "L’adresse de retour vous sera communiquée par e-mail après votre demande. ",
  );
  // "Call us at , email us at <a…>": the number was missing in the source.
  s = s.replace(/ ,(\s[^<]{0,80}<a href="mailto:)/g, ` ${BRAND.phone},$1`);
  return s.split(MARK).join("").replace(/<(ul|ol)(\s[^>]*)?>\s*<\/\1>/g, "");
}
