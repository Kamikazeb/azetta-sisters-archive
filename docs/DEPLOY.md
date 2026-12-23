# Putting the shop online (Hostinger dedicated server)

> **On Hostinger Business (web) hosting**, with no server terminal? Follow [HOSTINGER-BUSINESS.md](HOSTINGER-BUSINESS.md) instead.

The shop has two parts. Both run on your dedicated server.

| Part | Folder | Runs on | Public address |
|---|---|---|---|
| Website (Next.js) | `/` | port 3000 | https://www.taraknasisters.org |
| Shop backend + admin (Medusa) | `backend/` | port 9000 | https://api.taraknasisters.org (admin: `/app`) |

They rely on PostgreSQL (the database), Redis (background jobs), nginx (HTTPS, in front of both) and PM2 (keeps both running and restarts them after a reboot).

**The fast way:** do the preparation in [step 0](#0-before-you-start), then run the installer described in [Quick install](#quick-install). It does steps 1–7 for you in about 20–30 minutes. Steps 1–7 below describe the same work by hand, for reference. Updates afterwards are a single command (see [Updating](#updating)).

---

## 0. Before you start

- **Server OS:** in hPanel → your dedicated server → *OS & Panel*, install **Ubuntu 24.04** (plain, no control panel). Note the server's IP address and root password.
- **DNS:** in hPanel → *Domains* → taraknasisters.org → *DNS*, point these to the server IP. Changes take a few minutes to a few hours.

  | Type | Name | Value |
  |---|---|---|
  | A | `@` | server IP |
  | A | `www` | server IP (delete any existing `www` CNAME) |
  | A | `api` | server IP |

- **GitHub access token** (the code is in a private repository): on GitHub → *Settings → Developer settings → Personal access tokens → Fine-grained tokens* → *Generate new token*. Repository access: only `azetta-sisters-archive`. Permissions: *Contents: Read-only*. Copy the token (it starts with `github_pat_`).
- **PayPal:** a PayPal **Business** account. On https://developer.paypal.com → *Apps & Credentials*, create an app. Start in **Sandbox** (test money). Switch to **Live** when the tests pass (step 9).
- **Email:** the password of the mailbox `info@taraknasisters.org` (hPanel → *Emails*). The shop uses it to send order confirmations.

> **Already deploying the website from GitHub with Hostinger's automatic deploy?** Once the domain points at the dedicated server, turn that deploy off in hPanel. Otherwise the two copies compete for the same domain. Pushing to `main` then no longer updates the site by itself: run the update command in [Updating](#updating) instead.

## Quick install

**1. Open a terminal on the server.** In hPanel, open your server and use its browser terminal if it offers one. Otherwise, from your own computer:

- Windows: open *PowerShell*. Mac: open *Terminal*.
- Type `ssh root@SERVER_IP` (with your server's IP address), answer `yes` the first time, then enter the root password from hPanel. Nothing shows while you type a password; that is normal.

**2. Paste these lines** (right-click to paste in PowerShell), then press Enter:

```bash
apt-get update && apt-get install -y git
git config --global credential.helper store
git clone https://github.com/Kamikazeb/azetta-sisters-archive.git /var/www/tarakna
```

When git asks: *Username* is your GitHub username, *Password* is the token from step 0 (it is remembered for future updates).

**3. Start the installer:**

```bash
bash /var/www/tarakna/deploy/install.sh
```

It asks:

| Question | Answer |
|---|---|
| Website domain | Press Enter (`taraknasisters.org`) |
| Email for HTTPS certificate notices | Press Enter, or type another email |
| Admin login email and password | What you will use to sign in to the admin. Choose a strong password |
| PayPal Client ID and Secret | From your PayPal app (Sandbox first). Press Enter to skip for now |
| sandbox or live | `sandbox` while testing |
| Mailbox password | The password of info@taraknasisters.org. Press Enter to skip for now |

Then it works on its own for about 20–30 minutes: system software, database, the 270 products in 9 languages, the admin login, building the website and backend, and HTTPS. At the end it shows the addresses, and what is still missing, if anything.

**4. Sign in** at **https://api.taraknasisters.org/app** with the admin email and password you chose. Then go through [step 8](#8-settings-to-check-in-the-admin-before-going-live) (shipping prices, VAT) and [step 9](#9-paypal-test-then-go-live) (test a payment, then switch PayPal to live).

**Skipped something, or the DNS was not ready yet?** Run `bash /var/www/tarakna/deploy/install.sh` again. It keeps everything already done, asks only for what is still missing (PayPal keys, mailbox password), and turns on HTTPS once the DNS points to the server.

**Switching PayPal to live later:** edit `/var/www/tarakna/backend/.env` (`PAYPAL_CLIENT_ID`, `PAYPAL_CLIENT_SECRET`, `PAYPAL_ENVIRONMENT=live`) and `/var/www/tarakna/.env.local` (`NEXT_PUBLIC_PAYPAL_CLIENT_ID`) with `nano`, then run the update command below.

---

The steps below do the same as the installer, by hand.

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
npx medusa user -e info@taraknasisters.org -p 'A-STRONG-PASSWORD'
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
certbot --nginx -d taraknasisters.org -d www.taraknasisters.org -d api.taraknasisters.org
```

Certbot asks for an email address and turns on HTTPS. Certificates renew automatically.

Open https://www.taraknasisters.org, and sign in to the admin at **https://api.taraknasisters.org/app**.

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

- URL: `https://api.taraknasisters.org/hooks/payment/paypal_paypal`
- Events: *Checkout order approved*, *Payment authorization created*, *Payment capture completed*, *Payment capture denied*

Copy the **Webhook ID** into `PAYPAL_WEBHOOK_ID` in `backend/.env`.

**Go live.** Switch the app on developer.paypal.com to **Live**, then:

1. In `backend/.env`, set the live `PAYPAL_CLIENT_ID` and `PAYPAL_CLIENT_SECRET`, `PAYPAL_ENVIRONMENT=live`, and the live webhook's `PAYPAL_WEBHOOK_ID`.
2. In `.env.local`, set the live `NEXT_PUBLIC_PAYPAL_CLIENT_ID`.
3. Run the update command from [Updating](#updating).

**Capture vs. authorize.** By default the money is taken when the customer places the order. To take it only when you ship (useful for made-to-order pieces), set `PAYPAL_AUTO_CAPTURE=false` in the backend and `NEXT_PUBLIC_PAYPAL_INTENT=authorize` in the website. You then capture each payment from the order page in the admin. PayPal authorizations expire after 29 days.

## Updating

After pushing changes to `main`:

```bash
ssh root@SERVER_IP
sudo -u tarakna bash /var/www/tarakna/deploy/deploy.sh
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

You can keep the website on Hostinger's Node.js hosting with automatic deploys from GitHub, and run only the backend on the dedicated server (steps 1–4, plus step 7 for `api.taraknasisters.org` only). In the hosting's environment-variable settings, set the variables from `.env.example`, with:

- `MEDUSA_BACKEND_URL=https://api.taraknasisters.org`. The website must reach the backend over the internet, not `127.0.0.1`.
- The backend's `STOREFRONT_URL` must still be `https://www.taraknasisters.org`. Its `/api/revalidate` endpoint is how the site refreshes after edits.

Running both on the dedicated server is simpler and faster, which is why it is the main path above.
