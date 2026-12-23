import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import JsonLd from "@/components/JsonLd";
import ProductBuy from "@/components/ProductBuy";
import ProductCard from "@/components/ProductCard";
import ProductGallery from "@/components/ProductGallery";
import { alternates, getCatalog, href, storefronts } from "@/lib/catalog";
import { findCollection, findProduct, getShop, productsInCollection } from "@/lib/shop";
import { formatDate } from "@/lib/format";
import { t } from "@/lib/i18n";
import { absolute } from "@/lib/site";
import { breadcrumbs, ORGANIZATION_ID } from "@/lib/structured-data";
import { img, toCard } from "@/lib/view";

// New products and collections created in the admin render on first visit.
export const dynamicParams = true;
export const revalidate = 300;

export async function generateStaticParams() {
  const out: { locale: string; handle: string }[] = [];
  for (const s of storefronts()) for (const x of (await getShop(s.id)).products) out.push({ locale: s.id, handle: x.handle });
  return out;
}

type P = { params: Promise<{ locale: string; handle: string }> };

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { locale, handle } = await params;
  const p = (await findProduct(locale, handle));
  if (!p) return {};
  return {
    title: p.seoTitle?.replace(/\s[|–]\sTarakna Sisters$/, "") ?? p.title,
    description: p.seoDescription ?? p.excerpt,
    alternates: {
      canonical: href(locale, `/products/${handle}`),
      languages: alternates(`/products/${handle}`),
    },
    openGraph: { title: p.title, images: p.images[0] ? [img(p.images[0])!] : undefined },
  };
}

const STYLE_LABELS: Record<string, string> = { azilal: "Azilal", "beni-ouarain": "Beni Ouarain", boujaad: "Boujaad", kilim: "Kilim", tamegroute: "Tamegroute", geometric: "Géométrique" };

export default async function ProductPage({ params }: P) {
  const { locale, handle } = await params;
  const c = getCatalog(locale);
  const shop = await getShop(locale);
  const p = (await findProduct(locale, handle));
  if (!p) notFound();
  const sf = c.storefront;
  const s = t(sf.lang);
  const L = (x: string) => href(locale, x);
  const lines = shop.collections.filter((x) => x.kind === "line" && p.collections.includes(x.handle));
  const primary = lines[0] ?? shop.collections.find((x) => p.collections.includes(x.handle) && x.kind !== "all");

  const specs: { label: string; value: string }[] = [];
  if (p.dimensionNotes.length) specs.push({ label: s.dimensions, value: p.dimensionNotes.join(" · ") });
  if (p.materials.length) specs.push({ label: s.material, value: p.materials.map((m) => s.materials[m] ?? m).join(", ") });
  if (p.styles.length) specs.push({ label: s.style, value: p.styles.map((x) => STYLE_LABELS[x] ?? x).join(", ") });
  if (lines.length) specs.push({ label: s.lines, value: lines.map((l) => l.title).join(", ") });
  if (p.category) specs.push({ label: s.type, value: p.category });

  const byHandle = new Map(shop.products.map((x) => [x.handle, x]));
  const related = (primary?.productHandles ?? [])
    .filter((h) => h !== p.handle)
    .map((h) => byHandle.get(h))
    .filter((x) => x && x.images.length)
    .slice(0, 4);

  const jsonLd = {
    "@type": "Product",
    name: p.title,
    url: absolute(L(`/products/${p.handle}`)),
    description: p.excerpt,
    brand: { "@type": "Brand", name: "Tarakna Sisters" },
    image: p.images.slice(0, 4).map((m) => absolute(img(m)!)),
    material: p.materials.join(", ") || undefined,
    offers: p.variants
      .filter((v) => v.price)
      .map((v) => ({
        "@type": "Offer",
        url: absolute(L(`/products/${p.handle}`)),
        seller: { "@id": ORGANIZATION_ID },
        price: v.price!.amount,
        priceCurrency: v.price!.currency,
        sku: v.sku ?? undefined,
        name: v.options.join(" / ") || p.title,
        availability: v.available === false ? "https://schema.org/SoldOut" : v.available ? "https://schema.org/InStock" : undefined,
      })),
  };

  return (
    <>
      <div className="wrap" style={{ paddingTop: "1.5rem" }}>
        <nav aria-label="Breadcrumb">
          <ol className="crumbs" style={{ marginBottom: 0 }}>
            <li>
              <Link href={L("/")}>Tarakna Sisters</Link>
            </li>
            {primary && (
              <li>
                <Link href={L(`/collections/${primary.handle}`)}>{primary.title}</Link>
              </li>
            )}
            <li aria-current="page">{p.title}</li>
          </ol>
        </nav>
      </div>
      <article className="wrap pdp">
        <ProductGallery
          lang={sf.lang}
          title={p.title}
          images={p.images.map((m) => ({ src: img(m)!, thumb: img(m, true)!, alt: m.alt ?? p.title, w: m.width, h: m.height }))}
        />
        <div className="pdp-info">
          <div>
            {primary && (
              <Link href={L(`/collections/${primary.handle}`)} className="eyebrow" style={{ textDecoration: "none" }}>
                {primary.title}
              </Link>
            )}
            <h1 className="display pdp-title" style={{ marginTop: "0.6rem" }}>
              {p.title}
            </h1>
          </div>
          <ProductBuy
            locale={locale}
            lang={sf.lang}
            country={sf.country}
            handle={p.handle}
            title={p.title}
            image={img(p.images[0], true)}
            options={p.options}
            variants={p.variants}
            specs={specs}
            snapshot={s.priceSnapshot(formatDate(c.capturedAt, sf.lang, sf.country))}
            live={shop.live}
          />
          {p.descriptionHtml && (
            <details className="accordion" open>
              <summary>{s.details}</summary>
              <div className="prose" dangerouslySetInnerHTML={{ __html: p.descriptionHtml }} />
            </details>
          )}
        </div>
      </article>
      {related.length > 0 && (
        <section className="wrap section" style={{ paddingTop: 0 }} aria-labelledby="related-title">
          <hr className="rule" style={{ marginBottom: "clamp(2.5rem,5vw,4rem)" }} />
          <div className="section-head">
            <h2 id="related-title" className="display display-m">
              {s.related}
            </h2>
            {primary && (
              <Link className="link-arrow" href={L(`/collections/${primary.handle}`)}>
                {s.viewAll}
              </Link>
            )}
          </div>
          <div className="grid">
            {related.map((r) => (
              <ProductCard key={r!.handle} p={toCard(r!)} locale={locale} lang={sf.lang} country={sf.country} />
            ))}
          </div>
        </section>
      )}
      <JsonLd
        data={[
          jsonLd,
          breadcrumbs(c, [...(primary ? [[primary.title, `/collections/${primary.handle}`] as [string, string]] : []), [p.title, `/products/${p.handle}`]]),
        ]}
      />
    </>
  );
}
