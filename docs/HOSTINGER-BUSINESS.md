# Putting the shop online with Hostinger Business hosting and Supabase

No terminal needed: everything is done in **hPanel** (Hostinger) and on **supabase.com**.

| Part | Where it runs | Address |
|---|---|---|
| Website (Next.js) | Hostinger, Node.js app (the one you already have) | https://www.taraknasisters.org |
| Shop backend and admin (Medusa) | Hostinger, a second Node.js app from the same GitHub repository | https://api.taraknasisters.org (admin: https://api.taraknasisters.org/app) |
| Database | Supabase (PostgreSQL) | none: only the backend connects to it |
| Photos uploaded in the admin | Supabase Storage | public links in Supabase |

Both Hostinger apps use the same repository and the same branch (`main`). One setting, `APP=backend`, tells the second app to run the backend instead of the website.

> The button and field names in hPanel and Supabase change from time to time. If one is named a little differently, look for the closest match.

---

## 1. Supabase: create the database (about 5 minutes)

1. Sign in at supabase.com and click **New project**.
   - Name: `tarakna`.
   - Database password: click **Generate a password** and copy it somewhere safe (a password manager). If you choose your own, use **only letters and numbers**: symbols such as `@ # / ?` break the connection address.
   - Region: **Europe (Paris or Frankfurt)**, close to your customers and to Hostinger.
2. When the project is ready, click **Connect** (at the top of the page).
3. Choose **Session pooler** (not "Direct connection" or "Transaction pooler") and copy the address. It looks like this:
   `postgresql://postgres.abcdefghijkl:[YOUR-PASSWORD]@aws-0-eu-west-3.pooler.supabase.com:5432/postgres`
4. Replace `[YOUR-PASSWORD]` (brackets included) with the password from step 1. This complete address is your **`DATABASE_URL`**.

