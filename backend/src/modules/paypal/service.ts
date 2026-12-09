import {
  AbstractPaymentProvider,
  BigNumber,
  MedusaError,
  PaymentActions,
  PaymentSessionStatus,
} from "@medusajs/framework/utils"
import type {
  AuthorizePaymentInput,
  AuthorizePaymentOutput,
  CancelPaymentInput,
  CancelPaymentOutput,
  CapturePaymentInput,
  CapturePaymentOutput,
  DeletePaymentInput,
  DeletePaymentOutput,
  GetPaymentStatusInput,
  GetPaymentStatusOutput,
  InitiatePaymentInput,
  InitiatePaymentOutput,
  Logger,
  ProviderWebhookPayload,
  RefundPaymentInput,
  RefundPaymentOutput,
  RetrievePaymentInput,
  RetrievePaymentOutput,
  UpdatePaymentInput,
  UpdatePaymentOutput,
  WebhookActionResult,
} from "@medusajs/framework/types"
import { PayPalClient, PayPalEnvironment, PayPalError, PayPalOrder, toPayPalValue } from "./client"

export type PayPalOptions = {
  clientId: string
  clientSecret: string
  /** "sandbox" (default) or "live". */
  environment?: PayPalEnvironment
  /** true (default): take the money when the order is placed. false: authorize only, capture from the admin. */
  autoCapture?: boolean
  /** Webhook id from the PayPal developer dashboard, used to verify webhook signatures. */
  webhookId?: string
  /** Shown on the PayPal payment page. */
  brandName?: string
  /** Override the API origin (tests). */
  apiBase?: string
}

/** What we keep in payment_session.data / payment.data. Never trust `client`. */
type SessionData = {
  session_id?: string
  paypal_order_id?: string
  /** Alias read by the storefront to render the PayPal buttons. */
  id?: string
  amount?: string
  currency_code?: string
  intent?: "CAPTURE" | "AUTHORIZE"
  status?: string
  authorization_id?: string
  capture_id?: string
  payer_email?: string
}

const asNumber = (amount: unknown) => Number(new BigNumber(amount as never).numeric)

export default class PayPalProviderService extends AbstractPaymentProvider<PayPalOptions> {
  static identifier = "paypal"

  protected client: PayPalClient
  protected options_: PayPalOptions
  protected logger_: Logger | undefined

  static validateOptions(options: Record<string, unknown>) {
    if (!options.clientId || !options.clientSecret) {
      throw new MedusaError(
        MedusaError.Types.INVALID_DATA,
        "PayPal: clientId and clientSecret are required (PAYPAL_CLIENT_ID / PAYPAL_CLIENT_SECRET)"
      )
    }
  }

  constructor(container: { logger?: Logger }, options: PayPalOptions) {
    super(container, options)
    this.options_ = options
    this.logger_ = container.logger
    this.client = new PayPalClient(options)
  }

  private get intent(): "CAPTURE" | "AUTHORIZE" {
    return this.options_.autoCapture === false ? "AUTHORIZE" : "CAPTURE"
  }

  private sessionData(order: PayPalOrder, base: SessionData): SessionData {
    const unit = order.purchase_units?.[0]
    const capture = unit?.payments?.captures?.[0]
    const auth = unit?.payments?.authorizations?.[0]
    return {
      ...base,
      id: order.id,
      paypal_order_id: order.id,
      intent: order.intent ?? base.intent,
      status: order.status,
      amount: unit?.amount?.value ?? base.amount,
      currency_code: unit?.amount?.currency_code ?? base.currency_code,
      capture_id: capture?.id ?? base.capture_id,
      authorization_id: auth?.id ?? base.authorization_id,
      payer_email: order.payer?.email_address ?? base.payer_email,
    }
  }

  private async createPayPalOrder(
    amount: unknown,
    currency: string,
    sessionId: string | undefined,
    requestId?: string
  ): Promise<SessionData> {
    const currency_code = currency.toUpperCase()
    const value = toPayPalValue(asNumber(amount), currency_code)
    const order = await this.client.createOrder(
      {
        intent: this.intent,
        purchase_units: [
          {
            reference_id: "default",
            custom_id: sessionId,
            amount: { currency_code, value },
          },
        ],
        application_context: {
          brand_name: this.options_.brandName ?? "Tarakna Sisters",
          shipping_preference: "NO_SHIPPING",
          user_action: "PAY_NOW",
        },
      },
      requestId
    )
    return this.sessionData(order, { session_id: sessionId, amount: value, currency_code, intent: this.intent })
  }

