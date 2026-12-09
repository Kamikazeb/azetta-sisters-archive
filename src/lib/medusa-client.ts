"use client";
/**
 * Browser-side calls to the Medusa store API: cart, checkout, customer account.
 * The publishable key only grants access to this shop's public sales channel.
 */
import { MEDUSA_KEY, MEDUSA_URL } from "./medusa-config";

export const shopLive = () => !!(MEDUSA_URL && MEDUSA_KEY);

const TOKEN = "tarakna-customer-token";

export class ShopError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

export function getToken() {
  try {
    return localStorage.getItem(TOKEN);
  } catch {
    return null;
  }
}
export function setToken(t: string | null) {
  try {
    if (t) localStorage.setItem(TOKEN, t);
    else localStorage.removeItem(TOKEN);
  } catch {
    /* ignore */
  }
}

export async function api<T>(path: string, init: { method?: string; body?: unknown; query?: Record<string, string>; auth?: boolean } = {}): Promise<T> {
  const url = new URL(`${MEDUSA_URL}${path}`);
  for (const [k, v] of Object.entries(init.query ?? {})) url.searchParams.set(k, v);
  const headers: Record<string, string> = { "x-publishable-api-key": MEDUSA_KEY };
  if (init.body !== undefined) headers["content-type"] = "application/json";
  const token = init.auth === false ? null : getToken();
  if (token) headers.authorization = `Bearer ${token}`;
  const res = await fetch(url, { method: init.method ?? (init.body !== undefined ? "POST" : "GET"), headers, body: init.body === undefined ? undefined : JSON.stringify(init.body) });
  const text = await res.text();
  const json = text ? JSON.parse(text) : {};
  if (!res.ok) {
    if (res.status === 401 && token && init.auth !== false) setToken(null);
    throw new ShopError(json.message ?? res.statusText, res.status);
  }
  return json as T;
}

// ---------- types (only what the storefront reads) ----------
export type Address = {
  first_name?: string | null;
  last_name?: string | null;
  company?: string | null;
  address_1?: string | null;
  address_2?: string | null;
  city?: string | null;
  postal_code?: string | null;
  province?: string | null;
  country_code?: string | null;
  phone?: string | null;
};
export type LineItem = {
  id: string;
  title: string;
  product_title: string | null;
  product_handle: string | null;
  variant_title: string | null;
  variant_id: string | null;
  thumbnail: string | null;
  quantity: number;
  unit_price: number;
  total: number;
  subtotal: number;
};
export type ShippingOption = { id: string; name: string; amount: number; type?: { code: string; label: string } | null };
export type PaymentSession = { id: string; provider_id: string; status: string; data: Record<string, unknown> };
export type Cart = {
  id: string;
  email: string | null;
  region_id: string;
  currency_code: string;
  locale: string | null;
  items: LineItem[];
  total: number;
  subtotal: number;
  item_total: number;
  item_subtotal: number;
  tax_total: number;
  shipping_total: number;
  discount_total: number;
  shipping_address: Address | null;
  billing_address: Address | null;
  shipping_methods: { id: string; shipping_option_id: string; name: string; amount: number }[];
  promotions: { id: string; code: string | null; is_automatic?: boolean }[];
  payment_collection: { id: string; payment_sessions: PaymentSession[] } | null;
  region?: { id: string; countries: { iso_2: string; display_name: string }[] };
  completed_at: string | null;
};
export type Order = {
  id: string;
  display_id: number;
  email: string;
  created_at: string;
  currency_code: string;
  total: number;
  subtotal: number;
  item_total: number;
  shipping_total: number;
  tax_total: number;
  discount_total: number;
  status: string;
  payment_status?: string;
  fulfillment_status?: string;
  items: LineItem[];
  shipping_address: Address | null;
  shipping_methods: { name: string; amount: number }[];
};
export type Customer = { id: string; email: string; first_name: string | null; last_name: string | null; phone: string | null; addresses: (Address & { id: string })[] };

const CART_FIELDS = "*items,*promotions,*shipping_methods,*payment_collection,*payment_collection.payment_sessions,*region,*region.countries,*shipping_address,*billing_address";

let regionCache: Promise<{ id: string; currency_code: string }[]> | null = null;
export function regions() {
  regionCache ??= api<{ regions: { id: string; currency_code: string }[] }>("/store/regions", { query: { fields: "id,currency_code" }, auth: false }).then((r) => r.regions);
  return regionCache;
}
export async function regionIdFor(currency: string) {
  const r = (await regions()).find((x) => x.currency_code.toLowerCase() === currency.toLowerCase());
  if (!r) throw new ShopError(`No region for ${currency}`, 404);
  return r.id;
}

