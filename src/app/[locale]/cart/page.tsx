import type { Metadata } from "next";
import BagView from "@/components/BagView";
import { getCatalog } from "@/lib/catalog";
import { t } from "@/lib/i18n";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  return { title: t(getCatalog(locale).storefront.lang).bag, robots: { index: false } };
}

export default async function CartPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const sf = getCatalog(locale).storefront;
  return (
    <section className="wrap section-tight" style={{ minHeight: "55vh" }}>
      <h1 className="display display-l" style={{ marginBottom: "2rem" }}>
        {t(sf.lang).bag}
      </h1>
      <BagView locale={locale} lang={sf.lang} country={sf.country} currency={sf.currency} />
    </section>
  );
}
