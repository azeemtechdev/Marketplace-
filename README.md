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

## Coming next

1. Sellers add products with photos
2. Search and filters
3. Chat between buyer and seller
4. Orders, reviews and reports
5. Admin pages
6. In-app payments (escrow) and delivery

The database for steps 1 to 5 is already in place in `supabase/`.

## Where things are

| Path | What |
|---|---|
| `supabase/` | Database migrations and the setup guide |
| `src/app/` | Pages (`page.tsx` files) and form actions (`actions.ts`) |
| `src/lib/config.ts` | App name, naira formatting, list of states |
| `src/lib/supabase/` | Database connection helpers |
| `.env.example` | Template for your `.env.local` settings |
