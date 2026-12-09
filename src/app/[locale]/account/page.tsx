import type { Metadata } from "next";
import AccountView from "@/components/AccountView";
import { getCatalog } from "@/lib/catalog";
import { t } from "@/lib/i18n";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  return { title: t(getCatalog(locale).storefront.lang).account, robots: { index: false } };
}

export default async function AccountPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const sf = getCatalog(locale).storefront;
  return (
    <section className="wrap section-tight" style={{ minHeight: "60vh" }}>
      <h1 className="display display-l" style={{ marginBottom: "2rem" }}>
        {t(sf.lang).account}
      </h1>
      <AccountView lang={sf.lang} country={sf.country} />
    </section>
  );
}
