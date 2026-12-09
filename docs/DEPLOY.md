# Putting the shop online (Hostinger dedicated server)

The shop has two parts. Both run on your dedicated server.

| Part | Folder | Runs on | Public address |
|---|---|---|---|
| Website (Next.js) | `/` | port 3000 | https://www.taraknasisters.com |
| Shop backend + admin (Medusa) | `backend/` | port 9000 | https://api.taraknasisters.com (admin: `/app`) |

They rely on PostgreSQL (the database), Redis (background jobs), nginx (HTTPS, in front of both) and PM2 (keeps both running and restarts them after a reboot).

Plan about one hour for the first install. Updates afterwards are a single command (see [Updating](#updating)).

---

## 0. Before you start

- **Server OS:** in hPanel → your dedicated server → *OS & Panel*, install **Ubuntu 24.04** (plain, no control panel). Note the server's IP address and root password.
- **DNS:** in hPanel → *Domains* → taraknasisters.com → *DNS*, point these to the server IP. Changes take a few minutes to a few hours.

  | Type | Name | Value |
  |---|---|---|
  | A | `@` | server IP |
  | A | `www` | server IP (delete any existing `www` CNAME) |
  | A | `api` | server IP |

- **PayPal:** a PayPal **Business** account. On https://developer.paypal.com → *Apps & Credentials*, create an app. Start in **Sandbox** (test money). Switch to **Live** when the tests pass (step 9).
- **Email:** the password of the mailbox `info@taraknasisters.com` (hPanel → *Emails*). The shop uses it to send order confirmations.

> **Already deploying the website from GitHub with Hostinger's automatic deploy?** Once the domain points at the dedicated server, turn that deploy off in hPanel. Otherwise the two copies compete for the same domain. Pushing to `main` then no longer updates the site by itself: run `deploy/deploy.sh` instead (or see the optional auto-update at the end).

## 1. Install the system software

Connect with `ssh root@SERVER_IP`, then:

```bash
apt update && apt upgrade -y
apt install -y git curl nginx postgresql redis-server certbot python3-certbot-nginx ufw

# Node.js 22
curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
apt install -y nodejs
npm install -g pm2

# Firewall: SSH + web only (the database, Redis and the Node apps stay private)
ufw allow OpenSSH && ufw allow 'Nginx Full' && ufw --force enable

# A normal user that runs the shop
adduser --disabled-password --gecos "" tarakna
mkdir -p /var/www/tarakna && chown tarakna:tarakna /var/www/tarakna
```

## 2. Create the database

```bash
PASS=$(openssl rand -hex 16); echo "Database password: $PASS"   # keep it for step 4
sudo -u postgres psql -c "CREATE USER tarakna WITH PASSWORD '$PASS';"
sudo -u postgres psql -c "CREATE DATABASE tarakna OWNER tarakna;"
```

Redis needs no setup: it listens on `localhost:6379` only.

## 3. Download the code

```bash
su - tarakna
git clone https://github.com/kamikazeb/azetta-sisters-archive.git /var/www/tarakna
cd /var/www/tarakna
```

The repository is private, so GitHub asks for a login. Use your GitHub username and a **personal access token** (GitHub → Settings → Developer settings → Fine-grained tokens, read access to this repository) as the password. To avoid typing it each time, run `git config --global credential.helper store` first.

## 4. Configure and start the backend

```bash
cd /var/www/tarakna/backend
cp .env.example .env
nano .env
```

Fill in:

- `DATABASE_URL`: replace `CHANGE_ME` with the password from step 2.
- `JWT_SECRET`, `COOKIE_SECRET`, `REVALIDATE_SECRET`: a different random value for each. Generate one with `openssl rand -hex 32`.
- `PAYPAL_CLIENT_ID`, `PAYPAL_CLIENT_SECRET`: from your PayPal **Sandbox** app. Leave `PAYPAL_ENVIRONMENT=sandbox` for now.
- `SMTP_PASS`: the mailbox password. Hostinger mail is `smtp.hostinger.com`, port `465`, already filled in.

Save (Ctrl+O, Enter, Ctrl+X), then build, create the tables, and load the catalog:

```bash
npm ci
npx medusa db:migrate
npm run seed          # about 5 minutes: 270 products in 9 languages, 4 currencies, photos
```

At the end, the seed prints a line like `Publishable API key: pk_…`. **Copy it** for step 5. (You can find it again later in the admin under *Settings → Publishable API Keys*.)

Create your admin login:

```bash
npx medusa user -e info@taraknasisters.com -p 'A-STRONG-PASSWORD'
```

## 5. Configure the website

```bash
cd /var/www/tarakna
cp .env.example .env.local
nano .env.local
```

- `NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY`: the `pk_…` key from step 4.
- `NEXT_PUBLIC_PAYPAL_CLIENT_ID`: the same PayPal Client ID as in the backend (it is public; the secret stays in the backend).
- `REVALIDATE_SECRET`: **the same value** as in `backend/.env`.

## 6. Build and start everything

```bash
bash deploy/deploy.sh
pm2 startup     # prints a command starting with "sudo env PATH=…": run it as root (exit, paste, then su - tarakna)
```

`deploy.sh` builds both parts, applies database updates and (re)starts them with PM2. Check that both are online:

```bash
pm2 status
curl -s localhost:9000/health      # → OK
curl -sI localhost:3000 | head -1  # → HTTP/1.1 200 OK
```

## 7. nginx and HTTPS

As root:

```bash
cp /var/www/tarakna/deploy/nginx.conf /etc/nginx/sites-available/tarakna
ln -s ../sites-available/tarakna /etc/nginx/sites-enabled/tarakna
rm -f /etc/nginx/sites-enabled/default
nginx -t && systemctl reload nginx
certbot --nginx -d taraknasisters.com -d www.taraknasisters.com -d api.taraknasisters.com
```

Certbot asks for an email address and turns on HTTPS. Certificates renew automatically.

Open https://www.taraknasisters.com, and sign in to the admin at **https://api.taraknasisters.com/app**.

## 8. Settings to check in the admin before going live

The seed creates sensible defaults. These **must** be reviewed, because they depend on your business:

1. **Shipping prices.** *Settings → Locations & Shipping → Atelier Tarakna Sisters.* France has "Livraison offerte" (free). The other zones (Europe & Morocco, United States, Canada, Switzerland) are set to **0** as placeholders: enter your real prices.
2. **VAT.** *Settings → Tax Regions.* All rates are created at **0%**. Prices are entered tax-included, so set your rates (for example France 20%) and the shop shows the VAT included in each order.
3. **Store details.** *Settings → Store:* name, default currency (EUR).
4. **Promotions.** *Promotions:* create discount codes. Customers enter them in the bag.

Everyday work, all in the admin:

| Task | Where |
|---|---|
| Orders, refunds, marking as shipped (sends the customer a tracking email) | *Orders* |
| Products, prices per currency, photos, collections, categories | *Products* |
| Translations of product texts (9 languages) | *Settings → Translations* |
| Customers and their order history | *Customers* |
| Contact messages, custom-order (sur-mesure) requests, newsletter sign-ups (CSV export) | *Messages* (left menu) |
| Discount codes and campaigns | *Promotions* |

Changes to products, prices and collections appear on the website within seconds.

## 9. PayPal: test, then go live

**Test with Sandbox.** On developer.paypal.com → *Testing Tools → Sandbox Accounts*, use the sandbox *Personal* account to pay a real order on the site. It appears in *Orders* as paid.

**Webhook** (lets an order go through even if the customer closes the browser right after paying):
your PayPal app → *Webhooks* → *Add Webhook*:

- URL: `https://api.taraknasisters.com/hooks/payment/paypal_paypal`
- Events: *Checkout order approved*, *Payment authorization created*, *Payment capture completed*, *Payment capture denied*

Copy the **Webhook ID** into `PAYPAL_WEBHOOK_ID` in `backend/.env`.

**Go live.** Switch the app on developer.paypal.com to **Live**, then:

1. In `backend/.env`, set the live `PAYPAL_CLIENT_ID` and `PAYPAL_CLIENT_SECRET`, `PAYPAL_ENVIRONMENT=live`, and the live webhook's `PAYPAL_WEBHOOK_ID`.
2. In `.env.local`, set the live `NEXT_PUBLIC_PAYPAL_CLIENT_ID`.
3. Run `bash deploy/deploy.sh`.

**Capture vs. authorize.** By default the money is taken when the customer places the order. To take it only when you ship (useful for made-to-order pieces), set `PAYPAL_AUTO_CAPTURE=false` in the backend and `NEXT_PUBLIC_PAYPAL_INTENT=authorize` in the website. You then capture each payment from the order page in the admin. PayPal authorizations expire after 29 days.

## Updating

After pushing changes to `main`:

```bash
ssh tarakna@SERVER_IP
bash /var/www/tarakna/deploy/deploy.sh
```

The site keeps running while it builds, then switches over (a few seconds of restart).

## Maintenance

| What | How |
|---|---|
| Logs | `pm2 logs tarakna-backend`, `pm2 logs tarakna-storefront` |
| Restart | `pm2 restart all` |
| Database backup | `pg_dump -U tarakna -h localhost tarakna \| gzip > ~/backup-$(date +%F).sql.gz` |
| Daily backup | `crontab -e` as `tarakna`, add: `0 3 * * * pg_dump -h localhost -U tarakna tarakna \| gzip > ~/backups/db-$(date +\%F).sql.gz` (create `~/backups` first, and put the database password in `~/.pgpass` as `localhost:5432:tarakna:tarakna:PASSWORD`, then `chmod 600 ~/.pgpass`) |
| Uploaded photos | `backend/static/`: include it in backups (`tar czf ~/static.tgz -C /var/www/tarakna/backend static`) |
| Server updates | `apt update && apt upgrade` monthly, as root |

If the backend is down, the website keeps showing the whole catalog (from the copy in the repository) but disables ordering until the backend is back.

## Optional: website on Hostinger web hosting instead

You can keep the website on Hostinger's Node.js hosting with automatic deploys from GitHub, and run only the backend on the dedicated server (steps 1–4, plus step 7 for `api.taraknasisters.com` only). In the hosting's environment-variable settings, set the variables from `.env.example`, with:

- `MEDUSA_BACKEND_URL=https://api.taraknasisters.com`. The website must reach the backend over the internet, not `127.0.0.1`.
- The backend's `STOREFRONT_URL` must still be `https://www.taraknasisters.com`. Its `/api/revalidate` endpoint is how the site refreshes after edits.

Running both on the dedicated server is simpler and faster, which is why it is the main path above.
