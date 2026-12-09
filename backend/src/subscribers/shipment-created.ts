import type { SubscriberArgs, SubscriberConfig } from "@medusajs/framework"
import { ContainerRegistrationKeys, Modules } from "@medusajs/framework/utils"
import { addressBlock, esc, layout, stringsFor, type OrderForEmail } from "../lib/emails"

/** "Your order is on its way", with tracking, when a shipment is marked as sent in the admin. */
export default async function shipmentCreated({ event: { data }, container }: SubscriberArgs<{ id: string; no_notification?: boolean }>) {
  if (data.no_notification) return
  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  const notifications = container.resolve(Modules.NOTIFICATION)
  const {
    data: [ful],
  } = await query.graph({
    entity: "fulfillment",
    fields: ["id", "labels.*", "order.id", "order.display_id", "order.email", "order.locale", "order.currency_code", "order.shipping_address.*"],
    filters: { id: data.id },
  })
  const order = (ful as unknown as { order?: OrderForEmail & { id: string } })?.order
  if (!order?.email) return
  const s = stringsFor(order.locale)
  const labels = ((ful as unknown as { labels?: { tracking_number?: string; tracking_url?: string }[] }).labels ?? []).filter((l) => l.tracking_number || l.tracking_url)
  const tracking = labels
    .map((l) => (l.tracking_url && /^https?:\/\//.test(l.tracking_url) ? `<a href="${esc(l.tracking_url)}">${esc(l.tracking_number || l.tracking_url)}</a>` : esc(l.tracking_number)))
    .join("<br>")
  await notifications.createNotifications({
    to: order.email,
    channel: "email",
    template: "shipment-created",
    data: { order_id: order.id, reply_to: process.env.STORE_EMAIL },
    content: {
      subject: s.shippedSubject(order.display_id),
      html: layout(
        s.shippedSubject(order.display_id),
        `<p>${s.shippedIntro}</p><p style="color:#7a6a5d">${s.orderNo} ${order.display_id}</p>${tracking ? `<p><strong>${s.tracking}</strong><br>${tracking}</p>` : ""}${addressBlock(order, s)}<p>${s.questions}</p>`
      ),
    },
  })
}

export const config: SubscriberConfig = { event: "shipment.created" }
