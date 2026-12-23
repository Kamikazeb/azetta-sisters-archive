import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import ContactForm from "@/components/ContactForm";
import JsonLd from "@/components/JsonLd";
import { alternates, getCatalog, href, storefronts } from "@/lib/catalog";
import { t } from "@/lib/i18n";
import { breadcrumbs, ORGANIZATION_ID, pageNode, questions } from "@/lib/structured-data";
import { img } from "@/lib/view";

export const dynamicParams = false;

export function generateStaticParams() {
  return storefronts().flatMap((s) => getCatalog(s.id).pages.map((p) => ({ locale: s.id, handle: p.handle })));
}

type P = { params: Promise<{ locale: string; handle: string }> };
const getPage = (locale: string, handle: string) => getCatalog(locale).pages.find((p) => p.handle === handle);

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { locale, handle } = await params;
  const p = getPage(locale, handle);
  if (!p) return {};
  return {
    title: p.title,
    description: p.seoDescription ?? p.excerpt,
    alternates: { canonical: href(locale, `/pages/${handle}`), languages: alternates(`/pages/${handle}`) },
  };
}

const PAGE_TYPES: Record<string, string> = { faq: "FAQPage", "contact-1": "ContactPage", "notre-projet": "AboutPage" };

/** Pages whose source copy is the brand story get the editorial hero with photography. */
const STORY_PAGES = new Set(["notre-projet", "sur-mesure", "le-journal-des-sisters", "decouvrir-lart-du-zouak"]);

export default async function ContentPageRoute({ params }: P) {
  const { locale, handle } = await params;
  const c = getCatalog(locale);
  const p = getPage(locale, handle);
  if (!p) notFound();
  const s = t(c.storefront.lang);
  const L = (x: string) => href(locale, x);
  const email = (p.bodyHtml.match(/mailto:([^"]+)/)?.[1] ?? c.pages.map((x) => x.bodyHtml.match(/mailto:([^"]+)/)?.[1]).find(Boolean)) || undefined;
  // Editorial pages borrow a story photograph from the source homepage when the page itself has none.
  const heroImage = p.image ?? (STORY_PAGES.has(handle) ? c.home.sections.find((x) => x.type === "image-with-text-block")?.image ?? null : null);
  const isStory = STORY_PAGES.has(handle);

  return (
    <>
      <JsonLd
        data={[
          pageNode(c, PAGE_TYPES[handle] ?? "WebPage", p.title, `/pages/${handle}`, {
            description: p.seoDescription ?? (p.excerpt || undefined),
            mainEntity: handle === "faq" ? questions(p.bodyHtml) : PAGE_TYPES[handle] ? { "@id": ORGANIZATION_ID } : undefined,
          }),
          breadcrumbs(c, [[p.title, `/pages/${handle}`]]),
        ]}
      />
      <section className={`wrap page-hero${isStory && heroImage ? "" : " no-media"}`}>
        <div>
          <nav aria-label="Breadcrumb">
            <ol className="crumbs">
              <li>
                <Link href={L("/")}>Tarakna Sisters</Link>
              </li>
              <li aria-current="page">{p.title}</li>
            </ol>
          </nav>
          <h1 className={`display ${isStory ? "display-xl" : "display-l"}`}>{p.title}</h1>
        </div>
        {isStory && heroImage && (
          <div className="media">
            <img src={img(heroImage)!} alt={heroImage.alt ?? ""} width={heroImage.width ?? undefined} height={heroImage.height ?? undefined} />
          </div>
        )}
      </section>
      <div className="wrap" style={{ paddingBottom: "clamp(3rem,6vw,6rem)" }}>
        <div className={p.hasForm && p.formFields.length > 1 ? "two-col" : undefined}>
          {p.bodyHtml && <div className="prose" dangerouslySetInnerHTML={{ __html: p.bodyHtml }} />}
          {p.hasForm && p.formFields.length > 1 && <ContactForm fields={p.formFields} kind={p.handle === "sur-mesure" ? "bespoke" : "contact"} lang={c.storefront.lang} send={s.send} email={email} inactiveNote={s.formInactive} />}
        </div>
      </div>
    </>
  );
}
