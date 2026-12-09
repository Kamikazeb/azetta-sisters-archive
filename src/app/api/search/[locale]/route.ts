import { NextResponse } from "next/server";
import { getCatalog, isLocale, storefronts } from "@/lib/catalog";
import { getShop } from "@/lib/shop";

/** Search documents for one storefront: live products and collections, plus pages and journal articles. */
export const revalidate = 300;

export function generateStaticParams() {
  return storefronts().map((s) => ({ locale: s.id }));
}

const excerpt = (html: string, n: number) => {
  const t = html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  return t.length > n ? `${t.slice(0, n)}…` : t;
};

export async function GET(_req: Request, { params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) return NextResponse.json([], { status: 404 });
  const c = getCatalog(locale);
  const shop = await getShop(locale);
  const colTitle = new Map(shop.collections.map((x) => [x.handle, x.title]));
  const docs = [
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
  return NextResponse.json(docs);
}
