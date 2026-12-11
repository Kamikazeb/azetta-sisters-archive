/**
 * Loads the imported catalog (../data/catalog/*.json, produced by the
 * storefront's `npm run import`) into Medusa:
 *
 *   store, sales channel, publishable key, 4 regions (EUR, USD, CAD, CHF),
 *   tax regions, stock location, shipping options, product collections
 *   (rug lines), categories, products with variants, prices in every
 *   currency, images, and translations for every language.
 *
 * Safe to run again: existing setup is reused and products whose handle
 * already exists are skipped (so edits made in the admin are never
 * overwritten). Run with:  npm run seed
 */
import fs from "node:fs"
import path from "node:path"
import type { ExecArgs } from "@medusajs/framework/types"
import { ContainerRegistrationKeys, Modules, ProductStatus } from "@medusajs/framework/utils"
import {
  createApiKeysWorkflow,
  createCollectionsWorkflow,
  createProductCategoriesWorkflow,
  createProductsWorkflow,
  createRegionsWorkflow,
  createSalesChannelsWorkflow,
  createShippingOptionsWorkflow,
  createStockLocationsWorkflow,
  createTaxRegionsWorkflow,
  linkSalesChannelsToApiKeyWorkflow,
  linkSalesChannelsToStockLocationWorkflow,
  updateRegionsWorkflow,
  updateStoresWorkflow,
} from "@medusajs/medusa/core-flows"

// ---- catalog types (subset of src/lib/types.ts in the storefront) ----
type Media = { src: string | null; srcSmall: string | null; alt: string | null }
type Price = { amount: number; currency: string }
type Variant = {
  id: number
  title: string
  options: string[]
  sku: string | null
  price: Price | null
  available: boolean | null
  dimensions: { widthCm: number; lengthCm: number } | null
  imageIndex: number | null
}
type Product = {
  id: number
  handle: string
  sourcePath: string
  title: string
  descriptionHtml: string
  seoTitle: string | null
  seoDescription: string | null
  productType: string | null
  kind: string
  category: string | null
  tags: string[]
  materials: string[]
  styles: string[]
  colors: string[]
  dimensionNotes: string[]
  options: { name: string; key: string; values: string[] }[]
  variants: Variant[]
  images: Media[]
  collections: string[]
  publishedAt: string | null
  createdAt: string | null
}
type Collection = {
  handle: string
  title: string
  descriptionHtml: string
  seoTitle: string | null
  seoDescription: string | null
  image: Media | null
  productHandles: string[]
  kind: "line" | "category" | "all"
}
type Catalog = { products: Product[]; collections: Collection[] }
type Storefront = { id: string; lang: string; country: string; currency: string }

/** Storefront language → Medusa locale. French is the base language (untranslated fields). */
export const LOCALES: Record<string, string> = {
  en: "en-GB",
  de: "de-DE",
  es: "es-ES",
  it: "it-IT",
  nl: "nl-NL",
  pl: "pl-PL",
  sv: "sv-SE",
  da: "da-DK",
}

const EU = [
  "at", "be", "bg", "hr", "cy", "cz", "dk", "ee", "fi", "fr", "de", "gr", "hu", "ie",
  "it", "lv", "lt", "lu", "mt", "nl", "pl", "pt", "ro", "sk", "si", "es", "se",
]
// The source's terms: "Tarakna Sisters livre en France, dans l’Union européenne et au Maroc."
const REGIONS = [
  { name: "Europe & Maroc", currency_code: "eur", countries: [...EU, "ma"], storefronts: ["fr", "en", "de", "es", "it", "nl", "pl", "sv", "da"] },
  { name: "United States", currency_code: "usd", countries: ["us"], storefronts: ["en-us"] },
  { name: "Canada", currency_code: "cad", countries: ["ca"], storefronts: ["en-ca", "fr-ca"] },
  { name: "Suisse", currency_code: "chf", countries: ["ch"], storefronts: ["fr-ch"] },
]
/** Source storefront that carries each currency's prices. */
const PRICE_SOURCE: Record<string, string> = { eur: "fr", usd: "en-us", cad: "en-ca", chf: "fr-ch" }

