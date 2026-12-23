import Link from "next/link";
import type { Metadata } from "next";
import JsonLd from "@/components/JsonLd";
import ProductCard from "@/components/ProductCard";
import { alternates, getCatalog, href } from "@/lib/catalog";
import { findCollection, findProduct, getShop, productsInCollection } from "@/lib/shop";
import { t } from "@/lib/i18n";
import { itemList, ORGANIZATION_ID, pageNode } from "@/lib/structured-data";
import { img, toCard } from "@/lib/view";
import type { Product } from "@/lib/types";


/** Product data comes from the shop backend: refresh at least every 5 minutes. */
export const revalidate = 300;
export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const c = getCatalog(locale);
  const shop = await getShop(locale);
  return {
    title: { absolute: c.home.seoTitle ?? "Tarakna Sisters" },
    description: c.home.seoDescription ?? undefined,
    alternates: { canonical: href(locale, "/"), languages: alternates("/") },
  };
}

/** Accent the last word of a headline in italic terracotta. */
function Accent({ text }: { text: string }) {
  const words = text.split(" ");
  if (words.length < 2) return <>{text}</>;
  const last = words.pop();
  return (
    <>
      {words.join(" ")} <em className="italic" style={{ color: "var(--terracotta)" }}>{last}</em>
    </>
  );
}

