/**
 * Normalized catalog schema. Produced by scripts/import.ts, consumed by the
 * storefront. Prices and availability are snapshots taken at capture time.
 * Fields the source does not provide are `null` (never invented).
 */

export type Storefront = {
  /** Route segment in this storefront ("fr" is served at "/"). */
  id: string;
  /** Source path prefix on the imported store ("" for the default store). */
  sourcePrefix: string;
  lang: string;
  country: string;
  currency: string;
  label: string;
  hreflang: string;
};

export type Media = {
  /** Local web-ready derivative (public path) or null if not available offline. */
  src: string | null;
  /** Smaller derivative for grids. */
  srcSmall: string | null;
  /** Original source URL (kept for provenance / fallback). */
  sourceUrl: string;
  width: number | null;
  height: number | null;
  alt: string | null;
};

export type Price = { amount: number; currency: string };

export type Variant = {
  id: number | string;
  title: string;
  /** Localized option values, in option order. */
  options: string[];
  sku: string | null;
  price: Price | null;
  compareAtPrice: Price | null;
  available: boolean | null;
  /** Parsed from the size option where present (cm). */
  dimensions: { widthCm: number; lengthCm: number } | null;
  imageIndex: number | null;
};

export type ProductOption = {
  name: string;
  /** Stable, language-independent key used for filters ("size", "fringes", …). */
  key: string;
  values: string[];
};

export type Product = {
  id: number | string;
  handle: string;
  /** Path on the source storefront (for redirects / provenance). */
  sourcePath: string;
  title: string;
  descriptionHtml: string;
  excerpt: string;
  seoTitle: string | null;
  seoDescription: string | null;
  vendor: string | null;
  /** Source product type (Tapis / Decoration / zellige) → normalized kind. */
  productType: string | null;
  kind: "rug" | "decor" | "zellige" | "other";
  /** Localized Shopify taxonomy category (e.g. "Teppiche"). */
  category: string | null;
  tags: string[];
  materials: string[];
  styles: string[];
  colors: string[];
  /** Free-text dimension lines found in the description (decor items). */
  dimensionNotes: string[];
  options: ProductOption[];
  variants: Variant[];
  images: Media[];
  priceMin: Price | null;
  priceMax: Price | null;
  available: boolean | null;
  collections: string[];
  publishedAt: string | null;
  createdAt: string | null;
  /** Locale ids that have this product (for hreflang). */
  translations: Record<string, string>;
};

export type Collection = {
  id: number | null;
  handle: string;
  sourcePath: string;
  title: string;
  descriptionHtml: string;
  seoTitle: string | null;
  seoDescription: string | null;
  image: Media | null;
  /** Ordered product handles (source "manual"/default sort order). */
  productHandles: string[];
  kind: "line" | "category" | "all";
  translations: Record<string, string>;
};

export type ContentPage = {
  handle: string;
  sourcePath: string;
  title: string;
  bodyHtml: string;
  excerpt: string;
  seoTitle: string | null;
  seoDescription: string | null;
  image: Media | null;
  /** The source page had a form (contact, bespoke request…), kept inactive. */
  hasForm: boolean;
  formFields: { name: string; label: string; type: string; required: boolean }[];
  translations: Record<string, string>;
};

export type Article = ContentPage & {
  blogHandle: string;
  publishedAt: string | null;
  dateLabel: string | null;
  author: string | null;
  tags: string[];
};

export type Policy = {
  handle: string;
  sourcePath: string;
  title: string;
  bodyHtml: string;
  translations: Record<string, string>;
};

export type HomeCopy = {
  seoTitle: string | null;
  seoDescription: string | null;
  /** Text reused from the source homepage, keyed by source section type, in order. */
  sections: { type: string; texts: string[]; image: Media | null; products: string[]; collections: string[] }[];
};

export type LocaleCatalog = {
  storefront: Storefront;
  capturedAt: string;
  home: HomeCopy;
  blogTitle: string | null;
  products: Product[];
  collections: Collection[];
  pages: ContentPage[];
  articles: Article[];
  policies: Policy[];
};

export type SearchDoc = {
  h: string; // handle
  t: string; // title
  k: string; // kind
  c: string; // collection titles
  x: string; // extra text (tags, materials, styles, colours)
  p: number | null; // min price
  img: string | null;
  type: "product" | "collection" | "article" | "page";
};

export type Redirect = { from: string; to: string; permanent: boolean; reason: string };
