"use client";
import Link from "next/link";
import { formatPrice, localePath } from "@/lib/format";
import { t } from "@/lib/i18n";
import { useBag } from "./Bag";

export default function BagView({ locale, lang, country, currency }: { locale: string; lang: string; country: string; currency: string }) {
  const s = t(lang);
  const { items, remove } = useBag();
  // Prices are per storefront; only lines added in this storefront's currency are summed.
  const lines = items.filter((i) => !i.price || i.price.currency === currency);
  const other = items.length - lines.length;
  const subtotal = lines.reduce((a, b) => a + (b.price?.amount ?? 0) * b.qty, 0);
  return (
    <div className="two-col" style={{ alignItems: "start" }}>
      <div>
        {items.length === 0 ? (
          <p className="display-s">{s.bagEmpty}</p>
        ) : (
          <ul style={{ listStyle: "none", padding: 0, margin: 0 }}>
            {items.map((i) => (
              <li key={i.key} className="bag-line">
                {i.image ? <img src={i.image} alt="" width={72} /> : <span />}
                <div>
                  <Link href={localePath(i.locale, `/products/${i.handle}`)} className="display-s" style={{ textDecoration: "none" }}>
                    {i.title}
                  </Link>
                  <div className="muted" style={{ fontSize: "0.88rem" }}>
                    {i.variantTitle} {i.qty > 1 ? `× ${i.qty}` : ""}
                  </div>
                  <button type="button" onClick={() => remove(i.key)} className="link-arrow" style={{ background: "none", border: 0, borderBottom: "1px solid", marginTop: "0.5rem", cursor: "pointer", fontSize: "0.7rem" }}>
                    {s.remove}
                  </button>
                </div>
                <div>{formatPrice(i.price ? { ...i.price, amount: i.price.amount * i.qty } : null, lang, country)}</div>
              </li>
            ))}
          </ul>
        )}
      </div>
      <aside style={{ background: "var(--paper)", padding: "clamp(1.5rem,3vw,2.5rem)", display: "grid", gap: "1.25rem" }}>
        <div style={{ display: "flex", justifyContent: "space-between" }} className="display-s">
          <span>{s.subtotal}</span>
          <span>{formatPrice({ amount: subtotal, currency }, lang, country)}</span>
        </div>
        {other > 0 && <p className="muted" style={{ margin: 0, fontSize: "0.85rem" }}>+ {other} × (≠ {currency})</p>}
        <button type="button" className="btn" disabled aria-describedby="checkout-note">
          {s.checkout}
        </button>
        <p id="checkout-note" className="notice" style={{ margin: 0 }}>
          {s.commerceInactive}
        </p>
        <Link href={localePath(locale, "/collections/all")} className="link-arrow" style={{ justifySelf: "start" }}>
          {s.continueShopping}
        </Link>
      </aside>
    </div>
  );
}
