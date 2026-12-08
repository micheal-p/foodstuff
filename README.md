# Foodstuff — marketplace web app

Buy foodstuff online in Nigeria from trusted stores (Bisi Fresh Produce, Funke Provisions, Rukky's Pantry,
Ihedioha Farm Foods): choose your state, search and compare stores, fill your basket, check out, pay with
Paystack and track the rider.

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
   confirm their account with a 6-digit code sent by email, and land back on checkout with everything still filled in.
3. The server re-prices the basket (prices from the browser are never trusted), creates the order and
   starts a Paystack transaction. The customer pays on Paystack and returns to `/payment/callback`.
4. The server verifies the payment with Paystack. The **webhook** (`POST /api/payments/webhook`) also
   confirms it, so the order is marked paid even if the customer closes the browser.
5. Paid orders: stock goes down, the customer gets in-app, phone-notification and email updates and a 4-digit delivery code.
   Admin packs the order, assigns a rider and dispatch number, and marks it delivered.

**Test mode:** with no `PAYSTACK_SECRET_KEY`, payments go to a clearly-labelled test page and the OTP
code is shown on screen (and written to `backend/storage/app.log`). Set `APP_ENV=production` when live.

## Going live

1. **Paystack:** put your secret and public keys in `backend/.env`. In the Paystack dashboard set the
   webhook URL to `https://YOUR-API-DOMAIN/api/payments/webhook`.
2. **SMS (off for now):** everything goes by email instead. To turn SMS on later, set `SMS_ENABLED=1` and add a Termii API key (`TERMII_API_KEY`), or replace `Notify::sms()` with your provider.
3. **Database:** for MySQL set `DB_DRIVER=mysql` and the `DB_*` values, then run
   `php database/migrate.php` (add `--seed` for the demo data). Run it again after every update: it upgrades an
   existing database in place (new tables and columns, old city delivery zones become states) without losing data.
4. **Backend hosting** (cPanel or any PHP host): point the domain's document root to `backend/public`.
   `.htaccess` is included for Apache. Make `backend/storage` and `backend/public/uploads` writable.
   Set `APP_URL`, `FRONTEND_URL` and `CORS_ORIGINS` to your real URLs, and `APP_KEY` to a long random value.
5. **Frontend:** `cd frontend && VITE_API_URL=https://YOUR-API-DOMAIN npm run build`, then upload
   `frontend/dist`. Configure the host to serve `index.html` for every path (SPA fallback); on Apache the
   included `.htaccess` does this and sets caching.
   If the API and site share a domain, leave `VITE_API_URL` empty and route `/api` + `/uploads` to PHP.
6. **Google sign-in** (optional): see *Sign in with Google* below.
7. **Email + background worker:** fill in the `MAIL_*` values (see *Emails & notifications*) and add this cron job
   in cPanel → Cron Jobs, every minute: `php /home/USER/foodstuff/backend/bin/worker.php >/dev/null 2>&1`.
8. **First staff:** sign in as the seeded admin, change its password, then add your team in **Staff & access**.
9. Have a Nigerian lawyer review the Terms, Privacy Policy (NDPA 2023) and Refund Policy in
   `frontend/src/pages/Legal.jsx`.

## What's inside

**Customers:** onboarding · sign up / sign in (phone or email) · phone OTP · forgot password ·
**location picker** (all 36 states + FCT; served states with their areas, the rest "coming soon";
products, stores and checkout follow the chosen state) · home with saved stores first · market search
with "N stores sell X" and best price · categories · store pages · product page with measures (mudu,
derica, paint bucket, bags), bulk price, "sold out → Rukky's Pantry has it", restock alerts · basket
grouped by store · checkout with state, city/town, landmark, delivery slot, substitution choice, promo
codes (WELCOME0, GRAINS10), Paystack or wallet ·
**track by order ID** (`/track`, no sign-in: order ID + phone; the order emails link to it) · **recent orders & Buy again** on Home and Account · **purchase history** (spend summary, search, filters, grouped by month, Buy again) · **receipts** (print / save as PDF / share) · order tracking with rider, dispatch number, delivery code and timeline · notifications · support
tickets with photo upload · wallet and points · saved addresses · delete account · legal pages.

**Admin:** dashboard (revenue, orders, low stock, weekly chart, top stores) · products with photo upload,
prices per measure, stock, bulk price, delivery days and the states it delivers to, compare group, draft/live ·
orders & dispatch (pack → assign rider + dispatch number → delivered, cancel with wallet refund) ·
support tickets (reply, refund to wallet, resolve) · stores, riders, customers.

