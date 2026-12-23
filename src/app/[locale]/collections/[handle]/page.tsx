import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import CollectionBrowser, { type BrowseItem } from "@/components/CollectionBrowser";
import JsonLd from "@/components/JsonLd";
import ProductCard from "@/components/ProductCard";
import { alternates, getCatalog, href, storefronts } from "@/lib/catalog";
import { findCollection, findProduct, getShop, productsInCollection } from "@/lib/shop";
import { t } from "@/lib/i18n";
import { breadcrumbs, itemList, pageNode } from "@/lib/structured-data";
import { img, toCard } from "@/lib/view";

// New products and collections created in the admin render on first visit.
export const dynamicParams = true;
export const revalidate = 300;

export async function generateStaticParams() {
  const out: { locale: string; handle: string }[] = [];
  for (const s of storefronts()) for (const x of (await getShop(s.id)).collections) out.push({ locale: s.id, handle: x.handle });
  return out;
}

type P = { params: Promise<{ locale: string; handle: string }> };

async function collectionTitle(locale: string, handle: string) {
  const c = getCatalog(locale);
  const col = await findCollection(locale, handle);
  return col?.title || t(c.storefront.lang).allPieces;
}

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { locale, handle } = await params;
  const col = (await findCollection(locale, handle));
  if (!col) return {};
  return {
    title: col.seoTitle?.replace(/\s[|–]\sTarakna Sisters$/, "") ?? (await collectionTitle(locale, handle)),
    description: col.seoDescription ?? undefined,
    alternates: { canonical: href(locale, `/collections/${handle}`), languages: alternates(`/collections/${handle}`) },
    openGraph: col.image ? { images: [img(col.image)!] } : undefined,
  };
}

/** Rounded price thresholds splitting the collection into ~4 even groups. */
function buckets(prices: number[]): number[] {
  const sorted = [...prices].sort((a, b) => a - b);
  if (sorted.length < 8) return [];
  const nice = (n: number) => {
    const step = n >= 1000 ? 250 : n >= 200 ? 50 : 10;
    return Math.round(n / step) * step;
  };
  const edges = [0.25, 0.5, 0.75].map((q) => nice(sorted[Math.floor(q * (sorted.length - 1))]));
  return [...new Set(edges)].filter((e) => e > sorted[0]);
}

export default async function CollectionPage({ params }: P) {
  const { locale, handle } = await params;
  const c = getCatalog(locale);
  const shop = await getShop(locale);
  const col = (await findCollection(locale, handle));
  if (!col) notFound();
  const sf = c.storefront;
  const s = t(sf.lang);
  const products = (await productsInCollection(locale, col));
  const lines = shop.collections.filter((x) => x.kind === "line");
  const lineTitles = Object.fromEntries(lines.map((l) => [l.handle, l.title]));
  const lineSet = new Set(lines.map((l) => l.handle));

  const items: BrowseItem[] = products.map((p, i) => {
    const size = p.options.find((o) => o.key === "size");
    return {
      ...toCard(p),
      i,
      lines: p.collections.filter((h) => lineSet.has(h)),
      sizes: size?.values ?? [],
      materials: p.materials,
      styles: p.styles,
      colours: p.colors,
      price: p.priceMin?.amount ?? null,
      published: p.publishedAt,
    };
  });
  const title = (await collectionTitle(locale, handle));
  // Lead paragraph up front; the rest of the source description stays one click away.
  const cut = col.descriptionHtml.indexOf("</p>");
  const lead = cut > 0 ? col.descriptionHtml.slice(0, cut + 4) : col.descriptionHtml;
  const more = cut > 0 ? col.descriptionHtml.slice(cut + 4).trim() : "";
  const L = (x: string) => href(locale, x);

  return (
    <>
      <JsonLd
        data={[
          pageNode(c, "CollectionPage", title, `/collections/${handle}`, {
            description: col.seoDescription ?? undefined,
            mainEntity: itemList(c, products.map((p) => ({ name: p.title, path: `/products/${p.handle}` }))),
          }),
          breadcrumbs(c, [[s.collections, "/collections"], [title, `/collections/${handle}`]]),
        ]}
      />
      <section className={`wrap page-hero${col.image ? "" : " no-media"}`}>
        <div>
          <nav aria-label="Breadcrumb">
            <ol className="crumbs">
              <li>
                <Link href={L("/")}>Tarakna Sisters</Link>
              </li>
              <li>
                <Link href={L("/collections")}>{s.collections}</Link>
              </li>
              <li aria-current="page">{title}</li>
            </ol>
          </nav>
          <p className="eyebrow">{col.kind === "line" ? s.lines : s.collections}</p>
          <h1 className="display display-l" style={{ margin: "1rem 0 1.5rem" }}>
            {title}
          </h1>
          {lead && <div className="prose" dangerouslySetInnerHTML={{ __html: lead }} />}
          {more && (
            <details className="accordion" style={{ marginTop: "1rem", maxWidth: "44rem" }}>
              <summary>{s.readMore}</summary>
              <div className="prose" dangerouslySetInnerHTML={{ __html: more }} />
            </details>
          )}
        </div>
        {col.image && (
          <div className="media">
            <img src={img(col.image)!} alt={col.image.alt ?? title} width={col.image.width ?? undefined} height={col.image.height ?? undefined} fetchPriority="high" />
          </div>
        )}
      </section>
      <section className="wrap" style={{ paddingBottom: "clamp(3rem,6vw,6rem)" }} aria-label={title}>
        <Suspense
          fallback={
            <div className="grid" style={{ ["--cols" as string]: 4 }}>
              {products.slice(0, 24).map((p) => (
                <ProductCard key={p.handle} p={toCard(p)} locale={locale} lang={sf.lang} country={sf.country} />
              ))}
            </div>
          }
        >
          <CollectionBrowser
            items={items}
            locale={locale}
            lang={sf.lang}
            country={sf.country}
            currency={sf.currency}
            lineTitles={lineTitles}
            priceBuckets={buckets(items.map((x) => x.price).filter((x): x is number => x !== null))}
          />
        </Suspense>
      </section>
    </>
  );
}
