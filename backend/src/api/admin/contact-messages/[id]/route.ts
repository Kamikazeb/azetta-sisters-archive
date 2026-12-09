import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { z } from "zod"
import { CONTACT_MODULE } from "../../../../modules/contact"
import type ContactModuleService from "../../../../modules/contact/service"

const Body = z.object({ status: z.enum(["new", "read", "answered", "archived"]) })

export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const { status } = Body.parse(req.body)
  const contact = req.scope.resolve<ContactModuleService>(CONTACT_MODULE)
  const message = await contact.updateContactMessages({ id: req.params.id, status })
  res.json({ message })
}

export async function DELETE(req: MedusaRequest, res: MedusaResponse) {
  const contact = req.scope.resolve<ContactModuleService>(CONTACT_MODULE)
  await contact.deleteContactMessages(req.params.id)
  res.json({ id: req.params.id, deleted: true })
}
