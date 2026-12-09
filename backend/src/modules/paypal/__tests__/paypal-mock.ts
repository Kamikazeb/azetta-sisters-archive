/**
 * In-memory stand-in for the PayPal REST API (Orders v2 / Payments v2), used by
 * the unit tests and for trying checkout locally without a PayPal account:
 *   npx tsx src/modules/paypal/__tests__/paypal-mock.ts   (listens on :9099)
 * `POST /mock/approve/:id` plays the buyer approving the order in PayPal's window.
 */
import http from "node:http"

type Money = { currency_code: string; value: string }
type Order = {
  id: string
  intent: "CAPTURE" | "AUTHORIZE"
  status: string
  purchase_units: { reference_id?: string; custom_id?: string; amount: Money; payments?: Record<string, { id: string; status: string; amount: Money }[]> }[]
  payer?: { email_address: string }
}

export function createPayPalMock() {
  const orders = new Map<string, Order>()
  const captures = new Map<string, { order: string; amount: Money; refunded: number }>()
  const requests: { method: string; path: string; body: unknown }[] = []
  let n = 0
  const id = (p: string) => `${p}${Date.now().toString(36).toUpperCase()}${(++n).toString().padStart(4, "0")}`

  const server = http.createServer(async (req, res) => {
    let raw = ""
    for await (const chunk of req) raw += chunk
    const body = raw && req.headers["content-type"]?.includes("json") ? JSON.parse(raw) : raw
    const path = (req.url ?? "").split("?")[0]
    requests.push({ method: req.method!, path, body })
    const send = (code: number, json: unknown) => {
      res.writeHead(code, { "content-type": "application/json" })
      res.end(JSON.stringify(json))
    }
    const issue = (code: number, name: string) => send(code, { name, message: name, details: [{ issue: name }] })
    let m: RegExpMatchArray | null

    if (path === "/v1/oauth2/token") return send(200, { access_token: "mock-token", expires_in: 3600 })
    if (req.headers.authorization !== "Bearer mock-token" && !path.startsWith("/mock/")) return send(401, { message: "unauthorized" })

    if (req.method === "POST" && path === "/v2/checkout/orders") {
      const o: Order = { id: id("PP"), intent: body.intent, status: "CREATED", purchase_units: body.purchase_units }
      orders.set(o.id, o)
      return send(201, o)
    }
    if ((m = path.match(/^\/v2\/checkout\/orders\/([^/]+)$/)) && req.method === "GET") {
      const o = orders.get(m[1])
      return o ? send(200, o) : issue(404, "RESOURCE_NOT_FOUND")
    }
    if ((m = path.match(/^\/mock\/approve\/([^/]+)$/))) {
      const o = orders.get(m[1])
      if (!o) return issue(404, "RESOURCE_NOT_FOUND")
      o.status = "APPROVED"
      o.payer = { email_address: "buyer@example.com" }
      return send(200, o)
    }
    if ((m = path.match(/^\/v2\/checkout\/orders\/([^/]+)\/(capture|authorize)$/))) {
      const o = orders.get(m[1])
      if (!o) return issue(404, "RESOURCE_NOT_FOUND")
      if (o.status === "COMPLETED") return issue(422, m[2] === "capture" ? "ORDER_ALREADY_CAPTURED" : "ORDER_ALREADY_AUTHORIZED")
      if (o.status !== "APPROVED") return issue(422, "ORDER_NOT_APPROVED")
      const unit = o.purchase_units[0]
      if (m[2] === "capture") {
        const c = { id: id("CAP"), status: "COMPLETED", amount: unit.amount }
        captures.set(c.id, { order: o.id, amount: unit.amount, refunded: 0 })
        unit.payments = { captures: [c] }
      } else {
        unit.payments = { authorizations: [{ id: id("AUTH"), status: "CREATED", amount: unit.amount }] }
      }
      o.status = "COMPLETED"
      return send(201, o)
    }
    if ((m = path.match(/^\/v2\/payments\/authorizations\/([^/]+)\/(capture|void)$/))) {
      for (const o of orders.values()) {
        const a = o.purchase_units[0].payments?.authorizations?.find((x) => x.id === m![1])
        if (!a) continue
        if (m[2] === "void") {
          a.status = "VOIDED"
          return send(204, {})
        }
        if (a.status === "CAPTURED") return issue(422, "AUTHORIZATION_ALREADY_CAPTURED")
        a.status = "CAPTURED"
        const c = { id: id("CAP"), status: "COMPLETED", amount: a.amount }
        captures.set(c.id, { order: o.id, amount: a.amount, refunded: 0 })
        o.purchase_units[0].payments!.captures = [c]
        return send(201, c)
      }
      return issue(404, "RESOURCE_NOT_FOUND")
    }
    if ((m = path.match(/^\/v2\/payments\/captures\/([^/]+)\/refund$/))) {
      const c = captures.get(m[1])
      if (!c) return issue(404, "RESOURCE_NOT_FOUND")
      const amount = Number(body?.amount?.value ?? c.amount.value)
      if (c.refunded + amount > Number(c.amount.value) + 0.001) return issue(422, "REFUND_AMOUNT_EXCEEDED")
      c.refunded += amount
      return send(201, { id: id("REF"), status: "COMPLETED" })
    }
    if (path === "/v1/notifications/verify-webhook-signature") {
      return send(200, { verification_status: body.transmission_sig === "valid" ? "SUCCESS" : "FAILURE" })
    }
    issue(404, "NOT_FOUND")
  })

  return {
    server,
    orders,
    captures,
    requests,
    listen: (port = 0) =>
      new Promise<string>((resolve) =>
        server.listen(port, "127.0.0.1", () => {
          const a = server.address() as { port: number }
          resolve(`http://127.0.0.1:${a.port}`)
        })
      ),
    close: () => new Promise<void>((r) => server.close(() => r())),
  }
}

if (require.main === module) {
  const mock = createPayPalMock()
  mock.listen(Number(process.env.PORT || 9099)).then((url) => console.log(`PayPal mock on ${url}`))
}