export const cartApi = {
  get: (id: string) => api<{ cart: Cart }>(`/store/carts/${id}`, { query: { fields: CART_FIELDS } }).then((r) => r.cart),
  create: (region_id: string, locale: string) => api<{ cart: Cart }>("/store/carts", { body: { region_id, locale }, query: { fields: CART_FIELDS } }).then((r) => r.cart),
  update: (id: string, body: Record<string, unknown>) => api<{ cart: Cart }>(`/store/carts/${id}`, { body, query: { fields: CART_FIELDS } }).then((r) => r.cart),
  addLine: (id: string, variant_id: string, quantity: number) => api<{ cart: Cart }>(`/store/carts/${id}/line-items`, { body: { variant_id, quantity }, query: { fields: CART_FIELDS } }).then((r) => r.cart),
  updateLine: (id: string, line: string, quantity: number) => api<{ cart: Cart }>(`/store/carts/${id}/line-items/${line}`, { body: { quantity }, query: { fields: CART_FIELDS } }).then((r) => r.cart),
  removeLine: (id: string, line: string) =>
    api<{ parent: Cart }>(`/store/carts/${id}/line-items/${line}`, { method: "DELETE", query: { fields: CART_FIELDS } }).then((r) => r.parent),
  addPromo: (id: string, code: string) => api<{ cart: Cart }>(`/store/carts/${id}/promotions`, { body: { promo_codes: [code] }, query: { fields: CART_FIELDS } }).then((r) => r.cart),
  removePromo: (id: string, code: string) =>
    api<{ cart: Cart }>(`/store/carts/${id}/promotions`, { method: "DELETE", body: { promo_codes: [code] }, query: { fields: CART_FIELDS } }).then((r) => r.cart),
  shippingOptions: (id: string) => api<{ shipping_options: ShippingOption[] }>("/store/shipping-options", { query: { cart_id: id } }).then((r) => r.shipping_options),
  setShipping: (id: string, option_id: string) => api<{ cart: Cart }>(`/store/carts/${id}/shipping-methods`, { body: { option_id }, query: { fields: CART_FIELDS } }).then((r) => r.cart),
  paymentProviders: (region_id: string) => api<{ payment_providers: { id: string }[] }>("/store/payment-providers", { query: { region_id } }).then((r) => r.payment_providers),
  async startPayment(cart: Cart, provider_id: string) {
    let collectionId = cart.payment_collection?.id;
    if (!collectionId) {
      const r = await api<{ payment_collection: { id: string } }>("/store/payment-collections", { body: { cart_id: cart.id } });
      collectionId = r.payment_collection.id;
    }
    const r = await api<{ payment_collection: { payment_sessions: PaymentSession[] } }>(`/store/payment-collections/${collectionId}/payment-sessions`, { body: { provider_id } });
    return r.payment_collection.payment_sessions.find((s) => s.provider_id === provider_id)!;
  },
  complete: (id: string) =>
    api<{ type: "order"; order: Order } | { type: "cart"; cart: Cart; error: { message: string } }>(`/store/carts/${id}/complete`, { body: {} }),
};

export const customerApi = {
  async login(email: string, password: string) {
    const r = await api<{ token: string }>("/auth/customer/emailpass", { body: { email, password }, auth: false });
    setToken(r.token);
    return customerApi.me();
  },
  async register(input: { email: string; password: string; first_name: string; last_name: string }) {
    const reg = await api<{ token: string }>("/auth/customer/emailpass/register", { body: { email: input.email, password: input.password }, auth: false });
    setToken(reg.token);
    await api("/store/customers", { body: { email: input.email, first_name: input.first_name, last_name: input.last_name } });
    // Exchange the registration token for a session token tied to the new customer.
    const r = await api<{ token: string }>("/auth/customer/emailpass", { body: { email: input.email, password: input.password }, auth: false });
    setToken(r.token);
    return customerApi.me();
  },
  me: () => api<{ customer: Customer }>("/store/customers/me", { query: { fields: "*addresses" } }).then((r) => r.customer),
  update: (body: Partial<Pick<Customer, "first_name" | "last_name" | "phone">>) => api<{ customer: Customer }>("/store/customers/me", { body }).then((r) => r.customer),
  orders: () =>
    api<{ orders: Order[] }>("/store/orders", { query: { fields: "*items,*shipping_address,*shipping_methods,+payment_status,+fulfillment_status", order: "-created_at", limit: "50" } }).then((r) => r.orders),
  requestReset: (email: string, locale?: string) => api("/auth/customer/emailpass/reset-password", { body: { identifier: email, metadata: { locale } }, auth: false }),
  async resetPassword(token: string, email: string, password: string) {
    const url = `${MEDUSA_URL}/auth/customer/emailpass/update`;
    const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${token}`, "x-publishable-api-key": MEDUSA_KEY }, body: JSON.stringify({ email, password }) });
    if (!res.ok) throw new ShopError((await res.json().catch(() => ({}))).message ?? res.statusText, res.status);
  },
  logout() {
    setToken(null);
  },
};

export const getOrder = (id: string) =>
  api<{ order: Order }>(`/store/orders/${id}`, { query: { fields: "*items,*shipping_address,*shipping_methods,+payment_status,+fulfillment_status" } }).then((r) => r.order);

/** Medusa returns amounts in major units (e.g. 200 = €200.00). */
export function money(amount: number | null | undefined, currency: string) {
  return { amount: Number(amount ?? 0), currency: currency.toUpperCase() };
}
