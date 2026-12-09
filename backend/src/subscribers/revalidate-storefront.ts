import type { SubscriberArgs, SubscriberConfig } from "@medusajs/framework"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"

/**
 * Tells the storefront to refresh its cached catalog when products, prices,
 * collections or translations change in the admin (otherwise it refreshes
 * within 5 minutes anyway). Several changes in a row trigger one refresh.
 */
let timer: NodeJS.Timeout | null = null

export default async function revalidateStorefront({ container }: SubscriberArgs<unknown>) {
  const url = process.env.STOREFRONT_URL
  const secret = process.env.REVALIDATE_SECRET
  if (!url || !secret) return
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)
  if (timer) clearTimeout(timer)
  timer = setTimeout(async () => {
    timer = null
    try {
      const res = await fetch(`${url.replace(/\/$/, "")}/api/revalidate`, { method: "POST", headers: { "x-revalidate-secret": secret } })
      if (!res.ok) logger.warn(`Storefront refresh failed: HTTP ${res.status}`)
    } catch (e) {
      logger.warn(`Storefront refresh failed: ${(e as Error).message}`)
    }
  }, 3000)
}

export const config: SubscriberConfig = {
  event: [
    "product.created", "product.updated", "product.deleted",
    "product-variant.created", "product-variant.updated", "product-variant.deleted",
    "product-collection.created", "product-collection.updated", "product-collection.deleted",
    "product-category.created", "product-category.updated", "product-category.deleted",
    "translation.created", "translation.updated", "translation.deleted",
    "price-list.created", "price-list.updated", "price-list.deleted",
    "inventory-level.updated", "inventory-item.updated",
  ],
}