  async initiatePayment({ amount, currency_code, data, context }: InitiatePaymentInput): Promise<InitiatePaymentOutput> {
    const sessionId = (data as SessionData | undefined)?.session_id
    const created = await this.createPayPalOrder(amount, currency_code, sessionId, context?.idempotency_key)
    return { id: created.paypal_order_id!, data: created, status: PaymentSessionStatus.PENDING }
  }

  async updatePayment({ amount, currency_code, data }: UpdatePaymentInput): Promise<UpdatePaymentOutput> {
    const current = (data ?? {}) as SessionData
    const value = toPayPalValue(asNumber(amount), currency_code)
    if (current.paypal_order_id && current.amount === value && current.currency_code === currency_code.toUpperCase()) {
      return { data: current, status: PaymentSessionStatus.PENDING }
    }
    // A PayPal order's amount is fixed once the buyer sees it: start a fresh order.
    const created = await this.createPayPalOrder(amount, currency_code, current.session_id)
    return { data: { ...created, capture_id: null, authorization_id: null } as unknown as SessionData, status: PaymentSessionStatus.PENDING }
  }

  /**
   * Called when the cart is completed (or by the webhook flow). The order was
   * created server-side with the cart amount, so a buyer cannot change what is
   * charged; we still check amount and currency before taking the money.
   */
  async authorizePayment({ data, context }: AuthorizePaymentInput): Promise<AuthorizePaymentOutput> {
    const current = (data ?? {}) as SessionData
    if (!current.paypal_order_id) {
      throw new MedusaError(MedusaError.Types.INVALID_DATA, "PayPal: no order on this payment session")
    }
    let order = await this.client.getOrder(current.paypal_order_id)
    const unit = order.purchase_units?.[0]
    if (
      current.amount &&
      (unit?.amount?.value !== current.amount || unit?.amount?.currency_code !== current.currency_code)
    ) {
      throw new MedusaError(MedusaError.Types.NOT_ALLOWED, "PayPal: order amount does not match the cart")
    }

    if (order.status === "APPROVED") {
      const requestId = `${context?.idempotency_key ?? current.session_id ?? order.id}-${order.intent}`
      try {
        order =
          order.intent === "AUTHORIZE"
            ? await this.client.authorizeOrder(order.id, requestId)
            : await this.client.captureOrder(order.id, requestId)
      } catch (e) {
        if (e instanceof PayPalError && /ORDER_ALREADY_(CAPTURED|AUTHORIZED)/.test(e.issue ?? "")) {
          order = await this.client.getOrder(order.id)
        } else if (e instanceof PayPalError && e.issue === "INSTRUMENT_DECLINED") {
          // Buyer must choose another funding source in the PayPal window.
          return { data: this.sessionData(order, current), status: PaymentSessionStatus.REQUIRES_MORE }
        } else {
          throw e
        }
      }
    }
    const next = this.sessionData(order, current)
    return { data: next, status: this.statusOf(order) }
  }

  private statusOf(order: PayPalOrder): PaymentSessionStatus {
    const unit = order.purchase_units?.[0]
    const capture = unit?.payments?.captures?.[0]
    const auth = unit?.payments?.authorizations?.[0]
    switch (order.status) {
      case "COMPLETED":
        if (capture) {
          if (capture.status === "COMPLETED") return PaymentSessionStatus.CAPTURED
          if (capture.status === "PENDING") return PaymentSessionStatus.PENDING
          return PaymentSessionStatus.ERROR
        }
        if (auth) {
          if (auth.status === "CREATED" || auth.status === "CAPTURED" || auth.status === "PARTIALLY_CAPTURED")
            return PaymentSessionStatus.AUTHORIZED
          if (auth.status === "PENDING") return PaymentSessionStatus.PENDING
          return PaymentSessionStatus.CANCELED
        }
        return PaymentSessionStatus.ERROR
      case "APPROVED":
        return PaymentSessionStatus.PENDING
      case "VOIDED":
        return PaymentSessionStatus.CANCELED
      case "PAYER_ACTION_REQUIRED":
        return PaymentSessionStatus.REQUIRES_MORE
      default:
        return PaymentSessionStatus.PENDING
    }
  }

  async getPaymentStatus({ data }: GetPaymentStatusInput): Promise<GetPaymentStatusOutput> {
    const current = (data ?? {}) as SessionData
    if (!current.paypal_order_id) return { status: PaymentSessionStatus.PENDING, data: current }
    const order = await this.client.getOrder(current.paypal_order_id)
    return { status: this.statusOf(order), data: this.sessionData(order, current) }
  }

