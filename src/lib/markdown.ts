import "server-only";
/** Markdown versions of the public pages, for agents (Accept: text/markdown, or the page address + ".md"). */
import TurndownService from "turndown";
import { getCatalog, href } from "./catalog";
import { formatPrice } from "./format";
import { t } from "./i18n";
import { findCollection, findProduct, getShop, productsInCollection } from "./shop";
import { absolute, EMAIL, PHONE_LABEL, SITE_NAME } from "./site";
import type { Product } from "./types";
import { img } from "./view";

const turndown = new TurndownService({ headingStyle: "atx", bulletListMarker: "-", codeBlockStyle: "fenced" });
const toMarkdown = (html: string) => (html ? turndown.turndown(html).replace(/\]\(\/(?!\/)/g, `](${absolute("/")}`) : "");
/** Text used inside a link label or table cell. */
const inline = (s: string) => s.replace(/\s+/g, " ").replace(/([[\]|])/g, "\\$1").trim();

/** Page path without storefront prefix, split on "/" ([] is the homepage). Null when there is no such page. */
export async function pageMarkdown(locale: string, path: string[]): Promise<string | null> {
  const c = getCatalog(locale);
  const shop = await getShop(locale);
  const sf = c.storefront;
  const s = t(sf.lang);
  const url = (p: string) => absolute(href(locale, p));
  const link = (title: string, p: string) => `[${inline(title)}](${url(p)})`;
  const price = (p: Product) => {
    const min = formatPrice(p.priceMin, sf.lang, sf.country);
    return p.priceMin && p.priceMax && p.priceMin.amount !== p.priceMax.amount ? `${min} – ${formatPrice(p.priceMax, sf.lang, sf.country)}` : min;
  };
  const productLine = (p: Product) => `- ${[link(p.title, `/products/${p.handle}`), price(p), p.available === false ? s.soldOut : ""].filter(Boolean).join(" · ")}`;
  const collectionLines = () =>
    shop.collections
      .filter((x) => x.kind !== "all" && x.productHandles.length)
      .map((x) => `- ${link(x.title, `/collections/${x.handle}`)} · ${s.pieces(x.productHandles.length)}`);
  const doc = (title: string, ...parts: (string | null | undefined | false)[]) =>
    [`# ${inline(title)}`, ...parts, "---", `${SITE_NAME} · ${EMAIL} · ${PHONE_LABEL} · ${url(`/${path.join("/")}`)}`].filter(Boolean).join("\n\n") + "\n";

  const [section, handle, article] = path;
  if (path.length > (section === "blogs" ? 3 : 2)) return null;

  if (!section) {
    const story = c.home.sections.find((x) => x.type === "image-with-text-block");
    const picks = c.home.sections.find((x) => x.type === "featured-collections")?.products ?? [];
    const featured = picks.map((h) => shop.products.find((p) => p.handle === h)).filter((p): p is Product => !!p);
    return doc(
      SITE_NAME,
      c.home.seoDescription,
      story?.texts[1],
      `## ${s.collections}`,
      [...collectionLines(), `- ${link(s.allPieces, "/collections/all")}`].join("\n"),
      featured.length > 0 && `## ${s.curated}`,
      featured.map(productLine).join("\n"),
      `## ${c.blogTitle ?? s.journal}`,
      c.articles.map((a) => `- ${link(a.title, `/blogs/${a.blogHandle}/${a.handle}`)}`).join("\n"),
      `## ${s.pages}`,
      c.pages.map((p) => `- ${link(p.title, `/pages/${p.handle}`)}`).join("\n"),
      `## ${s.policies}`,
      c.policies.map((p) => `- ${link(p.title, `/policies/${p.handle}`)}`).join("\n"),
    );
  }

  if (section === "collections") {
    if (!handle) return doc(s.collections, [...collectionLines(), `- ${link(s.allPieces, "/collections/all")}`].join("\n"));
    const col = await findCollection(locale, handle);
    if (!col) return null;
    const products = await productsInCollection(locale, col);
    return doc(col.title || s.allPieces, toMarkdown(col.descriptionHtml), `## ${s.pieces(products.length)}`, products.map(productLine).join("\n"));
  }

  if (section === "products" && handle) {
    const p = await findProduct(locale, handle);
    if (!p) return null;
    const facts = [
      p.priceMin && `- ${s.price}: ${price(p)}`,
      p.dimensionNotes.length > 0 && `- ${s.dimensions}: ${p.dimensionNotes.join(" · ")}`,
      p.materials.length > 0 && `- ${s.material}: ${p.materials.map((m) => s.materials[m] ?? m).join(", ")}`,
      p.collections.length > 0 &&
        `- ${s.collections}: ${shop.collections
          .filter((x) => x.kind !== "all" && p.collections.includes(x.handle))
          .map((x) => link(x.title, `/collections/${x.handle}`))
          .join(", ")}`,
      !shop.live && `- ${s.priceSnapshot(c.capturedAt.slice(0, 10))}`,
    ].filter(Boolean);
    const head = [...(p.options.length ? p.options.map((o) => o.name) : [s.type]), s.price, s.availability];
    const rows = p.variants.map((v) => [
      ...(p.options.length ? v.options : [p.title]),
      formatPrice(v.price, sf.lang, sf.country),
      v.available === null ? s.availabilityUnknown : v.available ? s.available : s.soldOut,
    ]);
    const table = [head, head.map(() => "---"), ...rows].map((r) => `| ${r.map((x) => (x === "---" ? x : inline(x))).join(" | ")} |`).join("\n");
    return doc(
      p.title,
      facts.join("\n"),
      toMarkdown(p.descriptionHtml),
      rows.length > 0 && table,
      p.images.slice(0, 4).map((m) => `![${inline(m.alt ?? p.title)}](${absolute(img(m)!)})`).join("\n"),
    );
  }

  if (section === "blogs" && handle) {
    if (!article) {
      const list = c.articles.filter((a) => a.blogHandle === handle);
      if (!list.length) return null;
      return doc(c.blogTitle ?? s.journal, list.map((a) => `- ${link(a.title, `/blogs/${handle}/${a.handle}`)}: ${a.excerpt}`).join("\n"));
    }
    const a = c.articles.find((x) => x.blogHandle === handle && x.handle === article);
    return a ? doc(a.title, [a.dateLabel, a.author].filter(Boolean).join(" · "), toMarkdown(a.bodyHtml)) : null;
  }

  const entry = section === "pages" ? c.pages.find((p) => p.handle === handle) : section === "policies" ? c.policies.find((p) => p.handle === handle) : undefined;
  return entry ? doc(entry.title, toMarkdown(entry.bodyHtml)) : null;
}
