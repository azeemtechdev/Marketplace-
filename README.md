# Marketplace

An online market for Nigeria where every seller has a store inside a market
section (Gadgets, Electronics, Furniture, Building Materials, ...). Buyers
find a store, chat with the seller and order without leaving the app. Every
store has its own link to share on WhatsApp.

Built with Next.js and Supabase.

## Getting started on your laptop

About an hour the first time. Do the steps in order.

| Step | What | Time |
|---|---|---|
| 1 | Install the tools | 10 min |
| 2 | Get the code | 2 min |
| 3 | Set up the database and connect the app ([supabase/README.md](supabase/README.md), Steps 1–6) | 20 min |
| 4 | [Try it out](#try-it-out) with two accounts | 15 min |
| 5 | [Put it online](#put-it-online-vercel) so you can use it on your phone | 15 min |
| 6 | Email notifications ([supabase/README.md](supabase/README.md), Step 7) | when you have a domain |

### 1. Install the tools

- **Node.js**, the **LTS** version from <https://nodejs.org> (it must be 20.9
  or newer). To check it worked, open a terminal (Terminal on a Mac,
  PowerShell on Windows) and run `node -v`.
- **Git**, from <https://git-scm.com>. If you prefer not to use the
  terminal for this, [GitHub Desktop](https://desktop.github.com) works
  too, or skip Git and download a ZIP in the next step.
- A code editor is handy for opening files: [VS Code](https://code.visualstudio.com) is free.

### 2. Get the code

In a terminal:

```bash
git clone https://github.com/azeemtechdev/Marketplace-.git
cd Marketplace-
```

Without Git: open <https://github.com/azeemtechdev/Marketplace->, click
**Code → Download ZIP**, unzip it, and open a terminal in that folder.

Every command below is run **inside this folder**.

### 3. Set up the database and connect the app

Follow **[supabase/README.md](supabase/README.md) from Step 1 to Step 6.**
At the end of Step 5 the app is running on your laptop at
<http://localhost:3000>; leave that terminal open while you use it, and
press **Ctrl+C** in it to stop the app.

### Try it out

A store cannot buy from itself, so you need **two accounts**: a seller and
a buyer. Use a normal browser window for one and a **private / incognito
window** for the other, so both can be logged in at once.

> While testing, switch **Confirm email** off (supabase/README.md, Step 4).
> Otherwise the second account needs a confirmation email that Supabase's
> built-in sender may not deliver.

1. **Window 1 (you, the seller):** sign up, make yourself admin (Step 6),
   tap **Sell**, open your store, then **Add product** with a photo.
2. **Window 2 (the buyer):** sign up with a different email, find the
   product from the home page or search, tap **Chat** and send a message,
   then **Order now**.
3. **Window 1:** the Chats and Orders badges light up. Reply in the chat,
   then open **Orders → Store orders**, **Confirm order**, **Mark as sent
   out**.
4. **Window 2:** open the order, tap **I have received it**, and rate the
   store.
5. **Window 1:** open **Account → Admin** to see reports, stores, orders and
   sections.

If something does not behave like this, check the Troubleshooting table at
the end of supabase/README.md, then tell me what you saw.

### Put it online (Vercel)

On your laptop the app only works on that laptop. To use it on your phone
and share store links, put it online. [Vercel](https://vercel.com) is made
by the people behind Next.js and its free plan is enough to start. (The
screens may be labelled slightly differently from what is written here.)

1. Sign up at vercel.com **with your GitHub account**.
2. **Add New → Project**, and import the `Marketplace-` repository.
3. Before you press **Deploy**, open **Environment Variables** and add every
   line from your `.env.local` (name on the left, value on the right). Press
   **Deploy** and wait a minute or two.
4. Vercel gives you an address like `https://marketplace-abc.vercel.app`.
   - In Vercel: **Settings → Environment Variables**, change
     `NEXT_PUBLIC_SITE_URL` to that address, then **Deployments → ⋯ →
     Redeploy**. (Settings that start with `NEXT_PUBLIC_` only take effect
     after a redeploy.)
   - In Supabase: **Authentication → URL Configuration**, set **Site URL**
     to that address and add `https://marketplace-abc.vercel.app/**` to
     **Redirect URLs**.
   - If you set up emails (Step 7), update the `site_url` secret too.
5. **Make it fast:** in Vercel, **Settings → Functions**, choose the region
   closest to your Supabase region (for example London or Frankfurt).
6. Open the address on your phone. On Android tap **Install** on the
   Account page; on iPhone use Safari's **Share → Add to Home Screen**.

From now on, every change pushed to GitHub is put online automatically.

**Your own domain** (for example `yourmarket.ng`): buy it from any domain
seller, add it in Vercel under **Settings → Domains** and follow the
instructions there, then repeat step 4 with the new address.

### Getting updates

When new work is added to the repository:

1. Get the new code: `git pull` in the project folder (or download the ZIP
   again).
2. Run `npm install` (new building blocks may have been added).
3. **Database changes:** look in `supabase/migrations/`. Each file is
   numbered. Paste every file **newer than the last one you ran**, one at a
   time and in order, into the Supabase SQL Editor. Keep a note of the last
   number you ran. Do **not** paste `all_in_one.sql` again.
   *(Up to now the last file is `...0010_account_deletion.sql`.)*
4. Restart the app (Ctrl+C, then `npm run dev`). Vercel updates itself.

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
  delivery or by transfer); sellers confirm (which takes the item out of
  stock), send out and mark as delivered; either side can cancel early
- Reviews: buyers rate a store once, after a delivered order; ratings show
  on the store page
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
| `public/` | App icons and the offline page |
