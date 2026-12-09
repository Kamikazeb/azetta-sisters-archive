import type { Metadata } from "next";
import Checkout from "@/components/Checkout";
import { getCatalog, href } from "@/lib/catalog";
import { ts } from "@/lib/i18n-shop";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  return { title: ts(getCatalog(locale).storefront.lang).checkoutTitle, robots: { index: false } };
}

export default async function CheckoutPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const c = getCatalog(locale);
  const sf = c.storefront;
  const terms = c.policies.find((p) => p.handle === "terms-of-sale") ? href(locale, "/policies/terms-of-sale") : href(locale, "/pages/cgv");
  return (
    <section className="wrap section-tight" style={{ minHeight: "60vh" }}>
      <h1 className="display display-l" style={{ marginBottom: "2rem" }}>
        {ts(sf.lang).checkoutTitle}
      </h1>
      <Checkout locale={locale} lang={sf.lang} country={sf.country} termsHref={terms} />
    </section>
  );
}
