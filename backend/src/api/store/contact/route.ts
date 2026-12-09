import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { ContainerRegistrationKeys, MedusaError, Modules } from "@medusajs/framework/utils"
import { z } from "zod"
import { CONTACT_MODULE } from "../../../modules/contact"
import type ContactModuleService from "../../../modules/contact/service"
import { esc, layout } from "../../../lib/emails"
import { allow } from "../../../lib/rate-limit"

export const ContactBody = z.object({
  kind: z.enum(["contact", "bespoke"]).default("contact"),
  name: z.string().trim().min(1).max(200),
  email: z.string().trim().email().max(320),
  phone: z.string().trim().max(50).optional(),
  body: z.string().trim().max(5000).default(""),
  fields: z.record(z.string().max(200), z.string().max(1000)).optional(),
  locale: z.string().max(20).optional(),
  page_url: z.string().max(500).optional(),
  /** Honeypot: real people leave it empty. */
  website: z.string().optional(),
})

export async function POST(req: MedusaRequest<z.infer<typeof ContactBody>>, res: MedusaResponse) {
  const body = ContactBody.parse(req.body)
  if (body.website) return res.status(200).json({ ok: true })
  if (!allow(`contact:${req.ip}`, 5, 10 * 60_000)) {
    throw new MedusaError(MedusaError.Types.NOT_ALLOWED, "Too many messages, please try again later")
  }
  const contact = req.scope.resolve<ContactModuleService>(CONTACT_MODULE)
  const message = await contact.createContactMessages({
    kind: body.kind,
    name: body.name,
    email: body.email,
    phone: body.phone || null,
    body: body.body,
    fields: body.fields ?? null,
    locale: body.locale ?? null,
    page_url: body.page_url ?? null,
  })

  const to = process.env.STORE_EMAIL
  if (to) {
    const rows = Object.entries({ Téléphone: body.phone, ...(body.fields ?? {}) })
      .filter(([, v]) => v)
      .map(([k, v]) => `<tr><td style="padding:4px 12px 4px 0;color:#7a6a5d">${esc(k)}</td><td>${esc(v)}</td></tr>`)
      .join("")
    const title = body.kind === "bespoke" ? "Demande sur-mesure" : "Nouveau message"
    try {
      await req.scope.resolve(Modules.NOTIFICATION).createNotifications({
        to,
        channel: "email",
        template: "contact-message",
        data: { message_id: message.id, reply_to: body.email },
        content: {
          subject: `${title} — ${body.name}`,
          html: layout(
            title,
            `<p><strong>${esc(body.name)}</strong> &lt;${esc(body.email)}&gt;</p><table>${rows}</table><p style="white-space:pre-wrap">${esc(body.body)}</p><p style="color:#7a6a5d;font-size:12px">Répondez directement à cet e-mail pour écrire à ${esc(body.name)}.</p>`
          ),
        },
      })
    } catch (e) {
      req.scope.resolve(ContainerRegistrationKeys.LOGGER).error(`Contact email failed: ${(e as Error).message}`)
    }
  }
  res.status(201).json({ ok: true })
}