export default async function seed({ container, args }: ExecArgs) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)
  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  const link = container.resolve(ContainerRegistrationKeys.LINK)
  const storeService = container.resolve(Modules.STORE)
  const regionService = container.resolve(Modules.REGION)
  const fulfillment = container.resolve(Modules.FULFILLMENT)
  const productService = container.resolve(Modules.PRODUCT)
  const translations = container.resolve(Modules.TRANSLATION)
  const taxService = container.resolve(Modules.TAX)
  const salesChannelService = container.resolve(Modules.SALES_CHANNEL)
  const apiKeyService = container.resolve(Modules.API_KEY)
  const stockLocationService = container.resolve(Modules.STOCK_LOCATION)

  const catalogDir = path.resolve(process.env.CATALOG_DIR || "../data/catalog")
  // Catalog photos stay on the website (public/media); products point at them there, so the
  // backend stores no copies and nothing is lost when the backend's folder is rebuilt.
  const mediaBase = (process.env.SEED_MEDIA_BASE_URL || process.env.STOREFRONT_URL || "http://localhost:3000").replace(/\/$/, "")
  const limit = Number(process.env.SEED_LIMIT || args?.find((a) => /^limit=/.test(a))?.split("=")[1] || 0)

  const index = JSON.parse(fs.readFileSync(path.join(catalogDir, "index.json"), "utf8")) as { storefronts: Storefront[] }
  const catalogs: Record<string, Catalog> = {}
  for (const sf of index.storefronts) {
    catalogs[sf.id] = JSON.parse(fs.readFileSync(path.join(catalogDir, `${sf.id}.json`), "utf8"))
  }
  const base = catalogs.fr

  const mediaUrl = (src: string | null) => (src ? `${mediaBase}${src}` : null)

  // ---------- store, sales channel, publishable key ----------
  let [channel] = await salesChannelService.listSalesChannels({ name: "Tarakna Sisters website" })
  if (!channel) {
    const { result } = await createSalesChannelsWorkflow(container).run({
      input: { salesChannelsData: [{ name: "Tarakna Sisters website", description: "The storefront" }] },
    })
    channel = result[0]
  }

  let [store] = await storeService.listStores()
  if (!store) {
    store = await storeService.createStores({ name: "Tarakna Sisters" })
  }
  await updateStoresWorkflow(container).run({
    input: {
      selector: { id: store.id },
      update: {
        name: "Tarakna Sisters",
        default_sales_channel_id: channel.id,
        supported_currencies: [
          { currency_code: "eur", is_default: true, is_tax_inclusive: true },
          { currency_code: "usd", is_tax_inclusive: true },
          { currency_code: "cad", is_tax_inclusive: true },
          { currency_code: "chf", is_tax_inclusive: true },
        ],
        supported_locales: [{ locale_code: "fr-FR" }, ...Object.values(LOCALES).map((locale_code) => ({ locale_code }))],
      } as never,
    },
  })

  let [key] = await apiKeyService.listApiKeys({ title: "Storefront", type: "publishable" })
  if (!key) {
    const { result } = await createApiKeysWorkflow(container).run({
      input: { api_keys: [{ title: "Storefront", type: "publishable", created_by: "" }] },
    })
    key = result[0]
    await linkSalesChannelsToApiKeyWorkflow(container).run({ input: { id: key.id, add: [channel.id] } })
  }

  // ---------- regions & taxes ----------
  const { data: providers } = await query.graph({ entity: "payment_provider", fields: ["id", "is_enabled"] })
  const paymentProviders = providers.filter((p) => p.is_enabled && p.id !== "pp_system_default").map((p) => p.id)
  if (!paymentProviders.length) {
    logger.warn("No payment provider configured (set PAYPAL_CLIENT_ID / PAYPAL_CLIENT_SECRET). Regions are created without one; add PayPal in Settings → Regions once configured.")
  }
  const regions: Record<string, string> = {}
  for (const r of REGIONS) {
    const [existing] = await regionService.listRegions({ currency_code: r.currency_code })
    if (existing) {
      regions[r.currency_code] = existing.id
      // Payment keys added after the first run: attach the new providers to existing regions.
      const { data: [withProviders] } = await query.graph({ entity: "region", fields: ["payment_providers.id"], filters: { id: existing.id } })
      const current = ((withProviders as { payment_providers?: { id: string }[] } | undefined)?.payment_providers ?? []).map((p) => p.id)
      const missing = paymentProviders.filter((id) => !current.includes(id))
      if (missing.length) {
        await updateRegionsWorkflow(container).run({
          input: { selector: { id: existing.id }, update: { payment_providers: [...current, ...missing] } },
        })
        logger.info(`Region ${r.name}: payment providers ${missing.join(", ")} added`)
      }
      continue
    }
    const { result } = await createRegionsWorkflow(container).run({
      input: {
        regions: [
          {
            name: r.name,
            currency_code: r.currency_code,
            countries: r.countries,
            automatic_taxes: true,
            is_tax_inclusive: true,
            payment_providers: paymentProviders,
            metadata: { storefronts: r.storefronts },
          } as never,
        ],
      },
    })
    regions[r.currency_code] = result[0].id
    logger.info(`Region ${r.name} created`)
  }
  const existingTax = new Set((await taxService.listTaxRegions({ parent_id: null } as never)).map((t) => t.country_code))
  const allCountries = REGIONS.flatMap((r) => r.countries).filter((c) => !existingTax.has(c))
  if (allCountries.length) {
    // Rates are 0 % until set in Settings → Tax Regions (prices are tax-inclusive, so
    // the amount a customer pays never changes; only the tax shown on invoices does).
    await createTaxRegionsWorkflow(container).run({
      input: allCountries.map((country_code) => ({
        country_code,
        provider_id: "tp_system",
        default_tax_rate: { name: country_code === "fr" ? "TVA" : "VAT", code: "default", rate: 0 },
      })) as never,
    })
  }

  // ---------- stock location & shipping ----------
  let [location] = await stockLocationService.listStockLocations({ name: "Atelier Tarakna Sisters" })
  const { data: profiles } = await query.graph({ entity: "shipping_profile", fields: ["id", "type"] })
  const shippingProfile = profiles.find((p) => p.type === "default") ?? profiles[0]
  if (!location) {
    const { result } = await createStockLocationsWorkflow(container).run({
      input: {
        locations: [
          {
            name: "Atelier Tarakna Sisters",
            address: {
              address_1: "38 avenue des écoles militaires, Hameaux de la Torse B2",
              city: "Aix-en-Provence",
              postal_code: "13100",
              country_code: "FR",
            },
          },
        ],
      },
    })
    location = result[0]
    await link.create({
      [Modules.STOCK_LOCATION]: { stock_location_id: location.id },
      [Modules.FULFILLMENT]: { fulfillment_provider_id: "manual_manual" },
    })
    await linkSalesChannelsToStockLocationWorkflow(container).run({ input: { id: location.id, add: [channel.id] } })

    const zones = [
      { name: "France", countries: ["fr"], currency: "eur", option: "Livraison offerte", code: "free-france" },
      { name: "Union européenne & Maroc", countries: [...EU.filter((c) => c !== "fr"), "ma"], currency: "eur", option: "Livraison standard", code: "standard" },
      { name: "United States", countries: ["us"], currency: "usd", option: "Standard shipping", code: "standard" },
      { name: "Canada", countries: ["ca"], currency: "cad", option: "Standard shipping", code: "standard" },
      { name: "Suisse", countries: ["ch"], currency: "chf", option: "Livraison standard", code: "standard" },
    ]
    const set = await fulfillment.createFulfillmentSets({
      name: "Livraisons de l'atelier",
      type: "shipping",
      service_zones: zones.map((z) => ({
        name: z.name,
        geo_zones: z.countries.map((country_code) => ({ type: "country" as const, country_code })),
      })),
    })
    await link.create({
      [Modules.STOCK_LOCATION]: { stock_location_id: location.id },
      [Modules.FULFILLMENT]: { fulfillment_set_id: set.id },
    })
    await createShippingOptionsWorkflow(container).run({
      input: zones.map((z, i) => ({
        name: z.option,
        price_type: "flat",
        provider_id: "manual_manual",
        service_zone_id: set.service_zones.find((s) => s.name === z.name)!.id,
        shipping_profile_id: shippingProfile.id,
        type: {
          label: z.option,
          description: z.code === "free-france" ? "Livraison offerte en France" : "Tarif à définir dans l'admin",
          code: z.code,
        },
        // Only France's (free) rate is known from the source; set the others in the admin.
        prices: [{ currency_code: z.currency, amount: 0 }],
        rules: [
          { attribute: "enabled_in_store", value: "true", operator: "eq" },
          { attribute: "is_return", value: "false", operator: "eq" },
        ],
      })) as never,
    })
    logger.info("Stock location and shipping options created")
  }

  // ---------- collections (rug lines) & categories ----------
  const localeCatalogs = Object.entries(LOCALES).map(([lang, locale]) => ({ lang, locale, catalog: catalogs[lang] }))
  const seoFor = <T extends { handle: string; seoTitle: string | null; seoDescription: string | null }>(
    handle: string,
    pick: (c: Catalog) => T[]
  ) => {
    const out: Record<string, { title: string | null; description: string | null }> = {}
    for (const [lang, c] of Object.entries(catalogs)) {
      if (lang.includes("-")) continue
      const item = pick(c).find((x) => x.handle === handle)
      if (item && (item.seoTitle || item.seoDescription)) out[lang] = { title: item.seoTitle, description: item.seoDescription }
    }
    return out
  }

  const collectionIds: Record<string, string> = {}
  const categoryIds: Record<string, string> = {}
  const translationRows: { reference: string; reference_id: string; locale_code: string; translations: Record<string, string> }[] = []

  const existingCollections = await productService.listProductCollections({}, { take: 1000 })
  const existingCategories = await productService.listProductCategories({}, { take: 1000 })
  for (const c of base.collections) {
    if (c.kind === "all") continue
    const metadata = {
      image: mediaUrl(c.image?.src ?? null),
      image_alt: c.image?.alt ?? null,
      description_html: c.descriptionHtml,
      seo: seoFor(c.handle, (x) => x.collections),
      product_order: c.productHandles,
    }
    if (c.kind === "line") {
      const found = existingCollections.find((x) => x.handle === c.handle)
      if (found) {
        collectionIds[c.handle] = found.id
        continue
      }
      const { result } = await createCollectionsWorkflow(container).run({
        input: { collections: [{ title: c.title, handle: c.handle, metadata }] },
      })
      collectionIds[c.handle] = result[0].id
      for (const { locale, catalog } of localeCatalogs) {
        const t = catalog.collections.find((x) => x.handle === c.handle)
        if (t) translationRows.push({ reference: "product_collection", reference_id: result[0].id, locale_code: locale, translations: { title: t.title } })
      }
    } else {
      const found = existingCategories.find((x) => x.handle === c.handle)
      if (found) {
        categoryIds[c.handle] = found.id
        continue
      }
      const { result } = await createProductCategoriesWorkflow(container).run({
        input: {
          product_categories: [
            { name: c.title, handle: c.handle, description: c.descriptionHtml.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim(), is_active: true, is_internal: false, metadata },
          ],
        },
      })
      categoryIds[c.handle] = result[0].id
      for (const { locale, catalog } of localeCatalogs) {
        const t = catalog.collections.find((x) => x.handle === c.handle)
        if (t)
          translationRows.push({
            reference: "product_category",
            reference_id: result[0].id,
            locale_code: locale,
            translations: { name: t.title, description: t.descriptionHtml.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim() },
          })
      }
    }
  }

  // ---------- products ----------
  const existingHandles = new Set((await productService.listProducts({}, { select: ["handle"], take: 100000 })).map((p) => p.handle))
  const rank = new Map((base.collections.find((c) => c.kind === "all")?.productHandles ?? []).map((h, i) => [h, i]))
  let todo = base.products.filter((p) => !existingHandles.has(p.handle))
  if (limit) todo = todo.slice(0, limit)
  logger.info(`Creating ${todo.length} products (${existingHandles.size} already exist)…`)

  const variantPrice = (handle: string, variantId: number, currency: string) => {
    const src = catalogs[PRICE_SOURCE[currency]]
    const p = src?.products.find((x) => x.handle === handle)
    const v = p?.variants.find((x) => x.id === variantId)
    return v?.price && v.price.currency.toLowerCase() === currency ? v.price.amount : null
  }

  const types = new Map<string, string>()
  for (const t of await productService.listProductTypes({}, { take: 1000 })) types.set(t.value, t.id)
  for (const value of new Set(todo.map((p) => p.productType).filter(Boolean) as string[])) {
    if (!types.has(value)) types.set(value, (await productService.createProductTypes({ value })).id)
  }

  // Some source variants share a SKU; Medusa requires unique ones. The first keeps it.
  const usedSkus = new Set(
    (await productService.listProductVariants({}, { select: ["sku"], take: 1000000 })).map((v) => v.sku).filter(Boolean)
  )
  const uniqueSku = (sku: string | null) => {
    if (!sku || usedSkus.has(sku)) return undefined
    usedSkus.add(sku)
    return sku
  }

  const BATCH = 20
  for (let i = 0; i < todo.length; i += BATCH) {
    const batch = todo.slice(i, i + BATCH)
    const input = batch.map((p) => {
      // Medusa needs at least one option; single-variant products get a hidden "Default" one.
      const opts = p.options.length ? p.options : [{ name: "Default", key: "default", values: ["Default"] }]
      const optionTitles = opts.map((o) => o.name)
      return {
        title: p.title,
        handle: p.handle,
        description: p.descriptionHtml,
        status: ProductStatus.PUBLISHED,
        thumbnail: mediaUrl(p.images[0]?.src ?? null) ?? undefined,
        images: p.images.filter((m) => m.src).map((m) => ({ url: mediaUrl(m.src)!, metadata: { alt: m.alt } })),
        type_id: p.productType ? types.get(p.productType) : undefined,
        collection_id: p.collections.map((h) => collectionIds[h]).find(Boolean),
        category_ids: p.collections.map((h) => categoryIds[h]).filter(Boolean),
        sales_channels: [{ id: channel.id }],
        shipping_profile_id: shippingProfile.id,
        material: p.materials.join(", ") || undefined,
        options: opts.map((o) => ({ title: o.name, values: [...new Set(o.values)] })),
        variants: p.variants.map((v, vi) => ({
          title: v.title,
          sku: uniqueSku(v.sku),
          manage_inventory: false,
          variant_rank: vi,
          options: Object.fromEntries(optionTitles.map((t, oi) => [t, p.options.length ? v.options[oi] : "Default"])),
          prices: (["eur", "usd", "cad", "chf"] as const)
            .map((currency_code) => ({ currency_code, amount: variantPrice(p.handle, v.id, currency_code) }))
            .filter((x): x is { currency_code: "eur"; amount: number } => x.amount !== null),
          metadata: {
            source_id: v.id,
            source_sku: v.sku,
            width_cm: v.dimensions?.widthCm ?? null,
            length_cm: v.dimensions?.lengthCm ?? null,
            image_index: v.imageIndex,
          },
        })),
        metadata: {
          source_id: p.id,
          source_path: p.sourcePath,
          kind: p.kind,
          materials: p.materials,
          colors: p.colors,
          styles: p.styles,
          dimension_notes: p.dimensionNotes,
          option_keys: Object.fromEntries(opts.map((o) => [o.name, o.key])),
          rank: rank.get(p.handle) ?? 9999,
          seo: seoFor(p.handle, (c) => c.products),
          tags: p.tags,
          published_at: p.publishedAt,
        },
      }
    })
    await createProductsWorkflow(container).run({ input: { products: input as never } })

    // translations: product, options, option values, variants
    const created = await productService.listProducts(
      { handle: batch.map((p) => p.handle) },
      { relations: ["options", "options.values", "variants", "variants.options"], take: BATCH }
    )
    for (const p of batch) {
      const mp = created.find((x) => x.handle === p.handle)
      if (!mp) continue
      const keys = (mp.metadata?.option_keys ?? {}) as Record<string, string>
      const order = Object.keys(keys)
      const option_order = [...mp.options]
        .sort((a, b) => order.indexOf(a.title) - order.indexOf(b.title))
        .map((o) => ({ id: o.id, key: keys[o.title] ?? o.title.toLowerCase() }))
      await productService.updateProducts(mp.id, { metadata: { ...mp.metadata, option_order } })
      for (const { locale, catalog } of localeCatalogs) {
        const t = catalog.products.find((x) => x.handle === p.handle)
        if (!t) continue
        translationRows.push({ reference: "product", reference_id: mp.id, locale_code: locale, translations: { title: t.title, description: t.descriptionHtml } })
        p.options.forEach((o, oi) => {
          const mo = mp.options.find((x) => x.title === o.name)
          const to = t.options[oi]
          if (!mo || !to) return
          if (to.name !== o.name) translationRows.push({ reference: "product_option", reference_id: mo.id, locale_code: locale, translations: { title: to.name } })
          o.values.forEach((val, vi) => {
            const mv = mo.values.find((x) => x.value === val)
            const tv = to.values[vi]
            if (mv && tv && tv !== val) translationRows.push({ reference: "product_option_value", reference_id: mv.id, locale_code: locale, translations: { value: tv } })
          })
        })
        p.variants.forEach((v) => {
          const mv = mp.variants.find((x) => (x.metadata as { source_id?: number } | null)?.source_id === v.id)
          const tv = t.variants.find((x) => x.id === v.id)
          if (mv && tv && tv.title !== v.title) translationRows.push({ reference: "product_variant", reference_id: mv.id, locale_code: locale, translations: { title: tv.title } })
        })
      }
    }
    if (translationRows.length > 500 || i + BATCH >= todo.length) await flushTranslations()
    logger.info(`  ${Math.min(i + BATCH, todo.length)}/${todo.length}`)
  }
  await flushTranslations()

  async function flushTranslations() {
    if (!translationRows.length) return
    const rows = translationRows.splice(0)
    for (let j = 0; j < rows.length; j += 500) await translations.createTranslations(rows.slice(j, j + 500))
  }

  logger.info("──────────────────────────────────────────────")
  logger.info("Seed finished.")
  logger.info(`Publishable API key (storefront NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY): ${key.token}`)
  logger.info(`Regions: ${JSON.stringify(regions)}`)
  logger.info("──────────────────────────────────────────────")
}
