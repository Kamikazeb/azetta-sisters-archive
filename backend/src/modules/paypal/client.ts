/**
 * Minimal PayPal REST client (Orders v2, Payments v2, webhook verification).
 * No SDK dependency: PayPal's Node SDKs change often, the REST API does not.
 */
export type PayPalEnvironment = "sandbox" | "live"

export type PayPalClientOptions = {
  clientId: string
  clientSecret: string
  environment?: PayPalEnvironment
  /** Override the API origin (tests, proxies). */
  apiBase?: string
}

export type PayPalMoney = { currency_code: string; value: string }

export type PayPalOrder = {
  id: string
  status: "CREATED" | "SAVED" | "APPROVED" | "VOIDED" | "COMPLETED" | "PAYER_ACTION_REQUIRED"
  intent: "CAPTURE" | "AUTHORIZE"
  purchase_units: Array<{
    reference_id?: string
    custom_id?: string
    amount: PayPalMoney
    payments?: {
      captures?: Array<{ id: string; status: string; amount: PayPalMoney }>
      authorizations?: Array<{ id: string; status: string; amount: PayPalMoney }>
    }
  }>
  payer?: { email_address?: string; payer_id?: string }
}

export class PayPalError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly body: unknown
  ) {
    super(message)
  }
  /** PayPal "issue" code (e.g. ORDER_ALREADY_CAPTURED), when present. */
  get issue(): string | undefined {
    const b = this.body as { details?: { issue?: string }[] } | undefined
    return b?.details?.[0]?.issue
  }
}

export class PayPalClient {
  private token: { value: string; expiresAt: number } | null = null
  readonly base: string

  constructor(private readonly opts: PayPalClientOptions) {
    this.base =
      opts.apiBase ??
      (opts.environment === "live" ? "https://api-m.paypal.com" : "https://api-m.sandbox.paypal.com")
  }

  private async accessToken(): Promise<string> {
    if (this.token && this.token.expiresAt > Date.now() + 60_000) return this.token.value
    const res = await fetch(`${this.base}/v1/oauth2/token`, {
      method: "POST",
      headers: {
        authorization: "Basic " + Buffer.from(`${this.opts.clientId}:${this.opts.clientSecret}`).toString("base64"),
        "content-type": "application/x-www-form-urlencoded",
      },
      body: "grant_type=client_credentials",
    })
    const body = (await res.json().catch(() => ({}))) as { access_token?: string; expires_in?: number }
    if (!res.ok || !body.access_token) throw new PayPalError("PayPal authentication failed", res.status, body)
    this.token = { value: body.access_token, expiresAt: Date.now() + (body.expires_in ?? 300) * 1000 }
    return body.access_token
  }

  async request<T>(method: string, path: string, body?: unknown, requestId?: string): Promise<T> {
    const headers: Record<string, string> = {
      authorization: `Bearer ${await this.accessToken()}`,
      "content-type": "application/json",
      prefer: "return=representation",
    }
    if (requestId) headers["paypal-request-id"] = requestId
    const res = await fetch(`${this.base}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    const text = await res.text()
    const json = text ? JSON.parse(text) : {}
    if (!res.ok) {
      const msg = (json as { message?: string }).message ?? res.statusText
      throw new PayPalError(`PayPal ${method} ${path} failed: ${msg}`, res.status, json)
    }
    return json as T
  }

  createOrder(body: unknown, requestId?: string) {
    return this.request<PayPalOrder>("POST", "/v2/checkout/orders", body, requestId)
  }
  getOrder(id: string) {
    return this.request<PayPalOrder>("GET", `/v2/checkout/orders/${encodeURIComponent(id)}`)
  }
  captureOrder(id: string, requestId?: string) {
    return this.request<PayPalOrder>("POST", `/v2/checkout/orders/${encodeURIComponent(id)}/capture`, {}, requestId)
  }
  authorizeOrder(id: string, requestId?: string) {
    return this.request<PayPalOrder>("POST", `/v2/checkout/orders/${encodeURIComponent(id)}/authorize`, {}, requestId)
  }
  captureAuthorization(id: string, requestId?: string) {
    return this.request<{ id: string; status: string; amount: PayPalMoney }>(
      "POST",
      `/v2/payments/authorizations/${encodeURIComponent(id)}/capture`,
      { final_capture: true },
      requestId
    )
  }
  voidAuthorization(id: string, requestId?: string) {
    return this.request<unknown>("POST", `/v2/payments/authorizations/${encodeURIComponent(id)}/void`, undefined, requestId)
  }
  refundCapture(id: string, amount: PayPalMoney, requestId?: string) {
    return this.request<{ id: string; status: string }>(
      "POST",
      `/v2/payments/captures/${encodeURIComponent(id)}/refund`,
      { amount },
      requestId
    )
  }
  async verifyWebhook(input: {
    webhookId: string
    headers: Record<string, string | string[] | undefined>
    event: unknown
  }): Promise<boolean> {
    const h = (k: string) => {
      const v = input.headers[k] ?? input.headers[k.toLowerCase()]
      return Array.isArray(v) ? v[0] : v
    }
    const res = await this.request<{ verification_status?: string }>(
      "POST",
      "/v1/notifications/verify-webhook-signature",
      {
        auth_algo: h("paypal-auth-algo"),
        cert_url: h("paypal-cert-url"),
        transmission_id: h("paypal-transmission-id"),
        transmission_sig: h("paypal-transmission-sig"),
        transmission_time: h("paypal-transmission-time"),
        webhook_id: input.webhookId,
        webhook_event: input.event,
      }
    )
    return res.verification_status === "SUCCESS"
  }
}

/** PayPal expects a decimal string; all currencies sold here use 2 decimals. */
export function toPayPalValue(amount: unknown, currency: string): string {
  const zeroDecimal = new Set(["JPY", "HUF", "TWD"])
  const n = Number(typeof amount === "object" && amount !== null && "toString" in amount ? String(amount) : amount)
  if (!Number.isFinite(n)) throw new Error(`Invalid amount: ${String(amount)}`)
  return zeroDecimal.has(currency.toUpperCase()) ? Math.round(n).toString() : n.toFixed(2)
}
