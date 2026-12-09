import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { alternates, getCatalog, href, storefronts } from "@/lib/catalog";
import { t } from "@/lib/i18n";
import { img } from "@/lib/view";

export const dynamicParams = false;

export function generateStaticParams() {
  return storefronts().flatMap((s) => [...new Set(getCatalog(s.id).articles.map((a) => a.blogHandle).concat("infos"))].map((blog) => ({ locale: s.id, blog })));
}

type P = { params: Promise<{ locale: string; blog: string }> };

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { locale, blog } = await params;
  const c = getCatalog(locale);
  return {
    title: c.blogTitle ?? t(c.storefront.lang).journal,
    alternates: { canonical: href(locale, `/blogs/${blog}`), languages: alternates(`/blogs/${blog}`) },
  };
}

export default async function Journal({ params }: P) {
  const { locale, blog } = await params;
  const c = getCatalog(locale);
  const s = t(c.storefront.lang);
  const articles = c.articles.filter((a) => a.blogHandle === blog);
  if (!articles.length && blog !== "infos") notFound();
  const L = (x: string) => href(locale, x);
  const [lead, ...rest] = articles;
  const intro = c.pages.find((p) => p.handle === "le-journal-des-sisters");
  const heading = c.home.sections.find((x) => x.type === "blog-posts")?.texts[0] ?? s.journal;

  return (
    <>
      <section className="wrap page-hero no-media">
        <div>
          <p className="eyebrow">{c.blogTitle ?? s.journal}</p>
          <h1 className="display display-xl" style={{ marginTop: "1rem" }}>
            {heading}
          </h1>
          {intro?.excerpt && (
            <p className="lede" style={{ marginTop: "1.5rem" }}>
              {intro.excerpt}
            </p>
          )}
        </div>
      </section>
      {lead && (
        <section className="wrap section-tight">
          <Link href={L(`/blogs/${blog}/${lead.handle}`)} className="two-col" style={{ textDecoration: "none", alignItems: "center" }}>
            {lead.image && (
              <div className="media arch" style={{ aspectRatio: "4/4.5" }}>
                <img src={img(lead.image)!} alt={lead.image.alt ?? ""} width={lead.image.width ?? undefined} height={lead.image.height ?? undefined} />
              </div>
            )}
            <div style={{ display: "grid", gap: "1.25rem" }}>
              <p className="eyebrow" style={{ color: "var(--muted)" }}>
                {lead.dateLabel}
                {lead.tags[0] ? ` · ${lead.tags[0]}` : ""}
              </p>
              <h2 className="display display-l">{lead.title}</h2>
              <p className="lede">{lead.excerpt}</p>
              <span className="link-arrow" style={{ justifySelf: "start" }}>
                {s.readMore}
              </span>
            </div>
          </Link>
        </section>
      )}
      {rest.length > 0 && (
        <section className="wrap section">
          <div className="journal-grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))" }}>
            {rest.map((a) => (
              <Link key={a.handle} href={L(`/blogs/${blog}/${a.handle}`)} className="journal-card">
                {a.image && (
                  <div className="media">
                    <img src={img(a.image, true)!} alt={a.image.alt ?? ""} loading="lazy" />
                  </div>
                )}
                <p className="eyebrow" style={{ color: "var(--muted)" }}>
                  {a.dateLabel}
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
    </>
  );
}
