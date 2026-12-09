"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { formatPrice, localePath } from "@/lib/format";
import { t } from "@/lib/i18n";
import { ts } from "@/lib/i18n-shop";
import { cartApi, customerApi, getToken, money, type Address, type Cart, type ShippingOption } from "@/lib/medusa-client";
import { PAYPAL_CLIENT_ID, localImage } from "@/lib/medusa-config";
import { useBag } from "./Bag";
import CartTotals from "./CartTotals";

const PAYPAL = "pp_paypal_paypal";
const PAYPAL_INTENT = process.env.NEXT_PUBLIC_PAYPAL_INTENT === "authorize" ? "authorize" : "capture";

type PayPalButtons = { render: (el: HTMLElement) => Promise<void>; close?: () => void; isEligible?: () => boolean };
declare global {
  interface Window {
    paypal?: { Buttons: (opts: Record<string, unknown>) => PayPalButtons };
  }
}

const PAYPAL_LOCALES: Record<string, string> = { fr: "fr_FR", en: "en_GB", de: "de_DE", es: "es_ES", it: "it_IT", nl: "nl_NL", pl: "pl_PL", sv: "sv_SE", da: "da_DK" };

function loadPayPal(currency: string, lang: string, country: string): Promise<void> {
  const src = `https://www.paypal.com/sdk/js?client-id=${encodeURIComponent(PAYPAL_CLIENT_ID)}&currency=${currency.toUpperCase()}&intent=${PAYPAL_INTENT}&components=buttons&locale=${PAYPAL_LOCALES[lang] ?? "en_GB"}&buyer-country=${country}`;
  const existing = document.querySelector<HTMLScriptElement>("script[data-paypal-sdk]");
  if (existing && existing.src === src && window.paypal) return Promise.resolve();
  existing?.remove();
  delete window.paypal;
  return new Promise((resolve, reject) => {
    const el = document.createElement("script");
    el.src = src;
    el.dataset.paypalSdk = "1";
    el.onload = () => resolve();
    el.onerror = () => reject(new Error("PayPal SDK failed to load"));
    document.head.appendChild(el);
  });
}

type Step = "address" | "shipping" | "payment";

