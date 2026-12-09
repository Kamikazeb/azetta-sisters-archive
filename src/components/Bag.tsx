"use client";
/**
 * The bag is a Medusa cart. Its id is kept in localStorage; the cart follows the
 * storefront the shopper is on (region = currency, locale = language).
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { medusaLocale } from "@/lib/medusa-config";
import { cartApi, regionIdFor, shopLive, type Cart } from "@/lib/medusa-client";

type BagCtx = {
  live: boolean;
  cart: Cart | null;
  ready: boolean;
  busy: boolean;
  count: number;
  add: (variantId: string, qty?: number) => Promise<boolean>;
  setQty: (lineId: string, qty: number) => Promise<void>;
  remove: (lineId: string) => Promise<void>;
  applyPromo: (code: string) => Promise<string | null>;
  removePromo: (code: string) => Promise<void>;
  setCart: (c: Cart | null) => void;
  /** Returns a cart for this storefront, creating one if needed. */
  ensure: () => Promise<Cart>;
  toast: string | null;
  showToast: (m: string) => void;
};

const Ctx = createContext<BagCtx | null>(null);
const STORAGE = "tarakna-cart-id";

export function BagProvider({ children, currency, lang }: { children: React.ReactNode; currency: string; lang: string }) {
  const live = shopLive();
  const [cart, setCartState] = useState<Cart | null>(null);
  const [ready, setReady] = useState(!live);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const cartRef = useRef<Cart | null>(null);
  // Resolves once the saved cart is loaded, so an early "add" never starts a second cart.
  const loaded = useRef<Promise<void> | null>(null);
  const locale = medusaLocale(lang);

  const setCart = useCallback((c: Cart | null) => {
    cartRef.current = c;
    setCartState(c);
    try {
      if (c && !c.completed_at) localStorage.setItem(STORAGE, c.id);
      else localStorage.removeItem(STORAGE);
    } catch {
      /* ignore */
    }
  }, []);

  // Load the saved cart and move it to this storefront's region / language.
  useEffect(() => {
    if (!live) return;
    let cancelled = false;
    loaded.current = (async () => {
      try {
        const id = localStorage.getItem(STORAGE);
        if (!id) return;
        let c = await cartApi.get(id);
        if (c.completed_at) return setCart(null);
        const region = await regionIdFor(currency);
        if (c.region_id !== region || c.locale !== locale) c = await cartApi.update(c.id, { region_id: region, locale });
        if (!cancelled) setCart(c);
      } catch {
        if (!cancelled) setCart(null);
      } finally {
        if (!cancelled) setReady(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [live, currency, locale, setCart]);

  const ensure = useCallback(async () => {
    await loaded.current;
    if (cartRef.current && !cartRef.current.completed_at) return cartRef.current;
    const c = await cartApi.create(await regionIdFor(currency), locale);
    setCart(c);
    return c;
  }, [currency, locale, setCart]);

  const run = useCallback(async <T,>(fn: () => Promise<T>) => {
    setBusy(true);
    try {
      return await fn();
    } finally {
      setBusy(false);
    }
  }, []);

  const add = useCallback(
    (variantId: string, qty = 1) =>
      run(async () => {
        try {
          const c = await ensure();
          setCart(await cartApi.addLine(c.id, variantId, qty));
          return true;
        } catch {
          return false;
        }
      }),
    [ensure, run, setCart],
  );
  const setQty = useCallback(
    (lineId: string, qty: number) =>
      run(async () => {
        const c = cartRef.current;
        if (!c) return;
        setCart(qty > 0 ? await cartApi.updateLine(c.id, lineId, qty) : await cartApi.removeLine(c.id, lineId));
      }),
    [run, setCart],
  );
  const remove = useCallback((lineId: string) => setQty(lineId, 0), [setQty]);
  const applyPromo = useCallback(
    (code: string) =>
      run(async () => {
        const c = await ensure();
        const next = await cartApi.addPromo(c.id, code.trim());
        setCart(next);
        // Medusa ignores unknown codes silently: report it.
        return next.promotions.some((p) => p.code?.toLowerCase() === code.trim().toLowerCase()) ? null : "invalid";
      }).catch(() => "invalid"),
    [ensure, run, setCart],
  );
  const removePromo = useCallback(
    (code: string) =>
      run(async () => {
        const c = cartRef.current;
        if (c) setCart(await cartApi.removePromo(c.id, code));
      }),
    [run, setCart],
  );
  const showToast = useCallback((m: string) => {
    setToast(m);
    window.setTimeout(() => setToast(null), 3200);
  }, []);

  const count = cart?.items?.reduce((a, b) => a + b.quantity, 0) ?? 0;
  const value = useMemo(
    () => ({ live, cart, ready, busy, count, add, setQty, remove, applyPromo, removePromo, setCart, ensure, toast, showToast }),
    [live, cart, ready, busy, count, add, setQty, remove, applyPromo, removePromo, setCart, ensure, toast, showToast],
  );
  return (
    <Ctx.Provider value={value}>
      {children}
      {toast && (
        <div className="toast" role="status" aria-live="polite">
          {toast}
        </div>
      )}
    </Ctx.Provider>
  );
}

export function useBag() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useBag outside BagProvider");
  return c;
}
