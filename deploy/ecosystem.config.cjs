/**
 * PM2 process list for the dedicated server.
 *   pm2 start deploy/ecosystem.config.cjs && pm2 save
 * Paths assume the repository is checked out in /var/www/tarakna.
 */
const ROOT = process.env.TARAKNA_ROOT || "/var/www/tarakna"

module.exports = {
  apps: [
    {
      name: "tarakna-backend",
      cwd: `${ROOT}/backend/.medusa/server`,
      script: "node_modules/.bin/medusa",
      args: "start",
      env: { NODE_ENV: "production", PORT: "9000" },
      max_memory_restart: "1500M",
      time: true,
    },
    {
      name: "tarakna-storefront",
      cwd: ROOT,
      script: "node_modules/.bin/next",
      // "localhost", not 127.0.0.1: Next.js builds internal rewrite URLs with "localhost",
      // and a host mismatch turns the / → /fr rewrite into a proxied request that redirects back to /.
      args: "start -p 3000 -H localhost",
      env: { NODE_ENV: "production" },
      max_memory_restart: "1500M",
      time: true,
    },
  ],
}
