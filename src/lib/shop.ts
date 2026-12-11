import "server-only";
/**
 * Live catalog from the Medusa backend (products, prices, stock, collections).
 *
 * Every product and collection field the pages use comes from the backend, in
 * the storefront's language and currency. Responses are cached (`revalidate`)
 * and refreshed on demand by the backend (see /api/revalidate).
 *
 * If the backend is not configured or cannot be reached (e.g. during a build
 * without network), the imported snapshot in data/catalog is used instead and
 * the shop runs read-only: browsing works, adding to the bag does not.
 */
import { cache } from "react";
import { getCatalog, storefronts } from "./catalog";
import { medusaLocale } from "./medusa-config";
import type { Collection, Media, Product, ProductOption, Variant } from "./types";

const BACKEND = (process.env.MEDUSA_BACKEND_URL || process.env.NEXT_PUBLIC_MEDUSA_BACKEND_URL || "").replace(/\/$/, "");
const KEY = process.env.NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY || "";
export const REVALIDATE_SECONDS = 300;

export function shopConfigured() {
  return !!(BACKEND && KEY);
}

export type Shop = { products: Product[]; collections: Collection[]; live: boolean };

class BackendError extends Error {}

async function store<T>(path: string, params: Record<string, string | number | undefined>): Promise<T> {
  const url = new URL(`${BACKEND}${path}`);
  for (const [k, v] of Object.entries(params)) if (v !== undefined) url.searchParams.set(k, String(v));
  const res = await fetch(url, {
    headers: { "x-publishable-api-key": KEY },
    next: { revalidate: REVALIDATE_SECONDS, tags: ["shop"] },
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new BackendError(`${res.status} ${await res.text().catch(() => "")}`.slice(0, 300));
  return (await res.json()) as T;
}

// ---------- Medusa response shapes (only the fields we read) ----------
type MOptionValue = { id: string; value: string; option_id?: string };
type MOption = { id: string; title: string; values: MOptionValue[] };
type MPrice = {
  calculated_amount: number | null;
  original_amount: number | null;
  currency_code: string;
} | null;
type MVariant = {
  id: string;
  title: string;
  sku: string | null;
  manage_inventory: boolean;
  allow_backorder: boolean;
  inventory_quantity?: number | null;
  variant_rank?: number | null;
  options: MOptionValue[];
  calculated_price?: MPrice;
  metadata: Record<string, unknown> | null;
};
type MImage = { id: string; url: string; rank: number; metadata: Record<string, unknown> | null };
type MProduct = {
  id: string;
  handle: string;
  title: string;
  description: string | null;
  material: string | null;
  thumbnail: string | null;
  created_at: string;
  type?: { value: string } | null;
  tags?: { value: string }[];
  collection?: { handle: string } | null;
  categories?: { handle: string }[];
  options: MOption[];
  variants: MVariant[];
  images: MImage[];
  metadata: Record<string, unknown> | null;
};
type MCollection = { id: string; handle: string; title: string; metadata: Record<string, unknown> | null };
type MCategory = { id: string; handle: string; name: string; description: string; metadata: Record<string, unknown> | null };
type MRegion = { id: string; currency_code: string };

const PRODUCT_FIELDS = [
  // Only what mapProduct reads: the full payload is ~35 KB a product, too big for
  // Next's 2 MB data-cache entries. Category membership is fetched separately.
  "id", "handle", "title", "description", "material", "thumbnail", "created_at", "metadata",
  "type.value", "tags.value", "collection.handle",
  "options.id", "options.title", "options.values.id", "options.values.value",
  "variants.id", "variants.title", "variants.sku", "variants.manage_inventory", "variants.allow_backorder",
  "variants.variant_rank", "variants.metadata", "variants.options.id", "variants.options.value", "variants.options.option_id",
  "variants.calculated_price.calculated_amount", "variants.calculated_price.original_amount",
  "variants.calculated_price.currency_code", "+variants.inventory_quantity",
  "images.id", "images.url", "images.rank", "images.metadata",
].join(",");

export const getRegions = cache(async (): Promise<MRegion[]> => {
  const { regions } = await store<{ regions: MRegion[] }>("/store/regions", { fields: "id,currency_code", limit: 50 });
  return regions;
});

export async function regionFor(currency: string) {
  return (await getRegions()).find((r) => r.currency_code.toLowerCase() === currency.toLowerCase()) ?? null;
}

// ---------- mapping helpers ----------

/** Seeded images live in the storefront too (public/media): serve those locally, with a small size for grids. */
const mediaIndex = cache(() => {
  const m = new Map<string, Media>();
  const c = getCatalog("fr");
  for (const p of c.products) for (const img of p.images) if (img.src) m.set(img.src, img);
  for (const col of c.collections) if (col.image?.src) m.set(col.image.src, col.image);
  return m;
});

export function toMedia(url: string | null | undefined, alt: string | null): Media | null {
  if (!url) return null;
  // Catalog photos are the website's own files (public/media): the backend links to them
  // as <site>/media/… (or <backend>/static/media/… in older installs). Serve them locally.
  const path = url.match(/^(?:https?:\/\/[^/]+)?(?:\/static)?(\/media\/[^?#]+)/)?.[1];
  const local = path && (mediaIndex().has(path) || /\/static\/media\//.test(url)) ? path : undefined;
  if (local) {
    const known = mediaIndex().get(local);
    return {
      src: local,
      srcSmall: known?.srcSmall ?? (local.endsWith("-1280.webp") ? local.replace(/-1280\.webp$/, "-640.webp") : local),
      sourceUrl: url,
      width: known?.width ?? null,
      height: known?.height ?? null,
      alt: alt ?? known?.alt ?? null,
    };
  }
  return { src: url, srcSmall: url, sourceUrl: url, width: null, height: null, alt };
}

const escapeHtml = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

/** Descriptions typed in the admin are plain text; imported ones are HTML. */
export function toHtml(text: string | null | undefined) {
  const t = (text ?? "").trim();
  if (!t) return "";
  if (/<\/?(p|br|strong|em|ul|li|h\d|a|div|span)\b/i.test(t)) return t;
  return t
    .split(/\n{2,}/)
    .map((para) => `<p>${escapeHtml(para).replace(/\n/g, "<br>")}</p>`)
    .join("\n");
}

const plain = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
const excerptOf = (html: string) => {
  const t = plain(html);
  return t.length > 200 ? `${t.slice(0, 200).replace(/\s+\S*$/, "")}…` : t;
};

const DIMENSIONS = /(\d+(?:[.,]\d+)?)\s*[x×]\s*(\d+(?:[.,]\d+)?)\s*cm/i;
function parseDimensions(v: string): { widthCm: number; lengthCm: number } | null {
  const m = v.match(DIMENSIONS);
  return m ? { widthCm: Number(m[1].replace(",", ".")), lengthCm: Number(m[2].replace(",", ".")) } : null;
}

function guessKey(o: MOption): string {
  if (o.values.some((v) => DIMENSIONS.test(v.value)) || /taill|size|größe|gröss|tama|dimens|rozmiar|storlek|størrelse|grootte|maat/i.test(o.title)) return "size";
  if (/frang|fring|frans|fleco|frange|frędz|fräns|frynse/i.test(o.title)) return "fringes";
  if (o.title === "Default") return "default";
  return o.title.toLowerCase().normalize("NFD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "option";
}

const KINDS: Record<string, Product["kind"]> = { tapis: "rug", rug: "rug", rugs: "rug", decoration: "decor", décoration: "decor", zellige: "zellige" };

function mapProduct(mp: MProduct, lang: string, locale: string, currency: string): Product {
  const meta = (mp.metadata ?? {}) as Record<string, unknown>;
  const order = (meta.option_order as { id: string; key: string }[] | undefined) ?? [];
  const opts = [...mp.options].sort((a, b) => {
    const ia = order.findIndex((o) => o.id === a.id);
    const ib = order.findIndex((o) => o.id === b.id);
    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
  });
  const keyOf = (o: MOption) => order.find((x) => x.id === o.id)?.key ?? guessKey(o);
  const visible = opts.filter((o) => keyOf(o) !== "default");
  // Option values in the order variants use them (rank), localized by the API.
  const options: ProductOption[] = visible.map((o) => {
    const ranked = [...mp.variants].sort((a, b) => (a.variant_rank ?? 0) - (b.variant_rank ?? 0));
    const seen: string[] = [];
    for (const v of ranked) {
      const val = v.options.find((x) => x.option_id === o.id || o.values.some((ov) => ov.id === x.id));
      if (val && !seen.includes(val.value)) seen.push(val.value);
    }
    for (const v of o.values) if (!seen.includes(v.value)) seen.push(v.value);
    return { name: o.title, key: keyOf(o), values: seen };
  });

  const images = [...mp.images]
    .sort((a, b) => a.rank - b.rank)
    .map((i, n) => toMedia(i.url, (i.metadata?.alt as string | undefined) ?? `${mp.title} — ${n + 1}`))
    .filter(Boolean) as Media[];
  if (!images.length && mp.thumbnail) images.push(toMedia(mp.thumbnail, mp.title)!);

  const variants: Variant[] = [...mp.variants]
    .sort((a, b) => (a.variant_rank ?? 0) - (b.variant_rank ?? 0))
    .map((v) => {
      const values = visible.map((o) => v.options.find((x) => x.option_id === o.id || o.values.some((ov) => ov.id === x.id))?.value ?? "");
      const cp = v.calculated_price;
      const price = cp?.calculated_amount != null ? { amount: Number(cp.calculated_amount), currency: (cp.currency_code || currency).toUpperCase() } : null;
      const original = cp?.original_amount != null ? Number(cp.original_amount) : null;
      const vm = (v.metadata ?? {}) as Record<string, unknown>;
      const sizeIdx = options.findIndex((o) => o.key === "size");
      const dims =
        vm.width_cm && vm.length_cm
          ? { widthCm: Number(vm.width_cm), lengthCm: Number(vm.length_cm) }
          : sizeIdx >= 0
            ? parseDimensions(values[sizeIdx])
            : null;
      return {
        id: v.id,
        title: v.title,
        options: values,
        sku: v.sku,
        price,
        compareAtPrice: price && original && original > price.amount ? { amount: original, currency: price.currency } : null,
        available: !v.manage_inventory || v.allow_backorder || (v.inventory_quantity ?? 0) > 0,
        dimensions: dims,
        imageIndex: typeof vm.image_index === "number" ? vm.image_index : null,
      };
    });

  const prices = variants.map((v) => v.price).filter(Boolean) as { amount: number; currency: string }[];
  const min = prices.length ? prices.reduce((a, b) => (b.amount < a.amount ? b : a)) : null;
  const max = prices.length ? prices.reduce((a, b) => (b.amount > a.amount ? b : a)) : null;
  const seo = ((meta.seo ?? {}) as Record<string, { title: string | null; description: string | null }>)[lang];
  const descriptionHtml = toHtml(mp.description);
  const typeValue = mp.type?.value ?? null;
  const kind = (meta.kind as Product["kind"]) ?? KINDS[(typeValue ?? "").toLowerCase()] ?? "other";
  const arr = (x: unknown) => (Array.isArray(x) ? (x as string[]) : []);

  return {
    id: mp.id,
    handle: mp.handle,
    sourcePath: `/products/${mp.handle}`,
    title: mp.title,
    descriptionHtml,
    excerpt: excerptOf(descriptionHtml),
    seoTitle: seo?.title ?? null,
    seoDescription: seo?.description ?? null,
    vendor: "Tarakna Sisters",
    productType: typeValue,
    kind,
    category: null,
    tags: arr(meta.tags).length ? arr(meta.tags) : (mp.tags ?? []).map((t) => t.value),
    materials: arr(meta.materials).length ? arr(meta.materials) : mp.material ? mp.material.split(/,\s*/) : [],
    styles: arr(meta.styles),
    colors: arr(meta.colors),
    dimensionNotes: arr(meta.dimension_notes),
    options,
    variants,
    images,
    priceMin: min,
    priceMax: max,
    available: variants.some((v) => v.available),
    collections: [mp.collection?.handle, ...(mp.categories ?? []).map((c) => c.handle), "all"].filter(Boolean) as string[],
    publishedAt: (meta.published_at as string | undefined) ?? mp.created_at,
    createdAt: mp.created_at,
    translations: Object.fromEntries(storefronts().map((s) => [s.id, `/products/${mp.handle}`])),
    rank: typeof meta.rank === "number" ? meta.rank : 9999,
  } as Product & { rank: number };
}

/** Fills in each product's category handles with one light query per category. */
async function attachCategories(products: MProduct[]) {
  const { product_categories } = await store<{ product_categories: { id: string; handle: string }[] }>(
    "/store/product-categories", { fields: "id,handle", limit: 200 });
  const byId = new Map(products.map((p) => [p.id, p]));
  for (const p of products) p.categories = [];
  await Promise.all(product_categories.map(async (c) => {
    for (let offset = 0; ; offset += 500) {
      const page = await store<{ products: { id: string }[]; count: number }>("/store/products", {
        fields: "id", category_id: c.id, limit: 500, offset, order: "id",
      });
      for (const { id } of page.products) byId.get(id)?.categories!.push({ handle: c.handle });
      if (offset + 500 >= page.count || !page.products.length) break;
    }
  }));
}

async function fetchShop(storefrontId: string): Promise<Shop> {
  const snapshot = getCatalog(storefrontId);
  const sf = snapshot.storefront;
  const locale = medusaLocale(sf.lang);
  const region = await regionFor(sf.currency);
  if (!region) throw new BackendError(`No region for ${sf.currency}`);

  const PAGE = 40;
  const all: MProduct[] = [];
  for (let offset = 0; ; offset += PAGE) {
    const page = await store<{ products: MProduct[]; count: number }>("/store/products", {
      fields: PRODUCT_FIELDS,
      region_id: region.id,
      locale,
      limit: PAGE,
      offset,
      order: "id",
    });
    all.push(...page.products);
    if (offset + PAGE >= page.count || !page.products.length) break;
  }
  await attachCategories(all);
  const products = all.map((p) => mapProduct(p, sf.lang, locale, sf.currency));
  products.sort((a, b) => ((a as Product & { rank: number }).rank - (b as Product & { rank: number }).rank) || a.createdAt!.localeCompare(b.createdAt!));

  const [{ collections }, { product_categories }] = await Promise.all([
    store<{ collections: MCollection[] }>("/store/collections", { fields: "id,handle,title,metadata", limit: 200, locale }),
    store<{ product_categories: MCategory[] }>("/store/product-categories", { fields: "id,handle,name,description,metadata", limit: 200, locale }),
  ]);

  const ordered = (handle: string, metaOrder: unknown) => {
    const inIt = products.filter((p) => p.collections.includes(handle)).map((p) => p.handle);
    const pref = Array.isArray(metaOrder) ? (metaOrder as string[]).filter((h) => inIt.includes(h)) : [];
    return [...pref, ...inIt.filter((h) => !pref.includes(h))];
  };
  const fromSnapshot = (handle: string) => snapshot.collections.find((c) => c.handle === handle);
  const toCollection = (
    handle: string,
    title: string,
    kind: Collection["kind"],
    meta: Record<string, unknown> | null,
    description: string,
  ): Collection => {
    const snap = fromSnapshot(handle);
    const seo = ((meta?.seo ?? {}) as Record<string, { title: string | null; description: string | null }>)[sf.lang];
    const fr = sf.lang === "fr";
    return {
      id: null,
      handle,
      sourcePath: `/collections/${handle}`,
      title,
      // The long collection texts are kept per language from the import; new collections use the admin description.
      descriptionHtml: snap?.descriptionHtml ?? (fr ? (meta?.description_html as string | undefined) : undefined) ?? toHtml(description),
      seoTitle: seo?.title ?? null,
      seoDescription: seo?.description ?? null,
      image: toMedia(meta?.image as string | undefined, (meta?.image_alt as string | undefined) ?? title),
      productHandles: ordered(handle, meta?.product_order),
      kind,
      translations: Object.fromEntries(storefronts().map((s) => [s.id, `/collections/${handle}`])),
    };
  };

  const cols: Collection[] = [
    ...collections.map((c) => toCollection(c.handle, c.title, "line", c.metadata, "")),
    ...product_categories.map((c) => toCollection(c.handle, c.name, "category", c.metadata, c.description)),
  ];
  const allSnap = fromSnapshot("all");
  cols.push({
    ...(allSnap ?? {
      id: null,
      handle: "all",
      sourcePath: "/collections/all",
      title: "",
      descriptionHtml: "",
      seoTitle: null,
      seoDescription: null,
      image: null,
      translations: {},
    }),
    kind: "all",
    productHandles: products.map((p) => p.handle),
  });
  // Keep the imported collection order (menus, listings), new ones after.
  const pos = (h: string) => {
    const i = snapshot.collections.findIndex((c) => c.handle === h);
    return i < 0 ? 999 : i;
  };
  cols.sort((a, b) => pos(a.handle) - pos(b.handle));
  return { products, collections: cols, live: true };
}

/**
 * Process-wide cache of each storefront's mapped catalog. Without it every page
 * that regenerates rebuilds the whole catalog on its own, and when the ISR window
 * expires dozens regenerate at once and stall the server. Stale entries are
 * served while one refresh runs in the background; /api/revalidate clears it.
 */
const memo = new Map<string, { at: number; value?: Shop; pending?: Promise<Shop> }>();
export function clearShopCache() {
  memo.clear();
}
function memoShop(storefrontId: string): Promise<Shop> {
  const entry = memo.get(storefrontId) ?? { at: 0 };
  memo.set(storefrontId, entry);
  const fresh = entry.value && Date.now() - entry.at < REVALIDATE_SECONDS * 1000;
  if (!fresh && !entry.pending) {
    entry.pending = fetchShop(storefrontId)
      .then((v) => {
        if (memo.get(storefrontId) === entry) Object.assign(entry, { value: v, at: Date.now() });
        return v;
      })
      .finally(() => { entry.pending = undefined; });
    entry.pending.catch(() => {}); // a failed background refresh keeps the stale value
  }
  return entry.value ? Promise.resolve(entry.value) : entry.pending!;
}

let warned = false;
export const getShop = cache(async (storefrontId: string): Promise<Shop> => {
  if (shopConfigured()) {
    try {
      return await memoShop(storefrontId);
    } catch (e) {
      if (!warned) {
        warned = true;
        console.warn(`[shop] backend unavailable (${(e as Error).message}); using the imported catalog snapshot`);
      }
    }
  }
  const c = getCatalog(storefrontId);
  return { products: c.products, collections: c.collections, live: false };
});

export async function findProduct(storefrontId: string, handle: string) {
  return (await getShop(storefrontId)).products.find((p) => p.handle === handle);
}

export async function findCollection(storefrontId: string, handle: string) {
  return (await getShop(storefrontId)).collections.find((c) => c.handle === handle);
}

export async function productsInCollection(storefrontId: string, c: Collection) {
  const byHandle = new Map((await getShop(storefrontId)).products.map((p) => [p.handle, p]));
  return c.productHandles.map((h) => byHandle.get(h)).filter(Boolean) as Product[];
}
