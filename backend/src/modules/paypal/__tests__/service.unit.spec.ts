import { PaymentSessionStatus } from "@medusajs/framework/utils"
import PayPalProviderService from "../service"
import { createPayPalMock } from "./paypal-mock"

describe("PayPal payment provider", () => {
  const mock = createPayPalMock()
  let base = ""
  const make = (opts: Record<string, unknown> = {}) =>
    new PayPalProviderService({}, { clientId: "id", clientSecret: "secret", apiBase: base, webhookId: "WH-1", ...opts })

  beforeAll(async () => {
    base = await mock.listen()
  })
  afterAll(() => mock.close())

  it("creates a PayPal order for the cart amount", async () => {
    const p = make()
    const r = await p.initiatePayment({ amount: 1234.5, currency_code: "eur", data: { session_id: "payses_1" }, context: {} } as never)
    expect(r.status).toBe(PaymentSessionStatus.PENDING)
    const order = mock.orders.get(r.id)!
    expect(order.intent).toBe("CAPTURE")
    expect(order.purchase_units[0].amount).toEqual({ currency_code: "EUR", value: "1234.50" })
    expect(order.purchase_units[0].custom_id).toBe("payses_1")
    expect(r.data).toMatchObject({ id: r.id, paypal_order_id: r.id, amount: "1234.50", currency_code: "EUR" })
  })

  it("does not charge an order the buyer has not approved", async () => {
    const p = make()
    const r = await p.initiatePayment({ amount: 100, currency_code: "usd", data: { session_id: "s2" } } as never)
    const a = await p.authorizePayment({ data: r.data } as never)
    expect(a.status).toBe(PaymentSessionStatus.PENDING)
    expect(mock.orders.get(r.id)!.status).toBe("CREATED")
  })

  it("captures an approved order when the cart completes, once", async () => {
    const p = make()
    const r = await p.initiatePayment({ amount: 200, currency_code: "eur", data: { session_id: "s3" } } as never)
    await fetch(`${base}/mock/approve/${r.id}`, { method: "POST" })
    const a = await p.authorizePayment({ data: r.data, context: { idempotency_key: "k" } } as never)
    expect(a.status).toBe(PaymentSessionStatus.CAPTURED)
    expect(a.data?.capture_id).toBeTruthy()
    // Retried completion: already captured, still reported as captured.
    const again = await p.authorizePayment({ data: r.data } as never)
    expect(again.status).toBe(PaymentSessionStatus.CAPTURED)
    // capturePayment is then a no-op, refunds go to the capture.
    expect((await p.capturePayment({ data: a.data } as never)).data).toEqual(a.data)
    await p.refundPayment({ amount: 50, data: a.data } as never)
    expect(mock.captures.get(a.data!.capture_id as string)!.refunded).toBe(50)
  })

  it("rejects a PayPal order whose amount differs from the session", async () => {
    const p = make()
    const r = await p.initiatePayment({ amount: 300, currency_code: "eur", data: { session_id: "s4" } } as never)
    await fetch(`${base}/mock/approve/${r.id}`, { method: "POST" })
    await expect(p.authorizePayment({ data: { ...r.data, amount: "3.00" } } as never)).rejects.toThrow(/does not match/)
    expect(mock.orders.get(r.id)!.status).toBe("APPROVED")
  })

  it("authorize-only mode: authorizes at checkout, captures from the admin, voids on cancel", async () => {
    const p = make({ autoCapture: false })
    const r = await p.initiatePayment({ amount: 80, currency_code: "chf", data: { session_id: "s5" } } as never)
    expect(mock.orders.get(r.id)!.intent).toBe("AUTHORIZE")
    await fetch(`${base}/mock/approve/${r.id}`, { method: "POST" })
    const a = await p.authorizePayment({ data: r.data } as never)
    expect(a.status).toBe(PaymentSessionStatus.AUTHORIZED)
    const c = await p.capturePayment({ data: a.data } as never)
    expect(c.data?.capture_id).toBeTruthy()

    const r2 = await p.initiatePayment({ amount: 10, currency_code: "chf", data: { session_id: "s6" } } as never)
    await fetch(`${base}/mock/approve/${r2.id}`, { method: "POST" })
    const a2 = await p.authorizePayment({ data: r2.data } as never)
    const v = await p.cancelPayment({ data: a2.data } as never)
    expect(v.data?.status).toBe("VOIDED")
  })

  it("starts a new PayPal order when the cart amount changes", async () => {
    const p = make()
    const r = await p.initiatePayment({ amount: 100, currency_code: "eur", data: { session_id: "s7" } } as never)
    const same = await p.updatePayment({ amount: 100, currency_code: "eur", data: r.data } as never)
    expect(same.data?.paypal_order_id).toBe(r.id)
    const changed = await p.updatePayment({ amount: 120, currency_code: "eur", data: r.data } as never)
    expect(changed.data?.paypal_order_id).not.toBe(r.id)
    expect(mock.orders.get(changed.data!.paypal_order_id as string)!.purchase_units[0].amount.value).toBe("120.00")
  })

  it("only trusts webhooks PayPal signed", async () => {
    const p = make()
    const event = { event_type: "PAYMENT.CAPTURE.COMPLETED", resource: { custom_id: "s8", amount: { value: "10.00" } } }
    const bad = await p.getWebhookActionAndData({ data: event, rawData: "", headers: { "paypal-transmission-sig": "forged" } } as never)
    expect(bad.action).toBe("not_supported")
    const ok = await p.getWebhookActionAndData({ data: event, rawData: "", headers: { "paypal-transmission-sig": "valid" } } as never)
    expect(ok).toEqual({ action: "captured", data: { session_id: "s8", amount: 10 } })
  })
})
