"use client";
import { formatPrice } from "@/lib/format";
import { t } from "@/lib/i18n";
import { ts } from "@/lib/i18n-shop";
import { money, type Cart } from "@/lib/medusa-client";

/** Subtotal / discount / delivery / total lines for a cart or an order. */
export default function CartTotals({
  cart,
  lang,
  country,
  shippingKnown,
}: {
  cart: Pick<Cart, "currency_code" | "item_total" | "discount_total" | "shipping_total" | "total" | "tax_total">;
  lang: string;
  country: string;
  shippingKnown: boolean;
}) {
  const s = t(lang);
  const shop = ts(lang);
  const fmt = (a: number) => formatPrice(money(a, cart.currency_code), lang, country);
  const total = shippingKnown ? cart.total : cart.total - (cart.shipping_total ?? 0);
  return (
    <dl className="totals">
      <div>
        <dt>{s.subtotal}</dt>
        <dd>{fmt(cart.item_total + (cart.discount_total ?? 0))}</dd>
      </div>
      {cart.discount_total > 0 && (
        <div>
          <dt>{shop.discount}</dt>
          <dd>−{fmt(cart.discount_total)}</dd>
        </div>
      )}
      <div>
        <dt>{shop.shipping}</dt>
        <dd>{shippingKnown ? (cart.shipping_total > 0 ? fmt(cart.shipping_total) : shop.free) : shop.shippingAtCheckout}</dd>
      </div>
      <div className="totals-grand">
        <dt>{shop.total}</dt>
        <dd>
          {fmt(total)}
          <small>{shop.taxesIncluded}</small>
        </dd>
      </div>
    </dl>
  );
}
