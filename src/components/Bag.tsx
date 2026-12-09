"use client";
/**
 * Local bag. Commerce is intentionally inactive: items are kept in
 * localStorage only and checkout is disabled until a backend is connected.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { Price } from "@/lib/types";

export type BagItem = {
  key: string;
  locale: string;
  handle: string;
  variantId: number;
  title: string;
  variantTitle: string;
  price: Price | null;
  image: string | null;
  qty: number;
};

type BagCtx = {
  items: BagItem[];
  add: (i: Omit<BagItem, "key" | "qty">) => void;
  remove: (key: string) => void;
  count: number;
  toast: string | null;
  showToast: (m: string) => void;
};

const Ctx = createContext<BagCtx | null>(null);
const STORAGE = "tarakna-bag-v1";

export function BagProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<BagItem[]>([]);
  const [toast, setToast] = useState<string | null>(null);
  useEffect(() => {
    try {
      setItems(JSON.parse(localStorage.getItem(STORAGE) ?? "[]"));
    } catch {
      /* ignore */
    }
  }, []);
  const persist = (next: BagItem[]) => {
    setItems(next);
    try {
      localStorage.setItem(STORAGE, JSON.stringify(next));
    } catch {
      /* ignore */
    }
  };
  const add = useCallback(
    (i: Omit<BagItem, "key" | "qty">) => {
      const key = `${i.locale}:${i.variantId}`;
      const existing = items.find((x) => x.key === key);
      persist(existing ? items.map((x) => (x.key === key ? { ...x, qty: x.qty + 1 } : x)) : [...items, { ...i, key, qty: 1 }]);
    },
    [items],
  );
  const remove = useCallback((key: string) => persist(items.filter((x) => x.key !== key)), [items]);
  const showToast = useCallback((m: string) => {
    setToast(m);
    window.setTimeout(() => setToast(null), 3200);
  }, []);
  const value = useMemo(() => ({ items, add, remove, count: items.reduce((a, b) => a + b.qty, 0), toast, showToast }), [items, add, remove, toast, showToast]);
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
