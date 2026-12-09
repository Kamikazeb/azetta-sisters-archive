import Link from "next/link";
import { formatPrice, localePath } from "@/lib/format";
import { t } from "@/lib/i18n";

export type CardProduct = {
  handle: string;
  title: string;
  image: { src: string; alt: string; w: number | null; h: number | null } | null;
  image2: { src: string; alt: string } | null;
  priceMin: { amount: number; currency: string } | null;
  priceVaries: boolean;
  available: boolean | null;
  kind: string;
};

export default function ProductCard({ p, locale, lang, country, priority = false }: { p: CardProduct; locale: string; lang: string; country: string; priority?: boolean }) {
  const s = t(lang);
  return (
    <Link href={localePath(locale, `/products/${p.handle}`)} className="card">
      <div className="media">
        {p.image ? (
          <img src={p.image.src} alt={p.image.alt} width={p.image.w ?? undefined} height={p.image.h ?? undefined} loading={priority ? "eager" : "lazy"} decoding="async" />
        ) : (
          <div style={{ width: "100%", height: "100%" }} aria-hidden="true" />
        )}
        {p.image2 && <img className="alt-img" src={p.image2.src} alt="" loading="lazy" decoding="async" aria-hidden="true" />}
        {p.available === false && <span className="card-tag">{s.soldOut}</span>}
      </div>
      <div>
        <div className="card-title">{p.title}</div>
        <div className="card-meta">
          <span>
            {p.priceVaries && <span className="price-from">{s.from}</span>}
            {formatPrice(p.priceMin, lang, country)}
          </span>
          <span className="muted">{s.kinds[p.kind] ?? ""}</span>
        </div>
      </div>
    </Link>
  );
}
