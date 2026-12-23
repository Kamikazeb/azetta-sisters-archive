import { getCatalog, href, storefronts } from "@/lib/catalog";
import { getShop } from "@/lib/shop";
import { absolute } from "@/lib/site";

export const revalidate = 300;

/** Every indexable page of the 13 storefronts. Handles are the same in all of them, so one catalog is enough. */
export async function GET() {
  const c = getCatalog("fr");
  const shop = await getShop("fr");
  const paths = [
    "/",
    "/collections",
    ...shop.collections.map((x) => `/collections/${x.handle}`),
    ...shop.products.map((x) => `/products/${x.handle}`),
    ...new Set(["/blogs/infos", ...c.articles.map((x) => `/blogs/${x.blogHandle}`)]),
    ...c.articles.map((x) => `/blogs/${x.blogHandle}/${x.handle}`),
    ...c.pages.map((x) => `/pages/${x.handle}`),
    ...c.policies.map((x) => `/policies/${x.handle}`),
  ];
  const urls = storefronts().flatMap((s) => paths.map((p) => `<url><loc>${encodeURI(absolute(href(s.id, p))).replace(/&/g, "&amp;")}</loc></url>`));
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>\n`;
  return new Response(xml, { headers: { "Content-Type": "application/xml; charset=utf-8" } });
}
