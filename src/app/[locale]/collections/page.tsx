import Link from "next/link";
import type { Metadata } from "next";
import { alternates, getCatalog, href } from "@/lib/catalog";
import { findCollection, findProduct, getShop, productsInCollection } from "@/lib/shop";
import { t } from "@/lib/i18n";
import { img } from "@/lib/view";


/** Product data comes from the shop backend: refresh at least every 5 minutes. */
export const revalidate = 300;
export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const s = t(getCatalog(locale).storefront.lang);
  return { title: s.collections, alternates: { canonical: href(locale, "/collections"), languages: alternates("/collections") } };
}

export default async function Collections({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const c = getCatalog(locale);
  const shop = await getShop(locale);
  const s = t(c.storefront.lang);
  const L = (p: string) => href(locale, p);
  const visible = shop.collections.filter((x) => x.kind !== "all" && x.productHandles.length);
  const groups = [
    { title: s.shop, items: visible.filter((x) => x.kind === "category") },
    { title: s.lines, items: visible.filter((x) => x.kind === "line") },
  ];
  return (
    <>
      <section className="wrap page-hero no-media">
        <div>
          <p className="eyebrow">{s.collections}</p>
          <h1 className="display display-xl" style={{ marginTop: "1rem" }}>
            {c.home.sections.find((x) => x.type === "collection-list")?.texts[1] ?? s.featuredCollections}
          </h1>
        </div>
      </section>
      {groups.map((g) => (
        <section key={g.title} className="wrap section-tight" aria-label={g.title}>
          <div className="section-head">
            <h2 className="display display-m">{g.title}</h2>
          </div>
          <div className="tiles">
            {g.items.map((col, i) => (
              <Link key={col.handle} href={L(`/collections/${col.handle}`)} className="tile">
                <div className="media">{col.image && <img src={img(col.image, true)!} alt={col.image.alt ?? col.title} loading={i < 3 ? "eager" : "lazy"} />}</div>
                <div className="tile-meta">
                  <span className="display-s">{col.title}</span>
                  <span className="muted" style={{ fontSize: "0.85rem" }}>
                    {s.pieces(col.productHandles.length)}
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </section>
      ))}
      <section className="wrap section-tight">
        <Link className="link-arrow" href={L("/collections/all")}>
          {s.allPieces}
        </Link>
      </section>
    </>
  );
}
