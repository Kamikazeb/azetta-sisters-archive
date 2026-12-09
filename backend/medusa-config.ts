import { loadEnv, defineConfig, Modules } from "@medusajs/framework/utils"

loadEnv(process.env.NODE_ENV || "development", process.cwd())

const env = process.env
const BACKEND_URL = env.MEDUSA_BACKEND_URL || "http://localhost:9000"
const redisUrl = env.REDIS_URL

const paymentProviders = [] as { resolve: string; id: string; options: Record<string, unknown> }[]
if (env.PAYPAL_CLIENT_ID && env.PAYPAL_CLIENT_SECRET) {
  paymentProviders.push({
    resolve: "./src/modules/paypal",
    id: "paypal",
    options: {
      clientId: env.PAYPAL_CLIENT_ID,
      clientSecret: env.PAYPAL_CLIENT_SECRET,
      environment: env.PAYPAL_ENVIRONMENT === "live" ? "live" : "sandbox",
      autoCapture: env.PAYPAL_AUTO_CAPTURE !== "false",
      webhookId: env.PAYPAL_WEBHOOK_ID,
      apiBase: env.PAYPAL_API_BASE || undefined,
      brandName: env.STORE_NAME || "Tarakna Sisters",
    },
  })
}

// Emails: SMTP when configured, otherwise they are only written to the log.
const notificationProviders = env.SMTP_HOST
  ? [
      {
        resolve: "./src/modules/smtp",
        id: "smtp",
        options: {
          channels: ["email"],
          host: env.SMTP_HOST,
          port: Number(env.SMTP_PORT || 465),
          secure: env.SMTP_SECURE ? env.SMTP_SECURE === "true" : Number(env.SMTP_PORT || 465) === 465,
          user: env.SMTP_USER,
          pass: env.SMTP_PASS,
          from: env.SMTP_FROM || env.SMTP_USER,
        },
      },
    ]
  : [{ resolve: "@medusajs/medusa/notification-local", id: "local", options: { channels: ["email"] } }]

const redisModules = redisUrl
  ? [
      { key: Modules.EVENT_BUS, resolve: "@medusajs/medusa/event-bus-redis", options: { redisUrl } },
      {
        key: Modules.WORKFLOW_ENGINE,
        resolve: "@medusajs/medusa/workflow-engine-redis",
        options: { redis: { redisUrl } },
      },
      {
        key: Modules.LOCKING,
        resolve: "@medusajs/medusa/locking",
        options: {
          providers: [{ resolve: "@medusajs/medusa/locking-redis", id: "locking-redis", is_default: true, options: { redisUrl } }],
        },
      },
    ]
  : []

module.exports = defineConfig({
  projectConfig: {
    databaseUrl: env.DATABASE_URL,
    redisUrl,
    workerMode: (env.MEDUSA_WORKER_MODE as "shared" | "worker" | "server") || "shared",
    http: {
      storeCors: env.STORE_CORS!,
      adminCors: env.ADMIN_CORS!,
      authCors: env.AUTH_CORS!,
      jwtSecret: env.JWT_SECRET,
      cookieSecret: env.COOKIE_SECRET,
    },
  },
  admin: {
    backendUrl: BACKEND_URL,
    disable: env.DISABLE_MEDUSA_ADMIN === "true",
  },
  modules: [
    ...redisModules,
    {
      resolve: "@medusajs/medusa/file",
      options: {
        providers: [
          {
            resolve: "@medusajs/medusa/file-local",
            id: "local",
            options: { upload_dir: "static", backend_url: `${BACKEND_URL}/static` },
          },
        ],
      },
    },
    {
      resolve: "@medusajs/medusa/payment",
      options: { providers: paymentProviders },
    },
    {
      resolve: "@medusajs/medusa/notification",
      options: { providers: notificationProviders },
    },
    { resolve: "./src/modules/contact" },
  ],
})
