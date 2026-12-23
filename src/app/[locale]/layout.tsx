import "@fontsource-variable/fraunces/full.css";
import "@fontsource-variable/fraunces/full-italic.css";
import "@fontsource-variable/manrope/index.css";
import "../globals.css";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata, Viewport } from "next";
import { BagProvider } from "@/components/Bag";
import Header, { type NavData } from "@/components/Header";
import NewsletterForm from "@/components/NewsletterForm";
import { getCatalog, href, isLocale, storefronts } from "@/lib/catalog";
import { findCollection, findProduct, getShop, productsInCollection } from "@/lib/shop";
import { t } from "@/lib/i18n";
import { img } from "@/lib/view";
import { Logo } from "@/components/Logo";
import AgentTools from "@/components/AgentTools";
import JsonLd from "@/components/JsonLd";
import { EMAIL, PHONE, PHONE_LABEL, SITE_URL } from "@/lib/site";
import { siteNodes } from "@/lib/structured-data";


/** Product data comes from the shop backend: refresh at least every 5 minutes. */
export const revalidate = 300;
export const dynamicParams = false;

export function generateStaticParams() {
  return storefronts().map((s) => ({ locale: s.id }));
}

export const viewport: Viewport = { themeColor: "#f5efe5", width: "device-width", initialScale: 1 };

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const c = getCatalog(locale);
  const shop = await getShop(locale);
  return {
    metadataBase: new URL(SITE_URL),
    title: { default: c.home.seoTitle ?? "Tarakna Sisters", template: "%s · Tarakna Sisters" },
    description: c.home.seoDescription ?? undefined,
    icons: {
      icon: [
        { url: "/favicon.svg", type: "image/svg+xml" },
        { url: "/favicon-32.png", sizes: "32x32", type: "image/png" },
        { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
      ],
      shortcut: "/favicon.ico",
      apple: "/apple-touch-icon.png",
    },
  };
}

const STORY = "notre-projet";
const BESPOKE = "sur-mesure";
const FAQ = "faq";
const CONTACT = "contact-1";

export default async function LocaleLayout({ children, params }: { children: React.ReactNode; params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const c = getCatalog(locale);
  const shop = await getShop(locale);
  const sf = c.storefront;
  const s = t(sf.lang);
  const has = (h: string) => c.pages.some((p) => p.handle === h);
  const lines = shop.collections.filter((x) => x.kind === "line" && x.productHandles.length);
  const announcement = c.home.sections.find((x) => x.type === "slideshow")?.texts[0] ?? s.handwoven;

  const nav: NavData = {
    locale,
    lang: sf.lang,
    currency: sf.currency,
    lines: lines.map((l) => ({ handle: l.handle, title: l.title, image: img(l.image, true), alt: l.image?.alt ?? l.title })),
    categories: shop.collections.filter((x) => x.handle === "tous-nos-tapis" || x.handle === "les-sisters-en-shineshine").map((x) => ({ handle: x.handle, title: x.title })),
    pages: {
      story: has(STORY) ? STORY : undefined,
      bespoke: has(BESPOKE) ? BESPOKE : undefined,
      faq: has(FAQ) ? FAQ : undefined,
      contact: has(CONTACT) ? CONTACT : undefined,
    },
    storefronts: storefronts().map((x) => ({ id: x.id, label: x.label, currency: x.currency, lang: x.lang })),
    announcement,
  };
  const L = (p: string) => href(locale, p);
  const pageTitle = (h: string) => c.pages.find((p) => p.handle === h)?.title;

  return (
    <html lang={sf.hreflang}>
      <body>
        <JsonLd data={siteNodes(c)} />
        <AgentTools locale={locale} currency={sf.currency} />
        <BagProvider currency={sf.currency} lang={sf.lang}>
          <Header nav={nav} />
          <main id="main" tabIndex={-1}>
            {children}
          </main>
          <footer className="site-footer">
            <div className="wrap">
              <div className="footer-grid">
                <div>
                  <h2>{s.newsletter}</h2>
                  <p style={{ maxWidth: "26rem", margin: 0 }}>{c.home.sections.find((x) => x.type === "image-with-text-block")?.texts[1] ?? s.handwoven}</p>
                  <NewsletterForm lang={sf.lang} emailLabel={s.email} note={s.newsletterNote} />
                </div>
                <nav aria-label={s.shop}>
                  <h2>{s.shop}</h2>
                  <ul>
                    <li>
                      <Link href={L("/collections/tous-nos-tapis")}>{s.rugs}</Link>
                    </li>
                    <li>
                      <Link href={L("/collections/nos-objets-decoration-et-mobilier")}>{s.decor}</Link>
                    </li>
                    <li>
                      <Link href={L("/collections/nos-zelliges")}>{s.zellige}</Link>
                    </li>
                    <li>
                      <Link href={L("/collections")}>{s.collections}</Link>
                    </li>
                    <li>
                      <Link href={L("/search")}>{s.search}</Link>
                    </li>
                  </ul>
                </nav>
                <nav aria-label="Tarakna Sisters">
                  <h2>Tarakna Sisters</h2>
                  <ul>
                    {has(STORY) && (
                      <li>
                        <Link href={L("/about")}>{s.about}</Link>
                      </li>
                    )}
                    {[BESPOKE, FAQ, CONTACT, "le-journal-des-sisters"].filter(has).map((h) => (
                      <li key={h}>
                        <Link href={L(`/pages/${h}`)}>{pageTitle(h)}</Link>
                      </li>
                    ))}
                    <li>
                      <Link href={L("/blogs/infos")}>{c.blogTitle ?? s.journal}</Link>
                    </li>
                    <li>
                      <a href={`mailto:${EMAIL}`}>{EMAIL}</a>
                    </li>
                    <li>
                      <a href={`tel:${PHONE}`}>{PHONE_LABEL}</a>
                    </li>
                  </ul>
                </nav>
                <nav aria-label={s.policies}>
                  <h2>{s.policies}</h2>
                  <ul>
                    {c.policies.map((p) => (
                      <li key={p.handle}>
                        <Link href={L(`/policies/${p.handle}`)}>{p.title}</Link>
                      </li>
                    ))}
                    {["cgv", "politique-de-confidentialite"].filter(has).map((h) => (
                      <li key={h}>
                        <Link href={L(`/pages/${h}`)}>{pageTitle(h)}</Link>
                      </li>
                    ))}
                  </ul>
                </nav>
              </div>
              <p className="footer-word">
                <Logo className="footer-logo" title="Tarakna Sisters" />
              </p>
              <div className="footer-base">
                <span>© Tarakna Sisters</span>
                <span>
                  {sf.label} · {sf.currency}
                </span>
              </div>
            </div>
          </footer>
        </BagProvider>
      </body>
    </html>
  );
}
