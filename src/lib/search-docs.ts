import "server-only";
import { getCatalog } from "./catalog";
import { getShop } from "./shop";
import type { SearchDoc } from "./types";

const excerpt = (html: string, n: number) => {
  const t = html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  return t.length > n ? `${t.slice(0, n)}…` : t;
};

/** Search documents for one storefront: live products and collections, plus pages and journal articles. */
export async function getSearchDocs(locale: string): Promise<SearchDoc[]> {
  const c = getCatalog(locale);
  const shop = await getShop(locale);
  const colTitle = new Map(shop.collections.map((x) => [x.handle, x.title]));
  return [
    ...shop.products.map((p) => ({
      h: p.handle,
      t: p.title,
      k: p.kind,
      c: p.collections.map((h) => colTitle.get(h) ?? "").join(" "),
      x: [p.category, ...p.materials, ...p.styles, ...p.colors, p.excerpt].filter(Boolean).join(" "),
      p: p.priceMin?.amount ?? null,
      img: p.images[0]?.srcSmall ?? p.images[0]?.src ?? null,
      type: "product" as const,
    })),
    ...shop.collections.filter((x) => x.kind !== "all").map((x) => ({ h: x.handle, t: x.title, k: "collection", c: "", x: excerpt(x.descriptionHtml, 140), p: null, img: x.image?.srcSmall ?? null, type: "collection" as const })),
    ...c.articles.map((a) => ({ h: `${a.blogHandle}/${a.handle}`, t: a.title, k: "article", c: "", x: a.excerpt, p: null, img: a.image?.srcSmall ?? null, type: "article" as const })),
    ...c.pages.map((a) => ({ h: a.handle, t: a.title, k: "page", c: "", x: a.excerpt, p: null, img: null, type: "page" as const })),
  ];
}