export default function Checkout({ locale, lang, country, termsHref }: { locale: string; lang: string; country: string; termsHref: string }) {
  const s = t(lang);
  const shop = ts(lang);
  const router = useRouter();
  const { cart, ready, live, setCart } = useBag();
  const [step, setStep] = useState<Step>("address");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [options, setOptions] = useState<ShippingOption[] | null>(null);
  const [providers, setProviders] = useState<string[] | null>(null);
  const [paying, setPaying] = useState(false);
  const buttonsRef = useRef<HTMLDivElement>(null);
  const cartRef = useRef<Cart | null>(cart);
  cartRef.current = cart;

  const regionNames = useMemo(() => {
    try {
      return new Intl.DisplayNames([lang], { type: "region" });
    } catch {
      return null;
    }
  }, [lang]);
  const countries = useMemo(
    () =>
      (cart?.region?.countries ?? [])
        .map((c) => ({ code: c.iso_2, name: regionNames?.of(c.iso_2.toUpperCase()) ?? c.display_name }))
        .sort((a, b) => a.name.localeCompare(b.name, lang)),
    [cart?.region?.countries, regionNames, lang],
  );

  // Prefill from the customer account, if signed in.
  const [form, setForm] = useState<Address & { email: string }>({ email: "", country_code: country.toLowerCase() });
  useEffect(() => {
    if (!cart) return;
    setForm((f) => ({
      ...f,
      ...(cart.shipping_address ?? {}),
      email: cart.email ?? f.email,
      country_code: cart.shipping_address?.country_code ?? (countries.some((c) => c.code === f.country_code) ? f.country_code : countries[0]?.code ?? f.country_code),
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cart?.id, countries.length]);
  useEffect(() => {
    if (!getToken()) return;
    customerApi
      .me()
      .then((c) => setForm((f) => ({ ...f, email: f.email || c.email, first_name: f.first_name || c.first_name, last_name: f.last_name || c.last_name, phone: f.phone || c.phone })))
      .catch(() => {});
  }, []);

  const goShipping = useCallback(async (c: Cart) => {
    setOptions(null);
    const opts = await cartApi.shippingOptions(c.id);
    setOptions(opts);
    setStep("shipping");
    if (opts.length === 1) {
      const next = await cartApi.setShipping(c.id, opts[0].id);
      setCart(next);
    }
  }, [setCart]);

  const submitAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cart) return;
    setBusy(true);
    setError(null);
    try {
      const { email, ...addr } = form;
      const address: Address = {
        first_name: addr.first_name,
        last_name: addr.last_name,
        company: addr.company || undefined,
        address_1: addr.address_1,
        address_2: addr.address_2 || undefined,
        postal_code: addr.postal_code,
        city: addr.city,
        province: addr.province || undefined,
        country_code: addr.country_code,
        phone: addr.phone || undefined,
      };
      const next = await cartApi.update(cart.id, { email, shipping_address: address, billing_address: address });
      setCart(next);
      await goShipping(next);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const chooseShipping = async (id: string) => {
    if (!cart) return;
    setBusy(true);
    try {
      setCart(await cartApi.setShipping(cart.id, id));
    } finally {
      setBusy(false);
    }
  };

  const goPayment = async () => {
    if (!cart) return;
    setStep("payment");
    setError(null);
    try {
      const list = await cartApi.paymentProviders(cart.region_id);
      setProviders(list.map((p) => p.id));
    } catch {
      setProviders([]);
    }
  };

  // Render PayPal buttons once on the payment step.
  useEffect(() => {
    if (step !== "payment" || !providers?.includes(PAYPAL) || !PAYPAL_CLIENT_ID || !cart || !buttonsRef.current) return;
    let buttons: PayPalButtons | null = null;
    let cancelled = false;
    const el = buttonsRef.current;
    loadPayPal(cart.currency_code, lang, country)
      .then(() => {
        if (cancelled || !window.paypal) return;
        buttons = window.paypal.Buttons({
          style: { layout: "vertical", shape: "rect", color: "black", label: "pay", tagline: false },
          // A fresh PayPal order per click, for the cart's current amount.
          createOrder: async () => {
            setError(null);
            const fresh = await cartApi.get(cartRef.current!.id);
            const session = await cartApi.startPayment(fresh, PAYPAL);
            const id = (session.data.paypal_order_id ?? session.data.id) as string | undefined;
            if (!id) throw new Error("No PayPal order");
            return id;
          },
          onApprove: async () => {
            setPaying(true);
            try {
              const res = await cartApi.complete(cartRef.current!.id);
              if (res.type === "order") {
                try {
                  sessionStorage.setItem(`tarakna-order-${res.order.id}`, JSON.stringify(res.order));
                } catch {
                  /* ignore */
                }
                setCart(null);
                router.push(localePath(locale, `/order/${res.order.id}`));
                return;
              }
              setError(shop.paymentFailed);
            } catch {
              setError(shop.paymentFailed);
            }
            setPaying(false);
          },
          onCancel: () => setPaying(false),
          onError: () => {
            setPaying(false);
            setError(shop.paymentFailed);
          },
        });
        el.innerHTML = "";
        return buttons.render(el);
      })
      .catch(() => !cancelled && setError(shop.paymentUnavailable));
    return () => {
      cancelled = true;
      buttons?.close?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, providers, cart?.id, cart?.currency_code]);

  if (!live) return <p className="notice">{shop.shopUnavailable}</p>;
  if (!ready) return <p className="muted">{shop.loading}</p>;
  if (!cart || !cart.items?.length)
    return (
      <div>
        <p className="display-s">{s.bagEmpty}</p>
        <Link href={localePath(locale, "/collections/all")} className="link-arrow">
          {s.continueShopping}
        </Link>
      </div>
    );

  const fmt = (a: number) => formatPrice(money(a, cart.currency_code), lang, country);
  const field = (k: keyof Address, label: string, opts: { required?: boolean; type?: string; autoComplete?: string; half?: boolean } = {}) => (
    <label className={opts.half ? "half" : undefined}>
      {label}
      {!opts.required && <span className="muted"> ({shop.optional})</span>}
      <input
        type={opts.type ?? "text"}
        name={k}
        required={opts.required}
        autoComplete={opts.autoComplete}
        value={(form[k] as string | null | undefined) ?? ""}
        onChange={(e) => setForm({ ...form, [k]: e.target.value })}
      />
    </label>
  );
  const chosen = cart.shipping_methods?.[0];
  const addr = cart.shipping_address;

  return (
    <div className="two-col checkout" style={{ alignItems: "start" }}>
      <div className="checkout-steps">
        {/* 1. Address */}
        <section className={`step ${step === "address" ? "is-open" : ""}`} aria-labelledby="step-address">
          <header>
            <h2 id="step-address" className="display-s">
              1. {shop.contactStep}
            </h2>
            {step !== "address" && (
              <button type="button" className="text-button" onClick={() => setStep("address")}>
                {shop.edit}
              </button>
            )}
          </header>
          {step === "address" ? (
            <form className="form form-grid" onSubmit={submitAddress}>
              <label>
                {s.email}
                <input type="email" name="email" required autoComplete="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
              </label>
              {field("first_name", shop.firstName, { required: true, autoComplete: "given-name", half: true })}
              {field("last_name", shop.lastName, { required: true, autoComplete: "family-name", half: true })}
              {field("company", shop.company, { autoComplete: "organization" })}
              {field("address_1", shop.address1, { required: true, autoComplete: "address-line1" })}
              {field("address_2", shop.address2, { autoComplete: "address-line2" })}
              {field("postal_code", shop.postalCode, { required: true, autoComplete: "postal-code", half: true })}
              {field("city", shop.city, { required: true, autoComplete: "address-level2", half: true })}
              <label className="half">
                {shop.country}
                <select name="country_code" required autoComplete="country" value={form.country_code ?? ""} onChange={(e) => setForm({ ...form, country_code: e.target.value })}>
                  {countries.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>
              {field("province", shop.province, { autoComplete: "address-level1", half: true })}
              {field("phone", shop.phone, { type: "tel", autoComplete: "tel" })}
              <button type="submit" className="btn" disabled={busy}>
                {busy ? shop.loading : shop.continue}
              </button>
            </form>
          ) : (
            addr && (
              <p className="step-summary">
                {cart.email}
                <br />
                {addr.first_name} {addr.last_name}, {addr.address_1}
                {addr.address_2 ? `, ${addr.address_2}` : ""}, {addr.postal_code} {addr.city}, {regionNames?.of(addr.country_code!.toUpperCase())}
              </p>
            )
          )}
        </section>

        {/* 2. Delivery */}
        <section className={`step ${step === "shipping" ? "is-open" : ""}`} aria-labelledby="step-shipping">
          <header>
            <h2 id="step-shipping" className="display-s">
              2. {shop.deliveryStep}
            </h2>
            {step === "payment" && (
              <button type="button" className="text-button" onClick={() => goShipping(cart)}>
                {shop.edit}
              </button>
            )}
          </header>
          {step === "shipping" &&
            (options === null ? (
              <p className="muted">{shop.loading}</p>
            ) : options.length === 0 ? (
              <p className="notice">{shop.noShipping}</p>
            ) : (
              <div className="form">
                <fieldset className="choices">
                  <legend className="sr-only">{shop.deliveryStep}</legend>
                  {options.map((o) => (
                    <label key={o.id} className="choice">
                      <input type="radio" name="shipping" checked={chosen?.shipping_option_id === o.id} onChange={() => chooseShipping(o.id)} disabled={busy} />
                      <span>{shop.shippingNames[o.name] ?? o.name}</span>
                      <strong>{o.amount > 0 ? fmt(o.amount) : shop.free}</strong>
                    </label>
                  ))}
                </fieldset>
                <button type="button" className="btn" disabled={!chosen || busy} onClick={goPayment}>
                  {shop.continue}
                </button>
              </div>
            ))}
          {step === "payment" && chosen && <p className="step-summary">{shop.shippingNames[chosen.name] ?? chosen.name}</p>}
        </section>

        {/* 3. Payment */}
        <section className={`step ${step === "payment" ? "is-open" : ""}`} aria-labelledby="step-payment">
          <header>
            <h2 id="step-payment" className="display-s">
              3. {shop.paymentStep}
            </h2>
          </header>
          {step === "payment" && (
            <div className="form">
              {providers === null ? (
                <p className="muted">{shop.loading}</p>
              ) : providers.includes(PAYPAL) && PAYPAL_CLIENT_ID ? (
                <>
                  <p className="muted" style={{ margin: 0 }}>
                    {shop.payNote}
                  </p>
                  <p style={{ margin: 0, fontSize: "0.9rem" }}>
                    {shop.termsNotice}{" "}
                    <a href={termsHref} target="_blank" rel="noreferrer">
                      {shop.termsLink}
                    </a>
                    .
                  </p>
                  <div ref={buttonsRef} className="paypal-buttons" aria-busy={paying} />
                  {paying && (
                    <p role="status" className="muted">
                      {shop.processing}
                    </p>
                  )}
                </>
              ) : (
                <p className="notice">{shop.paymentUnavailable}</p>
              )}
            </div>
          )}
        </section>
        {error && (
          <p className="field-error" role="alert">
            {error}
          </p>
        )}
      </div>

      <aside className="summary-box">
        <h2 className="display-s">{shop.orderSummary}</h2>
        <ul className="mini-lines">
          {cart.items.map((i) => (
            <li key={i.id}>
              {i.thumbnail ? <img src={localImage(i.thumbnail)!} alt="" width={56} /> : <span />}
              <span>
                {i.product_title}
                {i.variant_title && i.variant_title !== "Default" && i.variant_title !== (i.product_title ?? i.title) && <small>{i.variant_title}</small>}
                {i.quantity > 1 && <small>× {i.quantity}</small>}
              </span>
              <span>{fmt(i.subtotal ?? i.unit_price * i.quantity)}</span>
            </li>
          ))}
        </ul>
        <CartTotals cart={cart} lang={lang} country={country} shippingKnown={!!chosen} />
        <Link href={localePath(locale, "/cart")} className="link-arrow" style={{ justifySelf: "start" }}>
          {shop.backToBag}
        </Link>
      </aside>
    </div>
  );
}
