"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { formatDate, formatPrice, localePath } from "@/lib/format";
import { t } from "@/lib/i18n";
import { ts } from "@/lib/i18n-shop";
import { getOrder, money, type Order } from "@/lib/medusa-client";
import { localImage } from "@/lib/medusa-config";
import CartTotals from "./CartTotals";

export function OrderDetails({ order, lang, country }: { order: Order; lang: string; country: string }) {
  const shop = ts(lang);
  const fmt = (a: number) => formatPrice(money(a, order.currency_code), lang, country);
  const a = order.shipping_address;
  return (
    <div className="two-col" style={{ alignItems: "start" }}>
      <ul className="mini-lines">
        {order.items.map((i) => (
          <li key={i.id}>
            {i.thumbnail ? <img src={localImage(i.thumbnail)!} alt="" width={56} /> : <span />}
            <span>
              {i.product_title ?? i.title}
              {i.variant_title && i.variant_title !== "Default" && i.variant_title !== (i.product_title ?? i.title) && <small>{i.variant_title}</small>}
              {i.quantity > 1 && <small>× {i.quantity}</small>}
            </span>
            <span>{fmt(i.subtotal ?? i.unit_price * i.quantity)}</span>
          </li>
        ))}
      </ul>
      <aside className="summary-box">
        <CartTotals cart={order} lang={lang} country={country} shippingKnown />
        {a && (
          <p className="step-summary">
            <strong>{shop.shipping}</strong>
            <br />
            {a.first_name} {a.last_name}
            <br />
            {a.address_1}
            {a.address_2 ? `, ${a.address_2}` : ""}
            <br />
            {a.postal_code} {a.city} · {a.country_code?.toUpperCase()}
            {order.shipping_methods?.[0] && (
              <>
                <br />
                {shop.shippingNames[order.shipping_methods[0].name] ?? order.shipping_methods[0].name}
              </>
            )}
          </p>
        )}
      </aside>
    </div>
  );
}

export default function OrderView({ id, locale, lang, country }: { id: string; locale: string; lang: string; country: string }) {
  const s = t(lang);
  const shop = ts(lang);
  const [order, setOrder] = useState<Order | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    try {
      const cached = sessionStorage.getItem(`tarakna-order-${id}`);
      if (cached) setOrder(JSON.parse(cached));
    } catch {
      /* ignore */
    }
    getOrder(id)
      .then(setOrder)
      .catch(() => setFailed(true));
  }, [id]);
  if (!order) return failed ? <p className="notice">{s.notFound}</p> : <p className="muted">{shop.loading}</p>;
  return (
    <div style={{ display: "grid", gap: "2rem" }}>
      <header>
        <p className="eyebrow">
          {shop.orderNumber(order.display_id)} · {formatDate(order.created_at, lang, country)}
        </p>
        <h1 className="display display-l">{shop.orderConfirmed}</h1>
        <p className="lede">{shop.confirmationSent(order.email)}</p>
      </header>
      <OrderDetails order={order} lang={lang} country={country} />
      <Link href={localePath(locale, "/collections/all")} className="link-arrow">
        {s.continueShopping}
      </Link>
    </div>
  );
}