## Where we deliver

States and their delivery areas live in `backend/src/Locations.php` (`SERVED`). Today: Lagos, FCT (Abuja),
Oyo, Ogun, Rivers and Enugu. Each product lists the states it delivers to (`delivery_zones`, set in Admin →
Products). The shopper's state is sent as `?state=` on catalogue requests; quotes and orders are checked
against the delivery address's state on the server. To open a new state, add it to `SERVED` with its areas.

## Address search & location (free)

"Use my current location" and the address search at checkout use **Photon**, a free OpenStreetMap
geocoder (no API key, no billing). The browser only talks to our API (`/api/geo/search`,
`/api/geo/reverse`); `backend/src/Geo.php` calls Photon, caches results for a week, and maps answers
to our states. If Photon can't be reached, search still works from our own list of delivery areas.
Set `GEO_URL` to your own Photon server for heavy traffic, or `off` to disable. Google Places can be
swapped in later inside `Geo.php` (it has a free monthly allowance, then bills per request).

## Addresses & delivery prices (Chowdeck-style)

- **Find any area:** address search knows about 200 neighbourhoods in the states we serve (Awoyaya, Sangotedo,
  Lakowe, Ikotun, Gwarinpa, Bodija…, see `backend/src/Areas.php`) and works even if the map search is down.
  Streets come from OpenStreetMap (Photon).
- **Exact spot:** checkout asks the customer to drag a map so the pin sits on their gate, plus house number,
  landmark / bus stop and rider instructions. Orders show the rider note and an "Open pin in Google Maps" link.
- **You set the prices (Admin → Delivery prices):** for each store, a price per area (Awoyaya, Ikeja, Lekki…)
  and an "everywhere else in Lagos" price. The page shows each area's distance from the store and a suggested
  price, and "Fill empty with suggested" fills the rest. Areas with no price use the suggestion by distance
  (`DELIVERY_*` in `.env`), so delivery is never free by mistake. The customer's pin is matched to the nearest area.
- **Surge (Admin → Delivery prices → Surge):** one-tap surges (Rain +30% for 2 h, Busy now, Fuel scarcity) and
  rules by day, time, dates and state (e.g. Friday 4–8pm +15% in Lagos, Christmas rush +10% from 20 Dec).
  Rules add a percent and/or an amount; a surge limit caps the total. Customers see "Busy time (Rain): +30%".
- **Price is locked:** the customer pays exactly what checkout showed. If a surge starts while they're paying,
  they're shown the new price and tap Pay again; nobody is charged more without seeing it.
- **Order for someone else:** "Who is receiving this order? Me / Someone else". The rider calls the receiver,
  and they get the delivery code and tracking link by email (if the customer adds their email), and the
  customer can send it on WhatsApp with one tap from the order page.
- **Map tiles:** OpenStreetMap's public tiles are fine to start. For heavy traffic set `VITE_MAP_TILES` to a
  tile provider (MapTiler, Stadia Maps, or your own) — e.g. `https://tiles.example.com/{z}/{x}/{y}.png`.

## Sign in with Google

Customers can tap **Continue with Google** on the sign-in and sign-up screens. New customers then add their
phone number (riders call it). Google has already confirmed their email, so there's no code to type. Someone who already has an
account connects Google once in **My account → Edit profile**, after signing in with their password: we never
join accounts just because the email matches, since emails on old accounts were never checked.

Set it up with the business Gmail (about 10 minutes, free):

1. Sign in to <https://console.cloud.google.com> with the business Gmail and create a project, e.g. "Foodstuff".
2. **APIs & Services → OAuth consent screen** (also called *Google Auth Platform → Branding*): choose
   **External**, app name "Foodstuff", support email, the logo, and links to your home page, `/legal/privacy`
   and `/legal/terms`. Authorised domain: your domain (e.g. `foodstuff.ng`). Scopes: just the default
   *email*, *profile* and *openid*. Then **Publish app** (Audience → In production) so anyone can use it.
