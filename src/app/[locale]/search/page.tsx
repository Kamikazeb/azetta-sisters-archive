import { Suspense } from "react";
import type { Metadata } from "next";
import SearchView from "@/components/SearchView";
import { getCatalog, href } from "@/lib/catalog";
import { t } from "@/lib/i18n";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  return { title: t(getCatalog(locale).storefront.lang).search, robots: { index: false }, alternates: { canonical: href(locale, "/search") } };
}

export default async function SearchPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const sf = getCatalog(locale).storefront;
  const s = t(sf.lang);
  return (
    <section className="wrap section-tight" style={{ minHeight: "60vh" }}>
      <h1 className="eyebrow" style={{ marginBottom: "1.5rem" }}>
        {s.search}
      </h1>
      <Suspense fallback={null}>
        <SearchView locale={locale} lang={sf.lang} country={sf.country} currency={sf.currency} />
      </Suspense>
    </section>
  );
}
