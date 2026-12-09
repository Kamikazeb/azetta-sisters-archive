"use client";
import { useMemo, useState } from "react";
import { formatPrice } from "@/lib/format";
import { t } from "@/lib/i18n";
import type { ProductOption, Variant } from "@/lib/types";
import { ts } from "@/lib/i18n-shop";
import { useBag } from "./Bag";

type Props = {
  locale: string;
  lang: string;
  country: string;
  handle: string;
  title: string;
  image: string | null;
  options: ProductOption[];
  variants: Variant[];
  specs: { label: string; value: string }[];
  snapshot: string;
  /** Data comes from the shop backend (orders possible), not the imported snapshot. */
  live: boolean;
};

export default function ProductBuy(p: Props) {
  const s = t(p.lang);
  const shop = ts(p.lang);
  const bag = useBag();
  const canBuy = p.live && bag.live;
  const [adding, setAdding] = useState(false);
  const first = p.variants.find((v) => v.available !== false) ?? p.variants[0];
  const [sel, setSel] = useState<string[]>(first?.options ?? []);
  const variant = useMemo(() => p.variants.find((v) => v.options.every((o, i) => o === sel[i])) ?? (p.variants.length === 1 ? p.variants[0] : undefined), [sel, p.variants]);

  const choose = (i: number, value: string) => {
    const next = [...sel];
    next[i] = value;
    setSel(next);
    const v = p.variants.find((x) => x.options.every((o, j) => o === next[j]));
    if (v?.imageIndex !== null && v?.imageIndex !== undefined) window.dispatchEvent(new CustomEvent("tarakna:variant-image", { detail: v.imageIndex }));
  };
  // Is a value reachable given the other current selections?
  const exists = (i: number, value: string) => p.variants.some((v) => v.options[i] === value && v.options.every((o, j) => j === i || o === sel[j]));

  const stock = variant?.available === true ? ["", s.available] : variant?.available === false ? ["out", s.soldOut] : ["unknown", s.availabilityUnknown];
  const dims = variant?.dimensions ? `${variant.dimensions.widthCm} × ${variant.dimensions.lengthCm} cm` : null;

  return (
    <div style={{ display: "grid", gap: "1.5rem" }}>
      <div className="pdp-price" aria-live="polite">
        {variant?.price ? <span>{formatPrice(variant.price, p.lang, p.country)}</span> : <span className="muted">—</span>}
        {variant?.compareAtPrice && <s>{formatPrice(variant.compareAtPrice, p.lang, p.country)}</s>}
        <span className={`stock ${stock[0]}`} style={{ fontFamily: "var(--font-text)" }}>
          {stock[1]}
        </span>
      </div>

      {p.options
        .filter((o) => o.values.length > 0)
        .map((o, i) => (
          <fieldset className="option-group" key={o.name}>
            <legend>
              {o.name}
              <span>{sel[i]}</span>
            </legend>
            <div className="swatches">
              {o.values.map((v) => (
                <label className="swatch" key={v}>
                  <input type="radio" name={`opt-${i}`} value={v} checked={sel[i] === v} onChange={() => choose(i, v)} disabled={!exists(i, v)} />
                  <span>{v}</span>
                </label>
              ))}
            </div>
          </fieldset>
        ))}

      <div style={{ display: "grid", gap: "0.75rem" }}>
        <button
          type="button"
          className="btn"
          disabled={!variant || variant.available === false || !canBuy || adding}
          aria-busy={adding}
          onClick={async () => {
            if (!variant || !canBuy) return;
            setAdding(true);
            const ok = await bag.add(String(variant.id));
            setAdding(false);
            bag.showToast(ok ? s.addedToBag : shop.shopUnavailable);
          }}
        >
          {variant?.available === false ? s.soldOut : adding ? shop.loading : s.addToBag}
        </button>
        {!canBuy && (
          <p className="notice" style={{ margin: 0 }}>
            {shop.shopUnavailable}
          </p>
        )}
      </div>

      <dl className="specs">
        {dims && (
          <>
            <dt>{s.dimensions}</dt>
            <dd>{dims}</dd>
          </>
        )}
        {p.specs.map((x) => (
          <div key={x.label} style={{ display: "contents" }}>
            <dt>{x.label}</dt>
            <dd>{x.value}</dd>
          </div>
        ))}
        {variant?.sku && (
          <>
            <dt>{s.sku}</dt>
            <dd>{variant.sku}</dd>
          </>
        )}
      </dl>
      {!p.live && (
        <p className="muted" style={{ fontSize: "0.78rem", margin: 0 }}>
          {p.snapshot}
        </p>
      )}
    </div>
  );
}
