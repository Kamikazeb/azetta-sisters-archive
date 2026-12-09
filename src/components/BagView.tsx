"use client";
import Link from "next/link";
import { useState } from "react";
import { formatPrice, localePath } from "@/lib/format";
import { t } from "@/lib/i18n";
import { ts } from "@/lib/i18n-shop";
import { money } from "@/lib/medusa-client";
import { localImage } from "@/lib/medusa-config";
import { useBag } from "./Bag";
import CartTotals from "./CartTotals";

export default function BagView({ locale, lang, country, currency }: { locale: string; lang: string; country: string; currency: string }) {
  const s = t(lang);
  const shop = ts(lang);
  const { cart, ready, busy, live, setQty, remove, applyPromo, removePromo } = useBag();
  const [code, setCode] = useState("");
  const [promoError, setPromoError] = useState<string | null>(null);
  const items = cart?.items ?? [];
  const cur = cart?.currency_code ?? currency;
  const fmt = (a: number) => formatPrice(money(a, cur), lang, country);

  if (!live) return <p className="notice">{shop.shopUnavailable}</p>;
  if (!ready) return <p className="muted">{shop.loading}</p>;

  return (
    <div className="two-col" style={{ alignItems: "start" }} aria-busy={busy}>
      <div>
        {items.length === 0 ? (
          <>
            <p className="display-s">{s.bagEmpty}</p>
            <Link href={localePath(locale, "/collections/all")} className="link-arrow">
              {s.continueShopping}
            </Link>
          </>
        ) : (
          <ul style={{ listStyle: "none", padding: 0, margin: 0 }}>
            {items.map((i) => (
              <li key={i.id} className="bag-line">
                {i.thumbnail ? <img src={localImage(i.thumbnail)!} alt="" width={72} /> : <span />}
                <div>
                  <Link href={localePath(locale, `/products/${i.product_handle}`)} className="display-s" style={{ textDecoration: "none" }}>
                    {i.product_title ?? i.title}
                  </Link>
                  {i.variant_title && i.variant_title !== "Default" && i.variant_title !== (i.product_title ?? i.title) && (
                    <div className="muted" style={{ fontSize: "0.88rem" }}>
                      {i.variant_title}
                    </div>
                  )}
                  <div className="qty" role="group" aria-label={shop.quantity}>
                    <button type="button" onClick={() => setQty(i.id, i.quantity - 1)} disabled={busy} aria-label={shop.decrease}>
                      −
                    </button>
                    <span aria-live="polite">{i.quantity}</span>
                    <button type="button" onClick={() => setQty(i.id, i.quantity + 1)} disabled={busy} aria-label={shop.increase}>
                      +
                    </button>
                    <button type="button" onClick={() => remove(i.id)} className="text-button" disabled={busy}>
                      {s.remove}
                    </button>
                  </div>
                </div>
                <div>{fmt(i.subtotal ?? i.unit_price * i.quantity)}</div>
              </li>
            ))}
          </ul>
        )}
      </div>
      {items.length > 0 && cart && (
        <aside className="summary-box">
          <form
            className="promo"
            onSubmit={async (e) => {
              e.preventDefault();
              if (!code.trim()) return;
              const err = await applyPromo(code);
              setPromoError(err ? shop.promoInvalid : null);
              if (!err) setCode("");
            }}
          >
            <label htmlFor="promo">{shop.promoCode}</label>
            <div>
              <input id="promo" value={code} onChange={(e) => setCode(e.target.value)} autoComplete="off" aria-invalid={!!promoError} aria-describedby={promoError ? "promo-error" : undefined} />
              <button type="submit" className="btn btn-ghost" disabled={busy || !code.trim()}>
                {shop.apply}
              </button>
            </div>
            {promoError && (
              <p id="promo-error" className="field-error" role="alert">
                {promoError}
              </p>
            )}
          </form>
          {cart.promotions
            .filter((p) => p.code)
            .map((p) => (
              <p key={p.id} className="chip-line">
                <span>{p.code}</span>
                <button type="button" className="text-button" onClick={() => removePromo(p.code!)}>
                  {shop.removeCode}
                </button>
              </p>
            ))}
          <CartTotals cart={cart} lang={lang} country={country} shippingKnown={false} />
          <Link href={localePath(locale, "/checkout")} className="btn" aria-disabled={busy}>
            {s.checkout}
          </Link>
          <Link href={localePath(locale, "/collections/all")} className="link-arrow" style={{ justifySelf: "start" }}>
            {s.continueShopping}
          </Link>
        </aside>
      )}
    </div>
  );
}
