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
  email: "info@taraknasisters.com",
  domain: "www.taraknasisters.com",
  /** Owner and publication director, named in the legal notices and terms. */
  owner: "Ouafaa Sehbani",
  /** Custom-order (sur-mesure) contact line. */
  customOrderPhone: "+33 6 59 16 17 29",
};

/** Keys whose values record where data came from; never shown on the site. */
const PROVENANCE_KEYS = new Set(["sourceUrl", "sourcePath", "src", "srcSmall", "translations", "handle", "productHandles"]);

export function rebrandText(s: string): string {
  return (
    s
      // Paragraphs explaining the meaning of the old name ("Azetta (ⴰⵥⵟⵟⴰ), in Tamazight, evokes weaving…").
      .replace(/<p>(?:<strong>)?\s*Azetta\s*\(ⴰⵥⵟⵟⴰ\)(?:<\/strong>)?[^]*?<\/p>\s*/g, "")
      // Contact details.
      .replace(/azettasisters@gmail\.com/gi, BRAND.email)
      .replace(/(?:https?:\/\/)?(?:www\.)?azettasisters\.com/gi, BRAND.domain)
      .replace(/@azetta_sisters/gi, "")
      // Owner / publication director in the legal pages (the source named the former owner).
      .replace(/Directeur de la publication : Sophie Ingen Housz/gi, `Directrice de la publication : ${BRAND.owner}`)
      .replace(/Sophie Ingen Housz/gi, BRAND.owner)
      // Sur-mesure page contact (the only place the number is written "+33 (0) …").
      .replace(/\+33 \(0\) 6 30 23 83 06/g, BRAND.customOrderPhone)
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
    return out as T;
  }
  return value;
}
