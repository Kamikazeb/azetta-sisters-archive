# Tarakna Sisters — shop backend

[Medusa](https://docs.medusajs.com) v2 server and admin dashboard. It holds the catalog, carts, orders, customers, promotions, PayPal payments, transactional email and the site's contact messages. The website in the parent folder reads from it.

Putting it online: see [`../docs/DEPLOY.md`](../docs/DEPLOY.md).

## Local development

Requires Node 20+, PostgreSQL and (optionally) Redis.

```bash
createdb tarakna
cp .env.example .env          # set DATABASE_URL; leave PayPal empty or use sandbox keys
npm install
npx medusa db:migrate
npm run seed                  # catalog from ../data/catalog + photos from ../public/media
npx medusa user -e admin@example.com -p secret
npm run dev                   # http://localhost:9000/app
```

`SEED_LIMIT=20 npm run seed` loads only the first 20 products. The seed skips products that already exist, so you can run it again.

To try checkout without PayPal credentials, start the PayPal mock with `npx tsx src/modules/paypal/__tests__/paypal-mock.ts` (port 9099) and set `PAYPAL_CLIENT_ID=test`, `PAYPAL_CLIENT_SECRET=test` and `PAYPAL_API_BASE=http://localhost:9099`. `../scripts/e2e-shop.ts` drives the full order flow against it.

## What is custom

| Path | |
|---|---|
| `src/modules/paypal/` | PayPal payment provider (Orders v2 REST API): capture or authorize, capture later, refunds, cancellations, verified webhooks at `/hooks/payment/paypal_paypal`. Unit tests: `npm run test:unit` |
| `src/modules/smtp/` | Email through any SMTP server (Hostinger mail by default). Without `SMTP_HOST`, emails are only logged |
| `src/modules/contact/` | Contact, custom-order (sur-mesure) and newsletter submissions |
| `src/api/store/contact`, `src/api/store/newsletter` | Public form endpoints (validated, rate-limited, spam honeypot) |
| `src/api/admin/contact-messages` | Admin list, status, delete and CSV export |
| `src/admin/routes/messages/` | The admin's *Messages* page |
| `src/subscribers/` | Order confirmation (customer + shop), shipping notice, password reset emails in 9 languages; refreshes the website when the catalog changes |
| `src/lib/emails.ts` | Email templates and translations |
| `src/scripts/seed.ts` | Imports the catalog: regions and currencies, tax regions, shipping, collections, categories, products with prices in EUR/USD/CAD/CHF and translations |

## Store setup created by the seed

| Region | Currency | Countries | Website storefronts |
|---|---|---|---|
| Europe & Maroc | EUR | EU countries + Morocco | `/`, `/en`, `/de`, `/es`, `/it`, `/nl`, `/pl`, `/sv`, `/da` |
| United States | USD | US | `/en-us` |
| Canada | CAD | CA | `/en-ca`, `/fr-ca` |
| Suisse | CHF | CH | `/fr-ch` |

Prices include tax. Product texts are in French, with translations for `en-GB`, `de-DE`, `es-ES`, `it-IT`, `nl-NL`, `pl-PL`, `sv-SE` and `da-DK`. Shipping is free in France. Other zones and all VAT rates are placeholders to set in the admin (see DEPLOY.md, step 8).
