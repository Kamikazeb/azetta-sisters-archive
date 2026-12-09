import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { alternates, getCatalog, href, storefronts } from "@/lib/catalog";
import { t } from "@/lib/i18n";

export const dynamicParams = false;

export function generateStaticParams() {
  return storefronts().flatMap((s) => getCatalog(s.id).policies.map((p) => ({ locale: s.id, handle: p.handle })));
}

type P = { params: Promise<{ locale: string; handle: string }> };

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { locale, handle } = await params;
  const p = getCatalog(locale).policies.find((x) => x.handle === handle);
  if (!p) return {};
  return { title: p.title, alternates: { canonical: href(locale, `/policies/${handle}`), languages: alternates(`/policies/${handle}`) } };
}

export default async function PolicyPage({ params }: P) {
  const { locale, handle } = await params;
  const c = getCatalog(locale);
  const p = c.policies.find((x) => x.handle === handle);
  if (!p) notFound();
  const s = t(c.storefront.lang);
  return (
    <>
      <section className="wrap page-hero no-media">
        <div>
          <nav aria-label="Breadcrumb">
            <ol className="crumbs">
              <li>
                <Link href={href(locale, "/")}>Tarakna Sisters</Link>
              </li>
              <li>{s.policies}</li>
            </ol>
          </nav>
          <h1 className="display display-l">{p.title}</h1>
        </div>
      </section>
      <div className="wrap" style={{ paddingBottom: "clamp(3rem,6vw,6rem)", display: "grid", gridTemplateColumns: "minmax(0,1fr)", gap: "2rem" }}>
        <div className="prose" dangerouslySetInnerHTML={{ __html: p.bodyHtml }} />
        <nav aria-label={s.policies}>
          <ul className="chips" style={{ listStyle: "none", padding: 0 }}>
            {c.policies
              .filter((x) => x.handle !== handle)
              .map((x) => (
                <li key={x.handle}>
                  <Link className="chip" href={href(locale, `/policies/${x.handle}`)}>
                    {x.title}
                  </Link>
                </li>
              ))}
          </ul>
        </nav>
      </div>
    </>
  );
}