5. **Keep the shop's data private.** Supabase normally publishes the tables of the `public` schema through its web API. The shop's tables (customers, orders) must not be reachable that way. Open **SQL Editor**, paste this and click **Run** (once, before the backend's first start):

   ```sql
   alter default privileges for role postgres in schema public revoke all on tables from anon, authenticated;
   alter default privileges for role postgres in schema public revoke all on sequences from anon, authenticated;
   alter default privileges for role postgres in schema public revoke all on functions from anon, authenticated;
   revoke all on all tables in schema public from anon, authenticated;
   ```

## 2. Supabase: storage for admin photos (about 5 minutes)

Product photos from the current catalogue are already part of the website. This step is for **new** photos you upload in the admin later.

1. In Supabase, open **Storage**, then click **New bucket**.
   - Name: `media`.
   - Turn **Public bucket** on.
2. Open **Project Settings → Storage** (sometimes **Storage → S3 Connection / S3 Configuration**). Copy the details and click **New access key**:

| Supabase shows | Setting name in hPanel | Example |
|---|---|---|
| Endpoint | `S3_ENDPOINT` | `https://abcdefghijkl.supabase.co/storage/v1/s3` |
| Region | `S3_REGION` | `eu-west-3` |
| Access key ID | `S3_ACCESS_KEY_ID` | (shown once, copy it) |
| Secret access key | `S3_SECRET_ACCESS_KEY` | (shown once, copy it) |
| Bucket name | `S3_BUCKET` | `media` |
| Public link of the bucket | `S3_FILE_URL` | `https://abcdefghijkl.supabase.co/storage/v1/object/public/media` |

`abcdefghijkl` is your project's code. It is the same in the database address (`postgres.abcdefghijkl`).

## 3. Make three secret codes

The backend needs three long random codes: `JWT_SECRET`, `COOKIE_SECRET` and `REVALIDATE_SECRET`. Use a password manager's "generate password" button (40 characters, letters and numbers). Keep them private. `REVALIDATE_SECRET` is also entered on the website app (step 6), so note it.

## 4. Hostinger: create the backend app

1. In hPanel, add a subdomain **api.taraknasisters.org** (Domains → Subdomains), or choose it directly in the next step if hPanel offers it.
2. Go to **Websites → Add website → Node.js app** (or **Node.js → Create application**), and choose **Import from GitHub**.
   - Repository: the shop's repository. Branch: `main`.
   - Domain: `api.taraknasisters.org`.
   - Framework / preset: **Express** (or Other), not Next.js.
   - Node.js version: **22** (20 also works).
   - Build command: `npm run build`
   - Entry file: `hosting.cjs` (if hPanel asks for a start command instead: `npm start`).
   - Output directory, if asked: leave empty or `backend/.medusa/server`.
3. Under **Environment variables**, add these (name on the left, value on the right):

| Name | Value |
|---|---|
| `APP` | `backend` |
| `NODE_ENV` | `production` |
| `DATABASE_URL` | the Supabase address from step 1 |
| `MEDUSA_BACKEND_URL` | `https://api.taraknasisters.org` |
| `STOREFRONT_URL` | `https://www.taraknasisters.org` |
| `STORE_CORS` | `https://www.taraknasisters.org,https://taraknasisters.org` |
| `ADMIN_CORS` | `https://api.taraknasisters.org` |
| `AUTH_CORS` | `https://www.taraknasisters.org,https://taraknasisters.org,https://api.taraknasisters.org` |
| `JWT_SECRET` | secret code 1 |
| `COOKIE_SECRET` | secret code 2 |
| `REVALIDATE_SECRET` | secret code 3 |
| `ADMIN_EMAIL` | the email you will sign in to the admin with |
| `ADMIN_PASSWORD` | a strong password for the admin |
| `S3_ENDPOINT`, `S3_REGION`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_BUCKET`, `S3_FILE_URL` | from step 2 |
| `STORE_EMAIL` | `info@taraknasisters.org` |
| `SMTP_HOST` | `smtp.hostinger.com` |
| `SMTP_PORT` | `465` |
| `SMTP_USER` | `info@taraknasisters.org` |
| `SMTP_PASS` | the password of that mailbox (hPanel → Emails) |
| `SMTP_FROM` | `Tarakna Sisters <info@taraknasisters.org>` |
| `PAYPAL_CLIENT_ID` | from PayPal (see step 8) |
| `PAYPAL_CLIENT_SECRET` | from PayPal |
| `PAYPAL_ENVIRONMENT` | `sandbox` for testing, `live` to accept real payments |
| `MEDUSA_DISABLE_TELEMETRY` | `true` |

4. Click **Deploy**. The first build takes several minutes.

### What happens on the first start

You do nothing: the backend sets itself up.

1. It creates its tables in Supabase.
2. It starts and answers at https://api.taraknasisters.org/health (the page shows `OK`).
3. In the background it loads the catalogue: products, prices, stock, collections, France and Europe shipping, PayPal. **This takes a few minutes, up to about 20,** the first time. The shop works meanwhile; products appear as they are loaded.
4. It creates your admin login from `ADMIN_EMAIL` and `ADMIN_PASSWORD`.

The app's **logs** in hPanel show the progress. The lines begin with `[hosting:backend]`, and `setup done` means it has finished.

After that, sign in at **https://api.taraknasisters.org/app**. Once you have signed in, you can delete `ADMIN_PASSWORD` from the environment variables. Change the password in the admin if you like.

Each redeploy runs the same checks again. They are quick, and they never duplicate or overwrite products you edited.

## 5. Copy the publishable key

In the admin: **Settings → Publishable API Keys**. Open the key named **Tarakna Sisters storefront** and copy it. It starts with `pk_`. The same key also appears in the backend logs after `Publishable API key`.

## 6. Hostinger: connect the website to the backend

Open your **existing website app** in hPanel → **Environment variables**, and add or change:

| Name | Value |
|---|---|
| `MEDUSA_BACKEND_URL` | `https://api.taraknasisters.org` |
| `NEXT_PUBLIC_MEDUSA_BACKEND_URL` | `https://api.taraknasisters.org` |
| `NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY` | the `pk_...` key from step 5 |
| `NEXT_PUBLIC_PAYPAL_CLIENT_ID` | the same PayPal client ID as the backend |
| `NEXT_PUBLIC_PAYPAL_INTENT` | `capture` |
| `REVALIDATE_SECRET` | the same secret code 3 as the backend |
| `SITE_URL` | `https://www.taraknasisters.org` |

Do **not** set `APP` on the website app. Then click **Redeploy**: `NEXT_PUBLIC_` settings only take effect after a new build.

Check it: on the website, open a product and click **Ajouter au panier**. The basket should open.

## 7. Settings to check in the admin

- **Settings → Store**: name and default currency (EUR).
- **Settings → Regions**: France and Europe, with PayPal and manual payment.
- **Settings → Locations & Shipping**: shipping prices for France and Europe.
- **Products**: prices and stock. Stock is set to 5 per item when loaded; change it to your real stock.

## 8. PayPal: test, then go live

1. Go to developer.paypal.com → **Apps & Credentials**. Start in **Sandbox**, create an app, and copy its client ID and secret into both apps (steps 4 and 6), with `PAYPAL_ENVIRONMENT=sandbox`.
2. Redeploy both apps. Place a test order with a sandbox buyer account. The order should appear in the admin under **Orders**.
3. To go live, switch to **Live** on developer.paypal.com and copy the live client ID and secret. Set `PAYPAL_ENVIRONMENT=live`, then redeploy both apps.

If PayPal keys are added after the first start, the next redeploy adds PayPal to the regions by itself.

## Updating

Changes pushed to `main` are deployed by the GitHub workflow `.github/workflows/deploy-hostinger.yml`: it uploads the commit to the website (and to the backend when `backend/`, `hosting.cjs` or `package.json` changed) through the Hostinger API and starts their builds. It needs one repository secret, `HOSTINGER_API_TOKEN` (hPanel > profile > Account information > API), added on GitHub under Settings > Secrets and variables > Actions. To redeploy by hand: GitHub > Actions > Deploy to Hostinger > Run workflow, or `HOSTINGER_API_TOKEN=... deploy/hostinger-deploy.sh [website|backend]`.

This replaces Hostinger's own Git connection, which does not need to be set up.

## Good to know

- **Free Supabase projects pause after a week without any activity.** A live shop with visitors stays active. If it pauses, click **Restore** in Supabase. The paid plan (about $25 per month) never pauses and keeps daily backups.
- **Backups:** Supabase → Database → Backups. On the free plan, download one from time to time.
- **Memory:** the backend needs around 1 GB of memory. If the logs show it stopping with "out of memory" or "killed", the Business plan is too small for it. The next step up is Hostinger Cloud Startup, or a VPS (see [DEPLOY.md](DEPLOY.md)).
- **Contact form and newsletter** messages appear in the admin under **Messages**, and are also emailed to `STORE_EMAIL`.
- **Optional:** set `AUTO_SETUP=false` on the backend app to skip the catalogue check on start. The database is still updated on each deploy.