  async retrievePayment({ data }: RetrievePaymentInput): Promise<RetrievePaymentOutput> {
    const current = (data ?? {}) as SessionData
    if (!current.paypal_order_id) return { data: current }
    const order = await this.client.getOrder(current.paypal_order_id)
    return { data: this.sessionData(order, current) }
  }

  async capturePayment({ data, context }: CapturePaymentInput): Promise<CapturePaymentOutput> {
    const current = (data ?? {}) as SessionData
    if (current.capture_id) return { data: current } // captured at checkout
    if (!current.authorization_id) {
      throw new MedusaError(MedusaError.Types.NOT_ALLOWED, "PayPal: nothing to capture on this payment")
    }
    try {
      const capture = await this.client.captureAuthorization(current.authorization_id, context?.idempotency_key)
      return { data: { ...current, capture_id: capture.id, status: "COMPLETED" } }
    } catch (e) {
      if (e instanceof PayPalError && e.issue === "AUTHORIZATION_ALREADY_CAPTURED") {
        const order = await this.client.getOrder(current.paypal_order_id!)
        return { data: this.sessionData(order, current) }
      }
      throw e
    }
  }

  async refundPayment({ amount, data, context }: RefundPaymentInput): Promise<RefundPaymentOutput> {
    const current = (data ?? {}) as SessionData
    if (!current.capture_id || !current.currency_code) {
      throw new MedusaError(MedusaError.Types.NOT_ALLOWED, "PayPal: this payment has not been captured")
    }
    await this.client.refundCapture(
      current.capture_id,
      { currency_code: current.currency_code, value: toPayPalValue(asNumber(amount), current.currency_code) },
      context?.idempotency_key
    )
    return { data: current }
  }

  async cancelPayment({ data, context }: CancelPaymentInput): Promise<CancelPaymentOutput> {
    const current = (data ?? {}) as SessionData
    if (current.authorization_id && !current.capture_id) {
      try {
        await this.client.voidAuthorization(current.authorization_id, context?.idempotency_key)
      } catch (e) {
        if (!(e instanceof PayPalError && /AUTHORIZATION_(ALREADY_VOIDED|VOIDED|EXPIRED)/.test(e.issue ?? ""))) throw e
      }
      return { data: { ...current, status: "VOIDED" } }
    }
    // An unpaid PayPal order simply expires; a captured one is refunded, not canceled.
    return { data: current }
  }

  async deletePayment({ data }: DeletePaymentInput): Promise<DeletePaymentOutput> {
    return { data }
  }

  async getWebhookActionAndData(payload: ProviderWebhookPayload["payload"]): Promise<WebhookActionResult> {
    const event = (payload.data ?? {}) as {
      event_type?: string
      resource?: {
        custom_id?: string
        amount?: { value: string }
        purchase_units?: { custom_id?: string; amount?: { value: string } }[]
      }
    }
    if (!this.options_.webhookId) {
      this.logger_?.warn("PayPal webhook ignored: PAYPAL_WEBHOOK_ID is not set")
      return { action: PaymentActions.NOT_SUPPORTED }
    }
    const ok = await this.client
      .verifyWebhook({ webhookId: this.options_.webhookId, headers: payload.headers as Record<string, string | string[] | undefined>, event })
      .catch(() => false)
    if (!ok) {
      this.logger_?.warn("PayPal webhook rejected: signature verification failed")
      return { action: PaymentActions.NOT_SUPPORTED }
    }
    const r = event.resource ?? {}
    const sessionId = r.custom_id ?? r.purchase_units?.[0]?.custom_id
    const value = r.amount?.value ?? r.purchase_units?.[0]?.amount?.value
    if (!sessionId || !value) return { action: PaymentActions.NOT_SUPPORTED }
    const data = { session_id: sessionId, amount: Number(value) }
    switch (event.event_type) {
      // Buyer approved but the browser may have closed before checkout finished:
      // authorizing the session lets Medusa complete the cart and place the order.
      case "CHECKOUT.ORDER.APPROVED":
        return { action: PaymentActions.AUTHORIZED, data }
      case "PAYMENT.AUTHORIZATION.CREATED":
        return { action: PaymentActions.AUTHORIZED, data }
      case "PAYMENT.CAPTURE.COMPLETED":
        return { action: PaymentActions.SUCCESSFUL, data }
      case "PAYMENT.CAPTURE.DENIED":
        return { action: PaymentActions.FAILED, data }
      default:
        return { action: PaymentActions.NOT_SUPPORTED }
    }
  }
}
