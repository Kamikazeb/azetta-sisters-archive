import { loadEnv, defineConfig, Modules } from "@medusajs/framework/utils"

loadEnv(process.env.NODE_ENV || "development", process.cwd())

const env = process.env
const BACKEND_URL = env.MEDUSA_BACKEND_URL || "http://localhost:9000"
const redisUrl = env.REDIS_URL

// Database: a local PostgreSQL (VPS install) or a hosted one such as Supabase.
// Hosted databases need SSL and a small connection pool (Supabase's free pooler allows few connections).
const databaseUrl = env.DATABASE_URL || ""
const localDb = /@(localhost|127\.0\.0\.1|\[::1\])(:\d+)?\//.test(databaseUrl)
const dbSsl = env.DATABASE_SSL ? env.DATABASE_SSL === "true" : !localDb
const databaseDriverOptions = {
  connection: { ssl: dbSsl ? { rejectUnauthorized: false } : false, connectionTimeoutMillis: 20000 },
  ...(env.DATABASE_POOL_MAX || !localDb ? { pool: { min: 0, max: Number(env.DATABASE_POOL_MAX || 5) } } : {}),
}

// Uploaded files: S3-compatible storage when configured (e.g. Supabase Storage), so uploads
// survive redeploys on hosts that rebuild the app folder; otherwise the local "static" folder.
const fileProvider = env.S3_BUCKET
  ? {
      resolve: "@medusajs/medusa/file-s3",
      id: "s3",
      options: {
        file_url: env.S3_FILE_URL,
        access_key_id: env.S3_ACCESS_KEY_ID,
        secret_access_key: env.S3_SECRET_ACCESS_KEY,
        region: env.S3_REGION,
        bucket: env.S3_BUCKET,
        endpoint: env.S3_ENDPOINT,
        prefix: env.S3_PREFIX || "uploads/",
        // No per-file ACL header: Supabase and similar services control access per bucket.
        acl: env.S3_ACL || false,
        additional_client_config: { forcePathStyle: true },
      },
    }
  : {
      resolve: "@medusajs/medusa/file-local",
      id: "local",
      options: { upload_dir: "static", backend_url: `${BACKEND_URL}/static` },
    }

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
    databaseUrl,
    databaseDriverOptions,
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
    // "/" = same address as the admin page, so the admin works even if the build ran without MEDUSA_BACKEND_URL.
    backendUrl: env.MEDUSA_BACKEND_URL || "/",
    disable: env.DISABLE_MEDUSA_ADMIN === "true",
  },
  modules: [
    ...redisModules,
    {
      resolve: "@medusajs/medusa/file",
      options: {
        providers: [fileProvider],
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
