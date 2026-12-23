# Tarakna Sisters — editorial storefront

A new storefront for **Tarakna Sisters** — handwoven Berber rugs and Moroccan home decor — built with **Next.js 15 + TypeScript**. The full public catalog and published content from all **13 regional storefronts** of the previous site (www.azettasisters.com, the import source) is carried over by a repeatable importer, and the site gets a new editorial design of its own.

The shop runs on its own **[Medusa](https://medusajs.com) backend** (`backend/`), with **PayPal** checkout, customer accounts, promotions, order emails in 9 languages and an admin dashboard for orders, products, customers and messages. **To put it online, follow [docs/HOSTINGER-BUSINESS.md](docs/HOSTINGER-BUSINESS.md)** (Hostinger Business hosting + Supabase, no terminal) **or [docs/DEPLOY.md](docs/DEPLOY.md)** (your own server).

| | |
|---|---|
| Source pages captured | **4,121** (+13 source URLs that return 404 = the archive's 4,134 entries) |
| Products | **270** × 13 storefronts = 3,510 localized product pages, 565 photographs (all local) |
| Collections | 15 (+ a generated `all`) · 91 paginated collection pages |
| Editorial | 12 pages · journal with 3 articles · 7 policies, in every storefront |
| Routes | **4,121 / 4,121** captured pages have a working route at their original URL (`reports/routes.md`) |
| Browser checks | **34 / 34** pass on desktop and mobile (`reports/browser-checks.md`) |
| Shop flow | **14 / 14**: bag, discount code, checkout, PayPal, confirmation, accounts, forms, USD pricing (`scripts/e2e-shop.ts`) |

![Homepage](docs/screenshots/desktop-home.webp)

## Quick start

```bash
npm install
npm run build      # statically generates ~4,100 pages
npm start          # http://localhost:3000
```

Without backend settings (`.env.local`, see `.env.example`), the site builds from the imported catalog in `data/catalog/` and shows ordering as unavailable. With the backend running (see [`backend/README.md`](backend/README.md)), products, prices and collections come from it and refresh every 5 minutes, or immediately when edited in the admin.

The repository already includes the imported catalog (`data/catalog/`), the web-ready photography (`public/media/`) and the search indexes (`public/search/`), so you can build without network access or the archive. For development, run `npm run dev`.

Requires Node 20 or later.

## How it fits together

```
 azettasisters.com ──capture──▶ archive/  ──import──▶ data/catalog/*.json ──▶ Next.js storefront
  (or Azetta-Sisters-offline.zip)  (git-ignored)        public/media/**          (src/app)
                                                        public/search/*.json
                                                        reports/coverage.*
```

The storefront reads only the normalized files. Refreshing the catalog never touches the design, and you can redesign the storefront without re-importing.

### 1. Capture: `npm run capture`

`scripts/capture.ts` produces an offline archive in `archive/`, using the same layout as `Azetta-Sisters-offline.zip`:

- `capture-manifest.json`: one entry per captured URL (locale, page type, HTTP status, file)
- `_source/html/…`: raw HTML for every page
- `_source/json/…`: storefront JSON (products, collections, collection membership, product media)
- `_assets/…`: original photography

It picks its source in this order:

1. `--zip path/to.zip`
2. `./Azetta-Sisters-offline.zip`
3. The `Azetta-Sisters-offline.zip` asset from the repository's GitHub Releases (through `gh`)
4. A live crawl of the site:
   - all 13 localized sitemaps
   - the homepage, collections index, journal and policy pages of each storefront
   - every internal link and every `?page=N` of collection pagination it finds

Use `--live` to force a crawl and `--refresh` to download files again. Runs are resumable.

> The crawler uses `undici.request` rather than `fetch()`. `fetch()` always sends `accept-language`, which makes Shopify geo-redirect every storefront (for example `/de/…` to `/en-us/…`). Every captured page is also checked against its canonical URL, so a page served from the wrong storefront is rejected.

The archive is git-ignored (`archive/`, `*.zip`), so the full archive never enters Git history.

### 2. Import: `npm run import`

`scripts/import.ts` parses the archive and writes:

- **`data/catalog/<locale>.json`**: the complete catalog for one storefront: products, collections, pages, articles, policies, plus homepage copy reused from the source. The schema is in `src/lib/types.ts`.
- **`data/catalog/index.json`**: the 13 storefronts (language, country, currency, hreflang) and the capture date.
- **`data/catalog/redirects.json`**: redirects for source paths that changed (applied by `src/middleware.ts`).
- **`public/media/**`**: WebP derivatives of every photo (1280 px and 640 px). The importer re-encodes only new images. Use `--no-media` to skip encoding entirely.
- **`public/search/<locale>.json`**: client-side search indexes.
- **`reports/coverage.md` / `coverage.json`**: source vs imported counts by page type and locale, items not imported (with reasons), missing images, field gaps, and a map from every source URL to its route.

What each source field becomes:

| Field | Source |
|---|---|
| Names, descriptions (HTML, sanitized), option names and values, SEO title and description | Each storefront's localized product page, so they are in that storefront's language |
| Variant prices, currency, availability | That storefront's structured data (JSON-LD offers). EUR / USD / CAD / CHF are kept as captured |
| Variant IDs, SKUs, option structure, images, tags, product type, dates | `products.json` |
| Alt text | The storefront gallery, then the product media JSON |
| Collection membership and order | Each collection's public product listing |
| Dimensions | Parsed from the size option of each variant (cm). Decor items: measurement phrases from the title or description |
| Materials, styles, colours (used for filters) | Derived from source tags (`Laine` → wool, `Azilal`, `Beniouarain`, `Vert` …) |
| Translations | Connected by product / collection ID and handle. Each record keeps its `hreflang` alternates from the source |

**Branding.** The source still carries the former name. `scripts/lib/brand.ts` rewrites every imported string on each import:

- "Azetta Sisters" becomes "Tarakna Sisters"
- the contact email becomes `info@taraknasisters.org`
- the website domain becomes `www.taraknasisters.org`
- the paragraph explaining the old name's meaning, the old name in Tifinagh and the old Instagram handle are removed

Provenance fields (source URLs) keep the original values; they are never shown on the site. To change the brand details, edit `BRAND` in that file and run `npm run import -- --no-media`.

Prices and availability are **snapshots** of the capture date, and the product page says so. Missing source values stay `null` or empty, and the coverage report lists them. Nothing is invented.

Refresh everything with:

```bash
npm run catalog:refresh   # capture + import
npm run build
```

### 3. Storefront: `src/`

| Route | Notes |
|---|---|
| `/` · `/de` · `/en-us` · … | French (the source's default store) stays at `/`. The other 12 storefronts keep their source prefixes (`en`, `de`, `es`, `it`, `nl`, `pl`, `sv`, `da`, `en-us`, `en-ca`, `fr-ca`, `fr-ch`) |
| `/products/[handle]` | Responsive gallery: thumbnails on desktop; swipe, arrow keys and full-screen zoom on all devices. Variant picker (size, fringes) with live price, availability, dimensions and SKU. Specs, related pieces, Product JSON-LD |
| `/collections/[handle]` | Filters: type, rug line, size, material, style, colour, price band, available only. Sorting: featured, newest, price, name. 24 per page. All of it lives in the URL, so the source `?page=N` URLs keep working |
| `/collections`, `/collections/all` | Collection index, and every piece (Shopify's implicit `all` collection) |
| `/blogs/infos`, `/blogs/infos/[article]` | Journal layouts. Articles get a "shop the story" row |
| `/pages/[handle]`, `/policies/[handle]` | All editorial pages and policies |
| `/search` | Client-side search over products, collections, journal articles and pages |
| `/cart` | Bag: quantities, discount codes, totals in the storefront's currency |
| `/checkout`, `/order/[id]` | Address → delivery method → PayPal, then the order confirmation |
| `/account`, `/account/reset` | Sign in, register, password reset, order history, details |

Every source URL keeps its path. `npm run verify:routes` requests both the storefront route and the original source path for all 4,121 captured pages. Paths that changed redirect:

| From | To |
|---|---|
| `/collections/x/products/y` | `/products/y` |
| `/blogs/infos/tagged/…` | `/blogs/infos` |
| `/collections/vendors?q=…` | `/collections/all` |
| `/account/*` (Shopify account pages) | `/account` |
| `/fr/*` | `/*` |

The same rules apply under every locale prefix.

**Region & language switcher.** It lists all 13 storefronts with their currencies, and switching keeps you on the same product or page. Each page emits `hreflang` alternates and sets `<html lang>` (for example `en-US`).

**Commerce.** The bag is a Medusa cart in the storefront's region (EUR, USD, CAD or CHF). Checkout collects the address, offers the delivery methods for that country and pays with PayPal Buttons; the backend verifies the amount with PayPal before it creates the order. Customers can create an account to see their orders; orders placed while signed in are linked to it. The contact, custom-order and newsletter forms save to the backend (admin → *Messages*) and email the shop. Product data is cached for 5 minutes and refreshed by the backend on every catalog change (`/api/revalidate`). If the backend is unreachable, pages fall back to the imported snapshot and ordering is disabled.

**Search engines and AI agents.** All of this is generated from the live catalog; the shop's name, address, contact details and social profiles are in `src/lib/site.ts`.

| Address | Content |
|---|---|
| `/robots.txt`, `/sitemap.xml` | Crawl policy with content signals (search and AI answers allowed, AI training not), every indexable page of the 13 storefronts |
| `/llms.txt` | Summary of the site with links to its key pages |
| any page + `.md` (`/index.md`), or `Accept: text/markdown` | Markdown version of the page, announced in its `Link` header |
| `/mcp` | Read-only MCP server (Streamable HTTP): search the catalog, list collections, read pages. Described by `/.well-known/mcp/server-card.json` and `/.well-known/ai-catalog.json` |

Pages also carry JSON-LD (`src/lib/structured-data.ts`) and register WebMCP tools for in-browser agents (`src/components/AgentTools.tsx`). `/about` and `/contact` redirect to the matching pages.

## Design

An editorial direction for Tarakna Sisters, drawn from undyed wool and Middle Atlas earth:

- **Palette:** bone, sand, terracotta, olive, saffron, kohl (`src/app/globals.css`).
- **Type:** Fraunces (expressive display serif, with soft italic accents) paired with Manrope, both self-hosted via `@fontsource`, so the site makes no third-party font requests.
- **Layout:** an arch motif taken from Moroccan doorways frames the photography, on an asymmetric collection mosaic. The photography is large, the spacing generous, and the footer carries an oversized wordmark.
- **Accessibility:**
  - skip link
  - keyboard-operable mega menu, drawers, dialogs and gallery, with focus trapping and Escape to close
  - visible focus rings
  - 44 px touch targets
  - `prefers-reduced-motion` respected
  - live regions for result counts and the bag

Interface strings are translated for the 9 content languages (`src/lib/i18n.ts`). All catalog copy comes from the source.

| | |
|---|---|
| ![Collection with filters](docs/screenshots/desktop-collection-filtered.webp) | ![Product page](docs/screenshots/desktop-product.webp) |
| ![Journal article](docs/screenshots/desktop-article.webp) | ![Mega menu](docs/screenshots/desktop-mega-menu.webp) |

<p>
<img src="docs/screenshots/mobile-home.webp" width="24%" alt="Mobile homepage">
<img src="docs/screenshots/mobile-product.webp" width="24%" alt="Mobile product page">
<img src="docs/screenshots/mobile-menu.webp" width="24%" alt="Mobile navigation">
<img src="docs/screenshots/mobile-search.webp" width="24%" alt="Mobile search">
</p>

## Verification

```bash
npm run typecheck
npm run build && npm start &      # then, in another shell:
npm run verify:routes             # every captured page → route (writes reports/routes.md)
npm run test:e2e                  # Playwright checks, desktop + mobile (writes reports/browser-checks.md, screenshots/)
npx tsx scripts/e2e-shop.ts       # full order flow; needs the backend + PayPal mock (see backend/README.md)
```

`test:e2e` uses the `playwright` package. If your machine has no Chromium for it, run `npx playwright install chromium` once.

## Coverage and known gaps

Full details are in [`reports/coverage.md`](reports/coverage.md).

- **Pages:** every captured product, collection, collection page, editorial page, article, blog and policy page was imported in all 13 storefronts.
- **Not imported (13 URLs):** `/collections/personnalisables` in each storefront. The source site links to it, but it returns **404** on the source.
- **Images:** 0 missing. All 565 photographs are local. One source original is HEIC; the CDN converts it to a web format at capture time.
- **SKUs:** 262 of 270 products have no SKU on the source, so the field is left empty.
- **Descriptions:** 5 products (the zellige pieces) have no description on the source.
- **Materials:** 1 product has no material in its source tags or type.
- **Alt text:** the source uses French alt text in every locale. It is preserved as-is.
- **Compare-at (sale) prices:** the source exposes these only in EUR. No product currently has one.
- **Collection counts:** `collections.json` declares more products than the public listings show (for example `les-sisters-en-shineshine`: 93 declared, 84 listed). The extra products are not published to the online store, so membership follows the public listing.
- **Not migrated:** orders and customer accounts from the previous Shopify shop. Customers create a new account.
- **Not reproduced:** Shopify-only views (vendor/type filter pages and tag archives), which redirect as listed above.

## Project layout

```
scripts/
  capture.ts           archive capture (or unpack the offline ZIP)
  import.ts            archive → normalized catalog, media, search, coverage report
  verify-routes.ts     route coverage check against a running server
  browser-check.ts     Playwright desktop/mobile checks
  e2e-shop.ts          Playwright order flow against the backend
  lib/                 shared config (storefronts, URL classification) and asset keys
src/
  app/[locale]/…       routes (French is served at / via middleware)
  components/          header, gallery, variant picker, collection browser, search, bag
  lib/                 shop data (shop.ts, from the backend), backend client, catalog loaders, i18n
  middleware.ts        locale routing + redirects
backend/               Medusa shop backend + admin (see backend/README.md)
deploy/                server deploy script, PM2 and nginx config (see docs/DEPLOY.md)
docs/DEPLOY.md         putting the shop online on the dedicated server
docs/HOSTINGER-BUSINESS.md  putting it online with Hostinger Business hosting + Supabase
hosting.cjs            build/start for Hostinger Node.js apps (APP=backend runs the backend)
docs/brand/            logo files guide and the original logo images
data/catalog/          imported catalog (committed)
public/media/          imported photography (committed)
reports/               coverage, route and browser-check reports
```
