import type { Metadata } from "next";
import OrderView from "@/components/OrderView";
import { getCatalog } from "@/lib/catalog";
import { ts } from "@/lib/i18n-shop";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  return { title: ts(getCatalog(locale).storefront.lang).orderConfirmed, robots: { index: false } };
}

export default async function OrderPage({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale, id } = await params;
  const sf = getCatalog(locale).storefront;
  return (
    <section className="wrap section-tight" style={{ minHeight: "60vh" }}>
      <OrderView id={id} locale={locale} lang={sf.lang} country={sf.country} />
    </section>
  );
}
