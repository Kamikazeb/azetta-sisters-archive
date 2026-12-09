import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { MedusaError } from "@medusajs/framework/utils"
import { z } from "zod"
import { CONTACT_MODULE } from "../../../modules/contact"
import type ContactModuleService from "../../../modules/contact/service"
import { allow } from "../../../lib/rate-limit"

const Body = z.object({ email: z.string().trim().email().max(320), locale: z.string().max(20).optional(), website: z.string().optional() })

/** Newsletter sign-ups are kept with the messages (admin → Messages → Newsletter, CSV export). */
export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const body = Body.parse(req.body)
  if (body.website) return res.status(200).json({ ok: true })
  if (!allow(`newsletter:${req.ip}`, 5, 10 * 60_000)) {
    throw new MedusaError(MedusaError.Types.NOT_ALLOWED, "Too many requests")
  }
  const contact = req.scope.resolve<ContactModuleService>(CONTACT_MODULE)
  const email = body.email.toLowerCase()
  const [existing] = await contact.listContactMessages({ kind: "newsletter", email })
  if (!existing) {
    await contact.createContactMessages({ kind: "newsletter", name: email, email, body: "", locale: body.locale ?? null })
  }
  res.status(201).json({ ok: true })
}
