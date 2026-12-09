import { model } from "@medusajs/framework/utils"

/** A message sent from the website's contact or bespoke-rug form. */
export const ContactMessage = model.define("contact_message", {
  id: model.id({ prefix: "msg" }).primaryKey(),
  /** "contact" or "bespoke" (the made-to-measure request form). */
  kind: model.text().default("contact"),
  name: model.text(),
  email: model.text(),
  phone: model.text().nullable(),
  body: model.text(),
  /** Extra form fields (dimensions, colours, budget…), as label → value. */
  fields: model.json().nullable(),
  /** Uploaded inspiration photo, if any. */
  attachment_url: model.text().nullable(),
  locale: model.text().nullable(),
  page_url: model.text().nullable(),
  status: model.enum(["new", "read", "answered", "archived"]).default("new"),
})
