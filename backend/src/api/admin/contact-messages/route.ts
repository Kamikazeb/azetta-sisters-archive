import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { CONTACT_MODULE } from "../../../modules/contact"
import type ContactModuleService from "../../../modules/contact/service"

/** GET /admin/contact-messages?kind=contact|bespoke|newsletter&limit=&offset=  (format=csv for an export) */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const contact = req.scope.resolve<ContactModuleService>(CONTACT_MODULE)
  const kind = typeof req.query.kind === "string" ? req.query.kind : undefined
  const filters: Record<string, unknown> = {}
  if (kind) filters.kind = kind.split(",")
  if (req.query.format === "csv") {
    const all = await contact.listContactMessages(filters, { order: { created_at: "DESC" }, take: 100000 })
    const cell = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`
    const csv = ["email,name,kind,locale,date", ...all.map((m) => [m.email, m.name, m.kind, m.locale, new Date(m.created_at).toISOString()].map(cell).join(","))].join("\n")
    res.setHeader("content-type", "text/csv; charset=utf-8")
    res.setHeader("content-disposition", `attachment; filename="${kind ?? "messages"}.csv"`)
    return res.send(csv)
  }
  const limit = Math.min(Number(req.query.limit ?? 50), 200)
  const offset = Number(req.query.offset ?? 0)
  const [messages, count] = await contact.listAndCountContactMessages(filters, { order: { created_at: "DESC" }, take: limit, skip: offset })
  res.json({ messages, count, limit, offset })
}
