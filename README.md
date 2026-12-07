# Foodstuff — marketplace web app

Shop from the market mamas (Mama Bisi, Iya Funke, Aunty Rukky, Mama Ihedioha): search, compare stalls,
star your mama, fill your basket, check out, pay with Paystack and track the rider.

- **backend/** — plain PHP 8.1+ JSON API (no framework, no Composer). SQLite by default, MySQL supported.
- **frontend/** — React 18 + Vite. One codebase: the **mobile design** below 900px wide (tab bar, sheets),
  the **website design** from 900px.

## Run it locally

```bash
cd backend
cp .env.example .env
php database/migrate.php --fresh --seed
php -S 127.0.0.1:8000 -t public public/index.php
```

In a second terminal:

```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:5173.

| Account | Login | Password |
|---|---|---|
| Admin (owner) | admin@foodstuff.ng | admin12345 (set `ADMIN_PASSWORD` in `.env` before seeding) |
| Support | support@foodstuff.ng | admin12345 |
| Demo customer | 0803 412 7788 or demo@foodstuff.ng | password123 |

Admin is at **/admin**.

## How checkout works

1. Anyone can browse, add to basket and fill in the whole checkout (address, landmark, delivery time,
   "if sold out" choice, promo code). The basket and checkout details are kept in the browser.
2. **Pressing Pay requires an account.** Guests see "One quick step before you pay", create an account,
   verify their phone with a 6-digit SMS code, and land back on checkout with everything still filled in.
3. The server re-prices the basket (prices from the browser are never trusted), creates the order and
   starts a Paystack transaction. The customer pays on Paystack and returns to `/payment/callback`.
4. The server verifies the payment with Paystack. The **webhook** (`POST /api/payments/webhook`) also
   confirms it, so the order is marked paid even if the customer closes the browser.
5. Paid orders: stock goes down, the customer gets in-app and SMS updates and a 4-digit delivery code.
   Admin packs the order, assigns a rider and dispatch number, and marks it delivered.

**Test mode:** with no `PAYSTACK_SECRET_KEY`, payments go to a clearly-labelled test page and the OTP
code is shown on screen (and written to `backend/storage/app.log`). Set `APP_ENV=production` when live.

## Going live

1. **Paystack:** put your secret and public keys in `backend/.env`. In the Paystack dashboard set the
   webhook URL to `https://YOUR-API-DOMAIN/api/payments/webhook`.
2. **SMS:** add a Termii API key (`TERMII_API_KEY`), or replace `Notify::sms()` with your provider.
3. **Database:** for MySQL set `DB_DRIVER=mysql` and the `DB_*` values, then run
   `php database/migrate.php` (add `--seed` for the demo data).
4. **Backend hosting** (cPanel or any PHP host): point the domain's document root to `backend/public`.
   `.htaccess` is included for Apache. Make `backend/storage` and `backend/public/uploads` writable.
   Set `APP_URL`, `FRONTEND_URL` and `CORS_ORIGINS` to your real URLs.
5. **Frontend:** `cd frontend && VITE_API_URL=https://YOUR-API-DOMAIN npm run build`, then upload
   `frontend/dist`. Configure the host to serve `index.html` for every path (SPA fallback).
   If the API and site share a domain, leave `VITE_API_URL` empty and route `/api` + `/uploads` to PHP.
6. Have a Nigerian lawyer review the Terms, Privacy Policy (NDPA 2023) and Refund Policy in
   `frontend/src/pages/Legal.jsx`.

## What's inside

**Customers:** onboarding · sign up / sign in (phone or email) · phone OTP · forgot password ·
home with starred mamas first · market search with "N mamas sell X" and best price · categories ·
stall pages with story and Star · product page with measures (mudu, derica, paint bucket, bags),
bulk price, "sold out → Aunty Rukky has it", restock alerts · basket grouped by stall · checkout with
landmark, delivery slot, substitution choice, promo codes (MAMA0, GRAINS10), Paystack or wallet ·
order tracking with rider, dispatch number, delivery code and timeline · notifications · support
tickets with photo upload · wallet and points · saved addresses · delete account · legal pages.

**Admin:** dashboard (revenue, orders, low stock, weekly chart, top stalls) · products with photo upload,
prices per measure, stock, bulk price, delivery days and zones, compare group, draft/live ·
orders & dispatch (pack → assign rider + dispatch number → delivered, cancel with wallet refund) ·
support tickets (reply, refund to wallet, resolve) · stalls, riders, customers.

## API overview

All endpoints are under `/api` and return JSON. Signed-in requests send `Authorization: Bearer <token>`.
See `backend/src/routes.php` for the full list.
