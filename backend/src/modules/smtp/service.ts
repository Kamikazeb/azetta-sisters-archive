import { AbstractNotificationProviderService, MedusaError } from "@medusajs/framework/utils"
import type {
  Logger,
  ProviderSendNotificationDTO,
  ProviderSendNotificationResultsDTO,
} from "@medusajs/framework/types"
import nodemailer, { Transporter } from "nodemailer"

type Options = {
  host: string
  port: number
  secure: boolean
  user?: string
  pass?: string
  from?: string
}

/**
 * Sends email through any SMTP server (Hostinger mail, Gmail, …).
 * Callers pass ready-made `content` ({ subject, html, text }); see src/lib/emails.
 */
export default class SmtpNotificationService extends AbstractNotificationProviderService {
  static identifier = "smtp"
  private transporter: Transporter
  private from?: string
  private logger?: Logger

  static validateOptions(options: Record<string, unknown>) {
    if (!options.host) throw new MedusaError(MedusaError.Types.INVALID_DATA, "SMTP: host is required (SMTP_HOST)")
  }

  constructor({ logger }: { logger?: Logger }, options: Options) {
    super()
    this.logger = logger
    this.from = options.from
    this.transporter = nodemailer.createTransport({
      host: options.host,
      port: options.port,
      secure: options.secure,
      auth: options.user ? { user: options.user, pass: options.pass } : undefined,
    })
  }

  async send(n: ProviderSendNotificationDTO): Promise<ProviderSendNotificationResultsDTO> {
    const content = n.content ?? {}
    const info = await this.transporter.sendMail({
      from: n.from || this.from,
      to: n.to,
      replyTo: (n.data as { reply_to?: string } | undefined)?.reply_to,
      subject: content.subject ?? n.template,
      html: content.html,
      text: content.text,
      attachments: n.attachments?.map((a) => ({
        filename: a.filename,
        content: a.content,
        encoding: "base64",
        contentType: a.content_type,
      })),
    })
    this.logger?.info(`Email "${content.subject ?? n.template}" sent to ${n.to}`)
    return { id: info.messageId }
  }
}
