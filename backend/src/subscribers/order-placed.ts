import type { SubscriberArgs, SubscriberConfig } from "@medusajs/framework"
import { ContainerRegistrationKeys, Modules } from "@medusajs/framework/utils"
import { addressBlock, BRAND, esc, layout, money, orderTable, stringsFor, type OrderForEmail } from "../lib/emails"

/** Order confirmation for the customer, and a heads-up for the shop. */
export default async function orderPlaced({ event: { data }, container }: SubscriberArgs<{ id: string }>) {
  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  const notifications = container.resolve(Modules.NOTIFICATION)
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)

  const {
    data: [order],
  } = await query.graph({
    entity: "order",
    fields: [
      "id", "display_id", "email", "currency_code", "locale", "total", "item_total", "shipping_total", "discount_total",
      "items.*", "shipping_address.*", "shipping_methods.name",
    ],
    filters: { id: data.id },
  })
  if (!order) return
  const o = order as unknown as OrderForEmail & { id: string }
  const s = stringsFor(o.locale)
  const name = o.shipping_address?.first_name ?? ""

  const customerHtml = layout(
    s.orderSubject(o.display_id),
    `<h1 style="font-family:Georgia,serif;font-weight:normal;font-size:24px;margin:0 0 12px">${s.orderTitle}</h1>
<p>${esc(s.orderIntro(name))}</p>
<p style="color:#7a6a5d">${s.orderNo} ${o.display_id}</p>
${orderTable(o, s)}${addressBlock(o, s)}<p>${s.timing}</p><p>${s.questions}</p>`
  )
  try {
    await notifications.createNotifications({
      to: o.email,
      channel: "email",
      template: "order-placed",
      data: { order_id: o.id, reply_to: process.env.STORE_EMAIL },
      content: { subject: s.orderSubject(o.display_id), html: customerHtml },
    })
  } catch (e) {
    logger.error(`Order confirmation email failed for order ${o.display_id}: ${(e as Error).message}`)
  }

  const shopEmail = process.env.STORE_EMAIL
  if (shopEmail) {
    const admin = `${(process.env.MEDUSA_BACKEND_URL || "http://localhost:9000").replace(/\/$/, "")}/app/orders/${o.id}`
    const fr = stringsFor("fr")
    try {
      await notifications.createNotifications({
        to: shopEmail,
        channel: "email",
        template: "order-placed-admin",
        data: { order_id: o.id, reply_to: o.email },
        content: {
          subject: `Nouvelle commande n° ${o.display_id} — ${money(o.total, o.currency_code, "fr-FR")}`,
          html: layout(
            `Nouvelle commande ${o.display_id}`,
            `<p>Nouvelle commande de <strong>${esc(o.email)}</strong>.</p>${orderTable(o, fr)}${addressBlock(o, fr)}<p><a href="${admin}">Ouvrir la commande dans l’admin ${esc(BRAND)}</a></p>`
          ),
        },
      })
    } catch (e) {
      logger.error(`Shop notification email failed for order ${o.display_id}: ${(e as Error).message}`)
    }
  }
}

export const config: SubscriberConfig = { event: "order.placed" }