export default async function Home({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const c = getCatalog(locale);
  const shop = await getShop(locale);
  const sf = c.storefront;
  const s = t(sf.lang);
  const L = (p: string) => href(locale, p);
  const sec = (type: string) => c.home.sections.find((x) => x.type === type);
  const byHandle = new Map(shop.products.map((p) => [p.handle, p]));

  const slideshow = sec("slideshow");
  const story = sec("image-with-text-block");
  const collectionList = sec("collection-list");
  const featured = sec("featured-collections");
  const testimonials = sec("testimonials");
  const blog = sec("blog-posts");

  // Curated products: the source homepage's featured selection, topped up with the newest piece of each line.
  const curated: Product[] = [];
  const push = (p?: Product) => p && !curated.includes(p) && p.images.length && curated.push(p);
  featured?.products.forEach((h) => push(byHandle.get(h)));
  const lines = shop.collections.filter((x) => x.kind === "line" && x.productHandles.length);
  for (const l of lines) push(byHandle.get(l.productHandles[0]));
  const picks = curated.slice(0, 8);

  const heroA = slideshow?.image ?? picks[0]?.images[0] ?? null;
  const heroB = picks.find((p) => p.images[0] && img(p.images[0]) !== img(heroA))?.images[0] ?? null;
  const tiles = (collectionList?.collections.length
    ? collectionList.collections.map((h) => shop.collections.find((x) => x.handle === h)).filter(Boolean)
    : lines) as typeof lines;
  const tileList = [...new Set([...tiles, ...lines])].filter((x) => x.image && x.productHandles.length).slice(0, 10);

  // testimonials: [rating, heading, quote, author, quote, author…]
  const tTexts = testimonials?.texts ?? [];
  const quotes: { q: string; a: string }[] = [];
  for (let i = 2; i + 1 < tTexts.length; i += 2) quotes.push({ q: tTexts[i], a: tTexts[i + 1] });

  return (
    <>
      <JsonLd
        data={[
          pageNode(c, "WebPage", c.home.seoTitle ?? "Tarakna Sisters", "/", {
            description: c.home.seoDescription ?? undefined,
            about: { "@id": ORGANIZATION_ID },
            mainEntity: itemList(c, tileList.map((x) => ({ name: x.title, path: `/collections/${x.handle}` }))),
          }),
        ]}
      />
      <section className="wrap hero" aria-labelledby="hero-title">
        <div className="hero-copy">
          <p className="eyebrow">{slideshow?.texts[0] ?? s.handwoven}</p>
          <h1 id="hero-title" className="display display-xl">
            <Accent text={slideshow?.texts[1] ?? "Tarakna Sisters"} />
          </h1>
          {story?.texts[1] && <p className="lede">{story.texts[1]}</p>}
          <div className="hero-actions">
            <Link className="btn" href={L("/collections/tous-nos-tapis")}>
              {s.rugs}
            </Link>
            {c.pages.some((p) => p.handle === "sur-mesure") && (
              <Link className="btn btn-ghost" href={L("/pages/sur-mesure")}>
                {s.bespokeCta}
              </Link>
            )}
          </div>
        </div>
        <div className="hero-media">
          {heroA && (
            <div className="media arch">
              <img src={img(heroA)!} alt={heroA.alt ?? ""} width={heroA.width ?? undefined} height={heroA.height ?? undefined} fetchPriority="high" />
            </div>
          )}
          {heroB && (
            <div className="media">
              <img src={img(heroB, true)!} alt={heroB.alt ?? ""} width={heroB.width ?? undefined} height={heroB.height ?? undefined} />
            </div>
          )}
        </div>
      </section>

      <div className="marquee" aria-hidden="true">
        {[...lines, ...lines].map((l, i) => (
          <span key={i}>{l.title}</span>
        ))}
      </div>

      <section className="wrap section" aria-labelledby="collections-title">
        <div className="section-head">
          <div>
            <p className="eyebrow">{collectionList?.texts[0] ?? s.collections}</p>
            <h2 id="collections-title" className="display display-l">
              {collectionList?.texts[1] ?? s.featuredCollections}
            </h2>
          </div>
          <Link className="link-arrow" href={L("/collections")}>
            {s.viewAll}
          </Link>
        </div>
        <div className="tiles">
          {tileList.map((col, i) => (
            <Link key={col.handle} href={L(`/collections/${col.handle}`)} className="tile">
              <div className="media">
                <img src={img(col.image, i > 1)!} alt={col.image?.alt ?? col.title} width={col.image?.width ?? undefined} height={col.image?.height ?? undefined} loading={i < 2 ? "eager" : "lazy"} />
              </div>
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

      <section className="wrap section" style={{ paddingTop: 0 }} aria-labelledby="curated-title">
        <hr className="rule" style={{ marginBottom: "clamp(3rem,6vw,5rem)" }} />
        <div className="section-head">
          <div>
            <p className="eyebrow">{s.curated}</p>
            <h2 id="curated-title" className="display display-l">
              {featured?.texts[0] ?? s.curated}
            </h2>
          </div>
          <Link className="link-arrow" href={L("/collections/all")}>
            {s.allPieces}
          </Link>
        </div>
        <div className="grid">
          {picks.map((p) => (
            <ProductCard key={p.handle} p={toCard(p)} locale={locale} lang={sf.lang} country={sf.country} />
          ))}
        </div>
      </section>

      {story && (
        <section className="story section" aria-labelledby="story-title">
          <div className="wrap story-grid">
            {story.image && (
              <div className="media">
                <img src={img(story.image)!} alt={story.image.alt ?? ""} width={story.image.width ?? undefined} height={story.image.height ?? undefined} loading="lazy" />
              </div>
            )}
            <div style={{ display: "grid", gap: "1.75rem" }}>
              <p className="eyebrow">{s.ourStory}</p>
              <h2 id="story-title" className="display display-l">
                {story.texts[0]}
              </h2>
              <blockquote>{story.texts[1]}</blockquote>
              <div>
                {c.pages.some((p) => p.handle === "notre-projet") && (
                  <Link className="btn btn-light" href={L("/pages/notre-projet")}>
                    {s.readMore}
                  </Link>
                )}
              </div>
            </div>
          </div>
        </section>
      )}

      {quotes.length > 0 && (
        <section className="wrap section" aria-labelledby="reviews-title">
          <div className="section-head">
            <div>
              <p className="eyebrow">{tTexts[0]}</p>
              <h2 id="reviews-title" className="display display-m">
                {tTexts[1]}
              </h2>
            </div>
          </div>
          <div className="testimonials">
            {quotes.slice(0, 3).map((q, i) => (
              <figure key={i}>
                <blockquote>“{q.q}”</blockquote>
                <figcaption>{q.a}</figcaption>
              </figure>
            ))}
          </div>
        </section>
      )}

      {c.articles.length > 0 && (
        <section className="wrap section" style={{ paddingTop: 0 }} aria-labelledby="journal-title">
          <hr className="rule" style={{ marginBottom: "clamp(3rem,6vw,5rem)" }} />
          <div className="section-head">
            <div>
              <p className="eyebrow">{s.fromTheJournal}</p>
              <h2 id="journal-title" className="display display-l">
                {blog?.texts[0] ?? c.blogTitle ?? s.journal}
              </h2>
            </div>
            <Link className="link-arrow" href={L("/blogs/infos")}>
              {s.viewAll}
            </Link>
          </div>
          <div className="journal-grid">
            {c.articles.map((a) => (
              <Link key={a.handle} href={L(`/blogs/${a.blogHandle}/${a.handle}`)} className="journal-card">
                {a.image && (
                  <div className="media">
                    <img src={img(a.image, true)!} alt={a.image.alt ?? ""} loading="lazy" width={a.image.width ?? undefined} height={a.image.height ?? undefined} />
                  </div>
                )}
                <p className="eyebrow" style={{ color: "var(--muted)" }}>
                  {a.dateLabel}
                  {a.tags[0] ? ` · ${a.tags[0]}` : ""}
                </p>
                <h3 className="display">{a.title}</h3>
                <p className="muted" style={{ margin: 0 }}>
                  {a.excerpt}
                </p>
              </Link>
            ))}
          </div>
        </section>
      )}

      {c.pages.some((p) => p.handle === "sur-mesure") && (
        <section className="wrap section-tight">
          <div className="two-col" style={{ background: "var(--sand)", padding: "clamp(2rem,5vw,4.5rem)", alignItems: "center" }}>
            <h2 className="display display-l">
              <Accent text={c.pages.find((p) => p.handle === "sur-mesure")!.title} />
            </h2>
            <div style={{ display: "grid", gap: "1.5rem" }}>
              <p className="lede" style={{ margin: 0 }}>
                {c.pages.find((p) => p.handle === "sur-mesure")!.excerpt}
              </p>
              <div>
                <Link className="btn" href={L("/pages/sur-mesure")}>
                  {s.bespokeCta}
                </Link>
              </div>
            </div>
          </div>
        </section>
      )}
    </>
  );
}
