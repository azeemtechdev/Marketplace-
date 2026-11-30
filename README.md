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
- Product page at `/p/<id>` with photo gallery, price, stock and seller details

## Coming next

1. Orders, reviews and reports
2. Admin pages
3. In-app payments (escrow) and delivery
4. Phone notifications for new messages

The database for steps 1 and 2 is already in place in `supabase/`.

## Where things are

| Path | What |
|---|---|
| `supabase/` | Database migrations and the setup guide |
| `src/app/` | Pages (`page.tsx` files) and form actions (`actions.ts`) |
| `src/lib/config.ts` | App name, naira formatting, list of states |
| `src/lib/supabase/` | Database connection helpers |
| `.env.example` | Template for your `.env.local` settings |
