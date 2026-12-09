import type { SubscriberArgs, SubscriberConfig } from "@medusajs/framework"
import { Modules } from "@medusajs/framework/utils"
import { button, layout, storefrontPath, stringsFor } from "../lib/emails"

type Data = { entity_id: string; actor_type: string; token: string; metadata?: { locale?: string } }

/** Password-reset link for customers (storefront) and shop staff (admin). */
export default async function passwordReset({ event: { data }, container }: SubscriberArgs<Data>) {
  const notifications = container.resolve(Modules.NOTIFICATION)
  const q = `token=${encodeURIComponent(data.token)}&email=${encodeURIComponent(data.entity_id)}`
  const isCustomer = data.actor_type === "customer"
  const locale = isCustomer ? data.metadata?.locale : "fr"
  const url = isCustomer
    ? storefrontPath(locale, `/account/reset?${q}`)
    : `${(process.env.MEDUSA_BACKEND_URL || "http://localhost:9000").replace(/\/$/, "")}/app/reset-password?${q}`
  const s = stringsFor(locale)
  await notifications.createNotifications({
    to: data.entity_id,
    channel: "email",
    template: "password-reset",
    data: {},
    content: {
      subject: s.resetSubject,
      html: layout(s.resetSubject, `<p>${s.resetIntro}</p>${button(url, s.resetButton)}<p style="color:#7a6a5d;font-size:13px">${s.resetIgnore}</p>`),
    },
  })
}

export const config: SubscriberConfig = { event: "auth.password_reset" }
