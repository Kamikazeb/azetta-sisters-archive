import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import JsonLd from "@/components/JsonLd";
import ProductCard from "@/components/ProductCard";
import { alternates, getCatalog, href, storefronts } from "@/lib/catalog";
import { findCollection, findProduct, getShop, productsInCollection } from "@/lib/shop";
import { t } from "@/lib/i18n";
import { absolute } from "@/lib/site";
import { breadcrumbs, ORGANIZATION_ID, pageNode } from "@/lib/structured-data";
import { img, toCard } from "@/lib/view";

export const dynamicParams = false;

export function generateStaticParams() {
  return storefronts().flatMap((s) => getCatalog(s.id).articles.map((a) => ({ locale: s.id, blog: a.blogHandle, article: a.handle })));
}

type P = { params: Promise<{ locale: string; blog: string; article: string }> };
const find = (locale: string, blog: string, h: string) => getCatalog(locale).articles.find((a) => a.blogHandle === blog && a.handle === h);

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { locale, blog, article } = await params;
  const a = find(locale, blog, article);
  if (!a) return {};
  return {
    title: a.title,
    description: a.seoDescription ?? a.excerpt,
    alternates: { canonical: href(locale, `/blogs/${blog}/${article}`), languages: alternates(`/blogs/${blog}/${article}`) },
    openGraph: { type: "article", images: a.image ? [img(a.image)!] : undefined, publishedTime: a.publishedAt ?? undefined },
  };
}

export default async function ArticlePage({ params }: P) {
  const { locale, blog, article } = await params;
  const c = getCatalog(locale);
  const shop = await getShop(locale);
  const a = find(locale, blog, article);
  if (!a) notFound();
  const s = t(c.storefront.lang);
  const sf = c.storefront;
  const L = (x: string) => href(locale, x);
  const others = c.articles.filter((x) => x.handle !== a.handle);
  // Products linked from the article body, shown as "shop the story".
  const linked = [...a.bodyHtml.matchAll(/\/products\/([\w-]+)/g)].map((m) => m[1]);
  const shopTheStory = [...new Set(linked)].map((h) => shop.products.find((p) => p.handle === h)).filter(Boolean).slice(0, 4);

  return (
    <article>
      <JsonLd
        data={[
          pageNode(c, "BlogPosting", a.title, `/blogs/${blog}/${article}`, {
            headline: a.title,
            description: a.seoDescription ?? a.excerpt,
            image: a.image ? absolute(img(a.image)!) : undefined,
            datePublished: a.publishedAt ?? undefined,
            author: { "@id": ORGANIZATION_ID },
            publisher: { "@id": ORGANIZATION_ID },
          }),
          breadcrumbs(c, [[c.blogTitle ?? s.journal, `/blogs/${blog}`], [a.title, `/blogs/${blog}/${article}`]]),
        ]}
      />
      <header className="wrap" style={{ paddingBlock: "clamp(2.5rem,6vw,5rem) clamp(2rem,4vw,3rem)", textAlign: "center" }}>
        <nav aria-label="Breadcrumb">
          <ol className="crumbs" style={{ justifyContent: "center" }}>
            <li>
              <Link href={L("/")}>Tarakna Sisters</Link>
            </li>
            <li>
              <Link href={L(`/blogs/${blog}`)}>{c.blogTitle ?? s.journal}</Link>
            </li>
          </ol>
        </nav>
        <p className="eyebrow">
          {a.publishedAt ? <time dateTime={a.publishedAt}>{a.dateLabel}</time> : a.dateLabel}
          {a.tags.length ? ` · ${a.tags.join(", ")}` : ""}
        </p>
        <h1 className="display display-l" style={{ maxWidth: "20ch", margin: "1.25rem auto 0" }}>
          {a.title}
        </h1>
        {a.author && <p className="muted">{a.author}</p>}
      </header>
      {a.image && (
        <div className="wrap">
          <div className="media article-hero">
            <img src={img(a.image)!} alt={a.image.alt ?? ""} width={a.image.width ?? undefined} height={a.image.height ?? undefined} fetchPriority="high" />
          </div>
        </div>
      )}
      <div className="wrap">
        <div className="prose prose-center" dangerouslySetInnerHTML={{ __html: a.bodyHtml }} />
      </div>
      {shopTheStory.length > 0 && (
        <section className="wrap section" aria-label={s.products}>
          <div className="grid">
            {shopTheStory.map((p) => (
              <ProductCard key={p!.handle} p={toCard(p!)} locale={locale} lang={sf.lang} country={sf.country} />
            ))}
          </div>
        </section>
      )}
      {others.length > 0 && (
        <section className="wrap section" aria-labelledby="more-title">
          <hr className="rule" style={{ marginBottom: "clamp(2.5rem,5vw,4rem)" }} />
          <h2 id="more-title" className="display display-m" style={{ marginBottom: "2rem" }}>
            {s.fromTheJournal}
          </h2>
          <div className="journal-grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))" }}>
            {others.map((o) => (
              <Link key={o.handle} href={L(`/blogs/${o.blogHandle}/${o.handle}`)} className="journal-card">
                {o.image && (
                  <div className="media">
                    <img src={img(o.image, true)!} alt={o.image.alt ?? ""} loading="lazy" />
                  </div>
                )}
                <h3 className="display">{o.title}</h3>
              </Link>
            ))}
          </div>
        </section>
      )}
    </article>
  );
}
