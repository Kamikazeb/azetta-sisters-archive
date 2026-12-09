"use client";
import { useEffect, useState } from "react";
import { formatDate, formatPrice } from "@/lib/format";
import { t } from "@/lib/i18n";
import { ts } from "@/lib/i18n-shop";
import { customerApi, getToken, money, shopLive, ShopError, type Customer, type Order } from "@/lib/medusa-client";
import { medusaLocale } from "@/lib/medusa-config";
import { OrderDetails } from "./OrderView";

type Mode = "login" | "register" | "forgot";

export default function AccountView({ lang, country }: { lang: string; country: string }) {
  const s = t(lang);
  const shop = ts(lang);
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [checked, setChecked] = useState(false);
  const [mode, setMode] = useState<Mode>("login");
  const [msg, setMsg] = useState<{ kind: "error" | "ok"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    if (!shopLive() || !getToken()) return setChecked(true);
    customerApi
      .me()
      .then(setCustomer)
      .catch(() => setCustomer(null))
      .finally(() => setChecked(true));
  }, []);
  useEffect(() => {
    if (customer) customerApi.orders().then(setOrders).catch(() => setOrders([]));
  }, [customer]);

  if (!shopLive()) return <p className="notice">{shop.shopUnavailable}</p>;
  if (!checked) return <p className="muted">{shop.loading}</p>;

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    setBusy(true);
    setMsg(null);
    try {
      if (mode === "login") setCustomer(await customerApi.login(f.email, f.password));
      else if (mode === "register") setCustomer(await customerApi.register({ email: f.email, password: f.password, first_name: f.first_name, last_name: f.last_name }));
      else {
        await customerApi.requestReset(f.email, medusaLocale(lang)).catch(() => {});
        setMsg({ kind: "ok", text: shop.resetSent });
      }
    } catch (err) {
      const exists = err instanceof ShopError && /exist/i.test(err.message);
      setMsg({ kind: "error", text: mode === "login" ? shop.loginFailed : exists ? shop.emailInUse : shop.registerFailed });
    } finally {
      setBusy(false);
    }
  };

  if (!customer) {
    return (
      <div className="auth-box">
        <h2 className="display-m">{mode === "register" ? shop.register : mode === "forgot" ? shop.forgotPassword : shop.signIn}</h2>
        <form className="form" onSubmit={submit} key={mode}>
          {mode === "register" && (
            <div className="form-grid">
              <label className="half">
                {shop.firstName}
                <input name="first_name" required autoComplete="given-name" />
              </label>
              <label className="half">
                {shop.lastName}
                <input name="last_name" required autoComplete="family-name" />
              </label>
            </div>
          )}
          <label>
            {s.email}
            <input type="email" name="email" required autoComplete="email" />
          </label>
          {mode !== "forgot" && (
            <label>
              {shop.password}
              <input type="password" name="password" required minLength={mode === "register" ? 8 : undefined} autoComplete={mode === "register" ? "new-password" : "current-password"} aria-describedby={mode === "register" ? "pw-hint" : undefined} />
              {mode === "register" && (
                <small id="pw-hint" className="muted">
                  {shop.passwordHint}
                </small>
              )}
            </label>
          )}
          {msg && (
            <p className={msg.kind === "error" ? "field-error" : "notice"} role={msg.kind === "error" ? "alert" : "status"}>
              {msg.text}
            </p>
          )}
          <button type="submit" className="btn" disabled={busy}>
            {busy ? shop.loading : mode === "register" ? shop.register : mode === "forgot" ? s.send : shop.signIn}
          </button>
        </form>
        <div className="auth-links">
          {mode === "login" && (
            <>
              <button type="button" className="text-button" onClick={() => (setMode("forgot"), setMsg(null))}>
                {shop.forgotPassword}
              </button>
              <p>
                {shop.newHere}{" "}
                <button type="button" className="text-button" onClick={() => (setMode("register"), setMsg(null))}>
                  {shop.register}
                </button>
              </p>
            </>
          )}
          {mode !== "login" && (
            <p>
              {shop.haveAccount}{" "}
              <button type="button" className="text-button" onClick={() => (setMode("login"), setMsg(null))}>
                {shop.signIn}
              </button>
            </p>
          )}
        </div>
      </div>
    );
  }

  return (
    <div style={{ display: "grid", gap: "clamp(2rem,4vw,3rem)" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: "1rem", flexWrap: "wrap" }}>
        <p className="lede" style={{ margin: 0 }}>
          {shop.hello(customer.first_name ?? customer.email)}
        </p>
        <button
          type="button"
          className="text-button"
          onClick={() => {
            customerApi.logout();
            setCustomer(null);
            setOrders(null);
          }}
        >
          {shop.signOut}
        </button>
      </div>
      <section aria-labelledby="orders-title">
        <h2 id="orders-title" className="display-m">
          {shop.myOrders}
        </h2>
        {orders === null ? (
          <p className="muted">{shop.loading}</p>
        ) : orders.length === 0 ? (
          <p>{shop.noOrders}</p>
        ) : (
          <ul className="order-list">
            {orders.map((o) => (
              <li key={o.id}>
                <button type="button" className="order-row" aria-expanded={open === o.id} onClick={() => setOpen(open === o.id ? null : o.id)}>
                  <span>{shop.orderNumber(o.display_id)}</span>
                  <span>{formatDate(o.created_at, lang, country)}</span>
                  <span>{shop.status[o.fulfillment_status ?? ""] ?? shop.status[o.status] ?? o.status}</span>
                  <span>{formatPrice(money(o.total, o.currency_code), lang, country)}</span>
                </button>
                {open === o.id && <OrderDetails order={o} lang={lang} country={country} />}
              </li>
            ))}
          </ul>
        )}
      </section>
      <section aria-labelledby="details-title">
        <h2 id="details-title" className="display-m">
          {shop.myDetails}
        </h2>
        <form
          className="form form-grid"
          style={{ maxWidth: "36rem" }}
          onSubmit={async (e) => {
            e.preventDefault();
            const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
            setBusy(true);
            try {
              setCustomer(await customerApi.update({ first_name: f.first_name, last_name: f.last_name, phone: f.phone || null }));
              setMsg({ kind: "ok", text: shop.saved });
            } catch (err) {
              setMsg({ kind: "error", text: (err as Error).message });
            } finally {
              setBusy(false);
            }
          }}
        >
          <label className="half">
            {shop.firstName}
            <input name="first_name" defaultValue={customer.first_name ?? ""} autoComplete="given-name" />
          </label>
          <label className="half">
            {shop.lastName}
            <input name="last_name" defaultValue={customer.last_name ?? ""} autoComplete="family-name" />
          </label>
          <label>
            {s.email}
            <input value={customer.email} readOnly disabled />
          </label>
          <label>
            {shop.phone}
            <input name="phone" type="tel" defaultValue={customer.phone ?? ""} autoComplete="tel" />
          </label>
          {msg && (
            <p className={msg.kind === "error" ? "field-error" : "notice"} role="status">
              {msg.text}
            </p>
          )}
          <button type="submit" className="btn" disabled={busy}>
            {shop.save}
          </button>
        </form>
      </section>
    </div>
  );
}

export function ResetPassword({ lang, accountHref }: { lang: string; accountHref: string }) {
  const shop = ts(lang);
  const [state, setState] = useState<"form" | "done" | "error">("form");
  const [busy, setBusy] = useState(false);
  return state === "done" ? (
    <p className="notice">
      {shop.resetDone} <a href={accountHref}>{shop.signIn}</a>
    </p>
  ) : (
    <form
      className="form auth-box"
      onSubmit={async (e) => {
        e.preventDefault();
        const params = new URLSearchParams(window.location.search);
        const password = String(new FormData(e.currentTarget).get("password"));
        setBusy(true);
        try {
          await customerApi.resetPassword(params.get("token") ?? "", params.get("email") ?? "", password);
          setState("done");
        } catch {
          setState("error");
        } finally {
          setBusy(false);
        }
      }}
    >
      <label>
        {shop.newPassword}
        <input type="password" name="password" required minLength={8} autoComplete="new-password" />
      </label>
      {state === "error" && (
        <p className="field-error" role="alert">
          {shop.registerFailed}
        </p>
      )}
      <button type="submit" className="btn" disabled={busy}>
        {shop.setPassword}
      </button>
    </form>
  );
}
