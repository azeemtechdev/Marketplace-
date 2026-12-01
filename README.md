# Marketplace

An online market for Nigeria where every seller has a store inside a market
section (Gadgets, Electronics, Furniture, Building Materials, ...). Buyers
find a store, chat with the seller and order without leaving the app. Every
store has its own link to share on WhatsApp.

Built with Next.js and Supabase.

## Getting started on your laptop

1. Install [Node.js](https://nodejs.org) (version 20 or newer).
2. Set up the database: follow **[supabase/README.md](supabase/README.md)**
   from Step 1 to Step 6.
3. Run the app:

   ```bash
   npm install
   npm run dev
   ```

   Open <http://localhost:3000>.

## What works now

- Home page with the market sections
- Stores listed inside each section
- Public store page at `/s/<store-link>` with a WhatsApp link preview
- Register and log in (registering through a store link credits that seller)
- Open a store and get a shareable link, with a "Share on WhatsApp" button
- Sellers add, edit, hide and delete products with up to 8 photos (photos are
  shrunk on the phone before upload to save data)
- Search for products and stores, with filters for market section, state,
  condition and price, and sorting by price or newest
- Chat between buyer and seller: live messages, photos, product cards,
  unread badges, and a Chats inbox for both sides
- Orders: buyers order from a product page and pay the seller directly (on
  delivery or by transfer); sellers confirm, send out and mark as delivered;
  either side can cancel early and the stock goes back
- Reviews: buyers rate the store after delivery; ratings show on the store page
- Reports: buyers can report a store, a product or a chat message
- Admin pages at `/admin`: overview counts, reports, verify or suspend
  stores, all orders, and market sections
- Sellers can edit their store and upload a logo and banner
- Email notifications for new orders, order updates and new messages
  (needs the short set-up in `supabase/README.md`, Step 7)
- Account page to edit your name and phone, switch emails off, change
  password and log out
- Installs on a phone's home screen like an app (no app store), with an
  "Install" prompt on Android and instructions on iPhone, and a friendly
  page when the phone is offline
- Help and safety, Terms of use and Privacy policy pages
- Forgot-password flow by email
- Tab bar at the bottom on phones (Home, Chats, Orders, My store, Account)
  with badges for unread chats and new orders
- Product page at `/p/<id>` with photo gallery, price, stock and seller details

## Coming next

1. Name, logo and domain (the name "Marketplace" is a placeholder)
2. Phone notifications (the app can be installed, but it cannot yet buzz
   the phone; emails cover this for now)
3. Shopping cart, so one order can hold several products from a store
4. In-app payments (escrow) and delivery

## Before launch: things only you can fill in

- **Who runs the market.** Set `NEXT_PUBLIC_COMPANY_NAME`,
  `NEXT_PUBLIC_SUPPORT_EMAIL` and `NEXT_PUBLIC_SUPPORT_WHATSAPP` in
  `.env.local` (and in your hosting settings). Until then the Help page
  says "Contact details will be added here soon".
- **Terms and privacy.** The pages in `src/app/terms` and `src/app/privacy`
  describe how the app actually behaves, but have a lawyer read them. In
  particular check the minimum age (written as 18) and anything specific
  to your registered business.
- **App icon.** The icons in `public/icons/` and `src/app/icon.png` are
  drawn from the placeholder logo. Replace them when you have a real one.

## Security and speed

A full review was done after the first build. In short:

- The database is the security boundary. Every table has row-level rules,
  and the rules were tested by attacking the database directly as a
  visitor, a buyer, a seller and an admin.
- The app sends security headers and a content security policy
  (`next.config.ts`, `src/proxy.ts`), so it cannot be framed by another
  site and only loads scripts and pictures from itself and your Supabase.
- Spam and abuse limits live in the database (see `supabase/README.md`).
- Search and listings were benchmarked with 200,000 products.

### What keeps it fast

- **Photos** are compressed on the seller's phone to WebP before upload
  (at most 250 KB, plus a 40 KB copy for lists). See `src/lib/images.ts`.
- **Home and market section pages** read public data from a short-lived
  cache (`src/lib/public-data.ts`), so they usually need no database
  request. The cache refreshes every minute, and at once when a seller
  changes a product or an admin changes a store or section.
- **Every page starts appearing immediately.** The page frame and a
  loading outline are sent first; badges, reviews and "more from this
  store" fill in as they arrive.
- **One database trip per page** wherever possible: questions are asked
  together instead of one after another.
- **Going back** to a page seen in the last 30 seconds is instant.

Before launch, go through the **security checklist** in
[supabase/README.md](supabase/README.md).

Known limits, to revisit as the market grows:

- A seller can still get fake reviews by creating second accounts and
  ordering from themselves (now limited to one review per account per
  store). In-app payments are the real cure.
- There is no CAPTCHA on sign-up yet.
- Orders, chats and admin lists show the latest 100 items without paging.
- Very broad searches ("phone") take about 0.2 s at 200,000 products; a
  dedicated search service would be the next step beyond that.

## Look and feel

The design is set up in one place so it is easy to rebrand:

- **Name:** `APP_NAME` in `src/lib/config.ts`.
- **Colours:** the `--color-brand-*` (green) and `--color-gold-*` values at
  the top of `src/app/globals.css`. Change them and every screen follows.
- **Font:** Plus Jakarta Sans, set in `src/app/layout.tsx`.
- **Buttons, inputs, cards:** the `.btn`, `.input`, `.card` styles in
  `src/app/globals.css`.
- **Logo:** `src/components/Logo.tsx`.

## Where things are

| Path | What |
|---|---|
| `supabase/` | Database migrations and the setup guide |
| `src/app/` | Pages (`page.tsx` files) and form actions (`actions.ts`) |
| `src/components/` | Shared pieces: cards, navigation, chat, forms |
| `src/lib/config.ts` | App name, naira formatting, list of states |
| `src/lib/supabase/` | Database connection helpers |
| `.env.example` | Template for your `.env.local` settings |