3. **Credentials → Create credentials → OAuth client ID → Web application.** Under **Authorised JavaScript
   origins** add every address the site opens on, e.g. `https://foodstuff.ng`, `https://www.foodstuff.ng`
   and, for testing, `http://localhost:5173`. No redirect URIs are needed (we use Google's pop-up).
4. Copy the **Client ID** (it ends in `.apps.googleusercontent.com`; it is not secret) into
   `GOOGLE_CLIENT_ID` in `backend/.env` and `VITE_GOOGLE_CLIENT_ID` in `frontend/.env`, then rebuild the frontend.
   You don't need the client *secret*.

The server checks every Google sign-in itself: Google's signature, that it was made for your Client ID, that it
hasn't expired, and that Google has verified the email. Leave the two values empty to hide the Google button.

## Product photos

Admins can add up to 8 photos per product (choose several at once, or drop them on the box), move them
around and pick the cover. Each upload is turned the right way up and saved as two light WebP copies: a small
one for cards and lists and a large one for the product page, so phones download far less. The original is
kept. `php database/migrate.php` makes the copies for photos that don't have them yet.

## Speed

- Only the home page and market are in the first download; every other screen is its own small file,
  fetched on first use, and the most used ones are fetched quietly once the page is idle.
- Pages you've visited (and products you touch or hover) show instantly from memory while fresh data loads.
- The API answers repeat requests with a tiny "not changed" (ETag / 304) instead of the whole page.
- Photos are WebP, sized for where they're shown, and load only when scrolled into view.
- React and the icons are separate files, so browsers keep them across our releases. On Apache, copy
  `frontend/public/.htaccess` (it ends up in `dist/`): it caches built files for a year and compresses text.

## Seasonal designs

The logo and home page dress up by themselves: a Santa cap for Christmas (1–26 Dec), party hat for New Year
(27 Dec – 4 Jan), bunny ears for Easter (Good Friday – Easter Monday, worked out each year), crescent and lantern
for Ramadan, stars for Eid al-Fitr (Umm al-Qura calendar), and the flag for Independence Day (29 Sep – 2 Oct).
Customers see a greeting on the home page that they can close.

Admins control it in **Admin → Seasonal design**: stop everything with one switch, switch single seasons off,
**Preview** a design on your own screen (`/?season=ramadan`), or **Show now** to start one by hand (for example
when the moon is sighted a day early), then **Back to automatic**. Receipts always print the plain logo.

## SEO

- `frontend/index.html`: title, description, keywords, canonical, Open Graph / WhatsApp / X cards
  (`public/og-image.jpg`), and JSON-LD (Organization, WebSite with site search).
- Every public page sets its own title, description, keywords and canonical (`src/lib/seo.js`), with
  Product + Offer + Breadcrumb JSON-LD on product pages and GroceryStore JSON-LD on store pages.
  Private pages (basket, checkout, account, admin) are `noindex`.
- `public/robots.txt`, `public/manifest.webmanifest`, and a live `sitemap.xml` from the API
  (`GET /sitemap.xml`: home, market, categories, stores, every live product). On your host, route
  `/sitemap.xml` to the PHP API like `/api`.
- Set `VITE_SITE_URL` in `frontend/.env` and the `Sitemap:` line in `robots.txt` to your real domain,
  then submit the sitemap in Google Search Console.
- This is a single-page app: Google renders JavaScript, so pages are indexed, but WhatsApp/Facebook link
  previews only see the tags in `index.html`. For per-product link previews, add server-side rendering
  or a prerender service later.

## Emails & notifications

Everything goes through one queue (`outbox` table). It is retried with back-off if a server is down, and sent by
`bin/worker.php` (cron, every minute) plus a few right after each request.

Every stage of an order is announced in the app, as a phone notification and by email (with a progress
tracker and the delivery code). The order page also refreshes itself every 20 seconds while the order is moving.
**SMS is switched off for now** (`SMS_ENABLED=0`, the default), so email carries everything SMS used to:
sign-up codes, password reset codes, staff and rider invites, new deliveries for riders and the gift code.
Because of that, **an email address is required** to sign up, and for new staff and riders. Customers who signed
up before without an email are asked for one on the confirm screen. The SMS column below is what goes out once
you set `SMS_ENABLED=1` (every SMS is ready, including the cancellation one); while it's off, those are only logged.

| Event | In app + phone notification | Email | SMS (when switched on) |
| --- | --- | --- | --- |
| Sign-up | ✓ welcome | ✓ 6-digit confirm code + welcome | 6-digit code (replaces the email code) |
| Forgot password | | ✓ 6-digit reset code (sign in with email or phone) | 6-digit code (replaces the email code) |
| Paid: order confirmed | ✓ | ✓ tracker + delivery code | ✓ delivery code + tracking link (and to the receiver if it's a gift; the receiver also gets an email if you add theirs) |
| Packing | ✓ | ✓ | |
| Packed, waiting for a rider | ✓ | ✓ | |
| Rider assigned | ✓ | ✓ rider name, phone, bike, dispatch no. (rider gets an email with the job) | ✓ same + rider's WhatsApp link (rider gets the address + customer's WhatsApp) |
| Rider picked up | ✓ | ✓ | |
| Rider is outside | ✓ | ✓ | ✓ "rider is outside, give code …" |
| Delivered (rider enters the code, or dispatch marks it) | ✓ customer + admin + dispatch | ✓ | |
| Cancelled | ✓ | ✓ (refund to wallet) | ✓ order cancelled + refund note |
| Password changed / account deleted | | ✓ | ✓ (deleted) |
| New staff / new rider | | ✓ set-password link (email required) | ✓ set-password link |
| Holiday greeting (Seasonal design → switch on) | ✓ if they allowed deals | ✓ subscribers | |
| Admin message (Messages to customers) | ✓ | ✓ subscribers | ✓ opted-in only |

- **Email** uses our own SMTP client (`src/Mailer.php`), TLS only, with escaped templates (`src/Emails.php`).
  Every marketing email has an unsubscribe link and the one-click `List-Unsubscribe` header Gmail and Yahoo require.
  Tip: in cPanel turn on SPF, DKIM and add a DMARC record (Email Deliverability) so mail lands in the inbox.
- **Phone notifications** are Web Push (free; Android, Chrome, Edge, Firefox, and iPhone after *Add to Home Screen*).
  Customers turn them on from the order page or **Account → Notification settings**; we only ask after a tap.
- **Subscribe / unsubscribe:** footer sign-up with a confirmation email (double opt-in), one-click unsubscribe links,
  and per-channel switches in Notification settings. Order updates are always sent.
- **WhatsApp:** free chat buttons (wa.me) for customers, riders and staff. Sign-up asks once, with “this number is on
  WhatsApp” ticked by default. Automatic WhatsApp messages need the paid WhatsApp Business API and aren't used.

## App on phones (PWA) and error pages

- **Install as an app:** on a phone or tablet's first visit (after the welcome screen and the location question)
  customers are offered *Get the Foodstuff app*. Android/Chrome: one tap, *Install the app*. iPhone/iPad: the
  Share → Add to Home Screen steps (Apple doesn't allow a button). *Keep using the website* is remembered and we
  never ask again; *Not now* asks again in a week. Anyone can install later from **Account → Get the Foodstuff app**.
  It opens full screen with its own icon (`manifest.webmanifest`, `icon-192.png`, `icon-maskable-512.png`).
- **Error pages:** page not found (404), no access (403), signed out (401), too many tries (429), server problem (500),
  maintenance (503), offline, and a crash screen that reloads to the latest version after an update. If the phone is
  offline, a bar says so and new pages show a friendly offline page instead of the browser's error.
  Apache also serves `404.html`, `500.html` and `503.html` if PHP itself is down.
- **Maintenance:** set `MAINTENANCE_MODE=1` in `backend/.env`. Customers see "We're making Foodstuff better";
  staff and riders can still sign in and work, and Paystack payments are still recorded.

## Staff, riders and privacy

Only an **admin** (the owner) adds staff and chooses their job in **Staff & access**. They get an email link to
set their own password; nobody sends passwords.

| Job | Can |
| --- | --- |
| Owner / admin | Everything: staff, riders, prices, delivery prices, seasons, messages, activity log |
| Products & prices | Add products, change prices and stock, upload photos (each price change is logged) |
| Customer support | Tickets, orders, customers (details hidden until “Show” with a reason) |
| Dispatch | Pack orders, assign riders, mark delivered; sees the address while an order is active |
| Rider | Only the rider app at `/rider`: their deliveries, call / WhatsApp / directions, picked up, arrived, delivered with the customer's code |

- Customer phone numbers, emails and addresses are masked in the dashboard. Showing them needs a reason and is written
  to the **Activity log** (who, when, why). Full delivery details are only visible while an order is being delivered.
- Security: prepared SQL everywhere (no injection), column allow-lists, escaped output in React and emails (no
  cross-site scripting), strict Content-Security-Policy on the site and API, no script execution in `uploads/`,
  rate limits on sign-in, codes and sign-ups, login lock-out, signed links for unsubscribe, HSTS on https.

## API overview

Seasonal design: `GET /api/theme` (current season), `GET/POST /api/admin/seasons` (admin).


All endpoints are under `/api` and return JSON. Signed-in requests send `Authorization: Bearer <token>`.
See `backend/src/routes.php` for the full list.
