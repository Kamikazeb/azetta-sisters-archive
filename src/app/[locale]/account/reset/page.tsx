import type { Metadata } from "next";
import { ResetPassword } from "@/components/AccountView";
import { getCatalog, href } from "@/lib/catalog";
import { ts } from "@/lib/i18n-shop";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  return { title: ts(getCatalog(locale).storefront.lang).newPassword, robots: { index: false } };
}

export default async function ResetPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const sf = getCatalog(locale).storefront;
  return (
    <section className="wrap section-tight" style={{ minHeight: "50vh" }}>
      <h1 className="display display-l" style={{ marginBottom: "2rem" }}>
        {ts(sf.lang).newPassword}
      </h1>
      <ResetPassword lang={sf.lang} accountHref={href(locale, "/account")} />
    </section>
  );
}
