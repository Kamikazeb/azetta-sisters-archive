import Link from "next/link";
import type { Metadata } from "next";
import { getCatalog, href } from "@/lib/catalog";
import { t } from "@/lib/i18n";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  return { title: t(getCatalog(locale).storefront.lang).account, robots: { index: false } };
}

export default async function AccountPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const s = t(getCatalog(locale).storefront.lang);
  return (
    <section className="wrap section" style={{ minHeight: "50vh" }}>
      <h1 className="display display-l">{s.account}</h1>
      <p className="lede" style={{ marginTop: "1.5rem" }}>
        {s.accountInactive}
      </p>
      <Link className="btn" href={href(locale, "/")} style={{ marginTop: "1.5rem" }}>
        {s.backHome}
      </Link>
    </section>
  );
}
