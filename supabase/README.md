# Database setup (Supabase)

Everything the marketplace needs in the database is in this folder. Follow
the steps below once, on your laptop. Steps 1 to 6 take about 20 minutes;
Step 7 (emails) can wait until you have a domain.

```
supabase/
├── README.md          ← this guide
├── all_in_one.sql     ← every migration joined into one file (for copy and paste)
└── migrations/        ← the same SQL split into 10 ordered files
    ├── 20261130000001_tables.sql
    ├── 20261130000002_functions_and_triggers.sql
    ├── 20261130000003_security_policies.sql
    ├── 20261130000004_storage_and_realtime.sql
    ├── 20261130000005_seed_categories.sql
    ├── 20261130000006_search_sorting.sql
    ├── 20261201000007_hardening_and_speed.sql
    ├── 20261201000008_smaller_photo_limit.sql
    ├── 20261201000009_email_notifications.sql
    └── 20261201000010_account_deletion.sql
```

## Step 1: Create the Supabase project

1. Go to <https://supabase.com> and sign up (the free plan is enough to start).
2. Click **New project**.
3. Fill in:
   - **Name**: anything, e.g. `marketplace`
   - **Database password**: generate a strong one and **save it somewhere safe**
   - **Region**: pick the closest to Nigeria. Europe (London, Frankfurt or
     Paris) is usually the fastest option.
4. Click **Create new project** and wait a minute or two until it is ready.

## Step 2: Run the migrations

Use **one** of the two options. Option A needs nothing installed.

### Option A: copy and paste (easiest)

1. In the Supabase dashboard, open **SQL Editor** in the left menu.
2. Click **New query**.
3. Open `supabase/all_in_one.sql` from this repo, copy the whole file, and
   paste it into the editor.
4. Click **Run**. You should see `Success. No rows returned`.

Run it **once only**. Running it a second time will fail with "already
exists" errors (that is harmless, nothing is damaged, but it will not apply
again). If something goes wrong halfway, see "Starting over" at the bottom.

### Option B: Supabase CLI (better long term)

For people comfortable with the terminal: future database changes become
one command. **Pick one option and stick to it.** If you set up with
Option A, keep adding new files through the SQL Editor; `db push` would
otherwise try to run every file again and fail.

```bash
# in the repo root, with Node.js installed
npx supabase login
npx supabase link --project-ref YOUR_PROJECT_REF
npx supabase db push
```

`YOUR_PROJECT_REF` is the code in your dashboard URL:
`https://supabase.com/dashboard/project/<this part>`. The `link` command
asks for the database password from Step 1. If it complains that it cannot
find `supabase/config.toml`, run `npx supabase init` first (answer "no" to
its questions), then try again.

## Step 3: Check that it worked

In the dashboard:

- **Table Editor** shows 12 tables: `profiles`, `profile_private`,
  `categories`, `stores`, `products`, `conversations`, `messages`, `orders`,
  `order_items`, `reviews`, `reports`, `notification_log`.
- The `categories` table has 16 rows (Gadgets & Phones, Electronics,
  Furniture, ...).
- **Storage** shows 4 buckets: `avatars`, `store-assets`, `product-images`,
  `chat-images`.

## Step 4: Sign-in settings

Go to **Authentication** in the dashboard.

1. **Sign In / Providers → Email**: leave enabled. This is what the app uses
   to start with (email + password; the phone number is collected as a
   normal field).
2. **URL Configuration**:
   - **Site URL**: `http://localhost:3000` while developing. Change it to
     your real address when you deploy (e.g. `https://yourapp.com`).
   - **Redirect URLs**: add `http://localhost:3000/**` and later
     `https://yourapp.com/**`.
3. Optional while testing: under the Email provider, turn off **Confirm
   email** so test accounts work instantly. **Turn it back on before real
   people use the app.** With it off, anyone can create unlimited throwaway
   accounts, which makes spam and fake reviews much easier.

Notes for later:

- Supabase's built-in email sender is only meant for trying things out: it
  sends a few emails an hour, and may only deliver to your own (Supabase
  team) email address. That is why switching **Confirm email** off is the
  easiest way to test with a second account. Before launch, connect your
  own email service under **Authentication → Emails → SMTP Settings**
  (Resend, Brevo and similar have free tiers).
- Signing in with a phone number and SMS code needs a paid SMS provider. We
  are leaving that for a later version.

## Step 5: Connect the app

1. In the dashboard open **Project Settings → API Keys** (the project URL is
   under **Project Settings → Data API**, and the **Connect** button at the
   top of the dashboard shows both together).
2. In the project folder, make a copy of `.env.example` named `.env.local`.
   In the terminal:

   ```bash
   cp .env.example .env.local        # Mac or Linux
   copy .env.example .env.local      # Windows
   ```

   Names that start with a dot are hidden in Finder and File Explorer;
   open the file from your code editor instead.
3. Open `.env.local` and fill in the first three values:

   ```
   NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=your anon / publishable key
   NEXT_PUBLIC_SITE_URL=http://localhost:3000
   ```

   The file also has three lines for your business name, support email
   and support WhatsApp number. They appear on the Help, Terms and Privacy
   pages. You can leave them for now, but fill them in before launch.

4. Start the app:

   ```bash
   npm install
   npm run dev
   ```

   The first `npm install` takes a minute or two. When the terminal shows
   `Ready`, open <http://localhost:3000>. The home page should list the
   market sections from your database. If it does, the app is connected.

   If you change `.env.local` later, stop the app (**Ctrl+C**) and run
   `npm run dev` again; it only reads the file when it starts.

**Keys:** the *anon* (also called *publishable*) key is safe to use in the
app. The *service_role* (also called *secret*) key bypasses every security
rule. Never put it in `.env.local` values starting with `NEXT_PUBLIC_`, never
commit it, never share it.

## Step 6: Make yourself the admin

1. Register in the app with your own email (a normal sign-up).
2. In the dashboard **SQL Editor**, run this with your email:

   ```sql
   update public.profiles
   set role = 'admin'
   where id = (select id from auth.users where email = 'you@example.com');
   ```

3. Reload the app and open **Account** (in the bottom bar on a phone, the
   top bar on a computer). An **Admin** item now appears there. You can also
   go straight to `/admin`.

Admins can verify and suspend stores, manage market sections, handle
reports, and see or cancel any order. To make someone else an admin, run
the same SQL with their email.

## Step 7: Email notifications (recommended before you invite sellers)

Without this, a seller only finds out about a new order or message when
they open the app. With it, the database emails:

- the **seller** when an order is placed, when the buyer cancels or
  confirms receipt, and when a buyer messages them;
- the **buyer** when their order is confirmed, sent out, delivered or
  cancelled, and when the seller replies.

Chat emails are sent once per burst (when a chat goes from "all read" to
"one unread") and never contain the message text. Anyone can switch the
emails off on their Account page.

Emails go out through [Resend](https://resend.com). Its free plan is
enough to start. You can use the same Resend account for Supabase's own
sign-up emails (Step 4, SMTP settings).

1. **Resend:** create an account, add your domain under **Domains** and
   follow its instructions until the domain shows as verified. Then create
   an API key under **API Keys** (it starts with `re_`).
2. **Supabase → Database → Extensions:** check that `pg_net` is switched
   on. The migration tries to switch it on for you.
3. **Supabase → SQL Editor:** run this with your own values:

   ```sql
   select vault.create_secret('re_your_api_key',                      'resend_api_key');
   select vault.create_secret('Marketplace <hello@yourdomain.com>',   'email_from');
   select vault.create_secret('https://yourapp.com',                  'site_url');
   select vault.create_secret('Marketplace',                          'app_name');  -- optional
   ```

   `email_from` must use the domain you verified in Resend. `site_url` is
   where the buttons in the emails lead.
4. **In the app:** open **Admin → Emails** and tap **Send me a test
   email**. The page lists every notification and whether it was sent.

If the test does not arrive:

| The Emails page says | Meaning |
|---|---|
| Email not set up | A secret from step 3 is missing (the reason names it), or `pg_net` is off. |
| Failed | The database could not make the request. The reason is shown. |
| Sent, but nothing arrives | The request left the database but Resend refused it, usually a wrong API key or an unverified domain. Check **Logs** in Resend. You can also run `select id, status_code, content from net._http_response order by id desc limit 5;` in the SQL Editor. |

To change a value later, delete the old secret under **Project Settings →
Vault** and create it again.

**Honest note:** the rules for who gets emailed, and the guarantee that a
problem with email never blocks an order or message, were tested. The
actual sending through `pg_net`, Vault and Resend could not be tested
where this was built, so treat step 4 as the real test and report what
the Emails page shows if it fails.

---

## How the database is organised

| Table | What it holds |
|---|---|
| `profiles` | Public part of every user: name, photo, role (`buyer`, `seller`, `admin`). Created automatically on sign-up. |
| `profile_private` | Private part: phone, address, and which store's link the user registered through. Only the user and admins can read it. |
| `categories` | The sections of the market. |
| `stores` | One per seller. `slug` is the shareable link: `yourapp.com/s/<slug>`. |
| `products` | A store's listings. Prices are in naira. |
| `conversations`, `messages` | Buyer ↔ store chat. Only the two people in a chat can read it. |
| `orders`, `order_items` | Orders and the products in them. |
| `reviews` | One rating per buyer per store, after a delivered order; the store rating updates automatically. |
| `reports` | Complaints about a store, product or chat message, for admin review. |
| `notification_log` | Every email notification and whether it was sent. Admins only. |

Rules the database enforces by itself, whatever the app does:

- A user can only become an admin from the SQL Editor or by another admin,
  and the public cannot see who the admins are.
- Opening a store makes a buyer a seller. One store per person.
- A seller cannot verify their own store, change its rating, or change its
  link after creating it.
- A buyer cannot set their own price: orders are created by the
  `place_order` function, which reads prices and stock from the database.
- Stock is only taken when the **seller confirms** an order, so a fake order
  cannot make a product show "Sold out". Cancelling a confirmed order puts
  the stock back.
- A buyer can have at most 3 unconfirmed orders with one store, 10 in total.
- Order status can only move in allowed steps (see below).
- A review needs a delivered order from that store, cannot be moved to
  another order or store, and each buyer can review a store once.
- Chat photos are only visible to the two people in the chat.
- Sellers' phone numbers and addresses are readable only by the seller and
  admins. Reports are readable only by admins.
- Dates are set by the database, so a product cannot be pushed to the top
  of "newest" with a fake date and a chat message cannot be backdated.
- Limits against spam: 30 chat messages a minute and 40 new chats a day per
  person, 10 reports a day, 500 products per store, 3,000 product photos
  per seller, and nobody can report their own message.
- A suspended store cannot send chat messages.

### Functions the app calls

| Function | Purpose |
|---|---|
| `search_products(p_query, p_category, p_min_price, p_max_price, p_state, p_condition, p_sort, p_limit, p_offset)` | Search, filter and sort products. |
| `start_conversation(p_store_id, p_product_id)` | Open (or reopen) the chat with a store. |
| `mark_conversation_read(p_conversation_id)` | Clear the unread badge. |
| `place_order(p_store_id, p_items, p_delivery_address, p_delivery_state, p_delivery_city, p_phone, p_payment_method, p_note)` | Create an order. `p_items` looks like `[{"product_id": "...", "quantity": 2}]`. |
| `update_order_status(p_order_id, p_status)` | Move an order forward or cancel it. |
| `my_referral_count()` | For a seller: how many people registered through their link (confirmed emails only). |
| `my_badges()` | Unread chats and new orders for the navigation, in one request. |
| `store_contacts(p_store_ids)` | Phone and address of stores, for the owner and admins only. |
| `is_admin()` | Whether the signed-in user is an admin. |

### Order steps

```
pending ──seller──> confirmed ──seller──> out_for_delivery ──seller or buyer──> delivered
   │                    │
   └─ buyer or seller ──┴─ seller ──> cancelled
```

### Where uploaded files go

| Bucket | Path | Visible to |
|---|---|---|
| `avatars` | `<user id>/<file>` | everyone |
| `store-assets` | `<user id>/<file>` (logo, banner) | everyone |
| `product-images` | `<user id>/<file>` | everyone |
| `chat-images` | `<conversation id>/<file>` | the two people in the chat |

Images only (WebP, JPEG, PNG). The limit is 1 MB per file (2 MB for
avatars), but the app never comes close:

- Before uploading, the seller's phone resizes every product photo,
  converts it to **WebP** and squeezes it to **at most 250 KB**, starting
  at high quality and only lowering it if the photo is still too big.
- A second, small copy (at most 40 KB, named `...-s.webp`) is saved for
  lists and cards, so browsing uses very little data. The large copy
  (`...-l.webp`) is only loaded on the product page.
- Chat photos are compressed the same way, to at most 200 KB, store logos
  to 60 KB and banners to 180 KB.
- Phones that cannot save WebP (some older iPhones) save JPEG at the same
  sizes instead.

So one product photo takes at most about 290 KB of storage in total, and
1 GB of storage holds at least 3,500 product photos. Deleting a product or
removing a photo deletes its files.

### How the store link gives the seller credit

When someone opens `yourapp.com/s/ade-gadgets` and registers, the app sends
`ref: "ade-gadgets"` with the sign-up. The database saves that store on the
new user's `profile_private.referred_by_store_id`, and the seller sees the
total through `my_referral_count()`.

## Before real people use the app: security checklist

The code and database rules were reviewed and hardened, but these settings
live in dashboards, so only you can do them.

**Supabase dashboard**

- [ ] **Authentication → Sign In / Providers → Email:** "Confirm email" is
      **on**.
- [ ] **Authentication → URL Configuration:** Site URL is your real address,
      and the redirect list holds only your real address (remove
      `http://localhost:3000/**` when you no longer develop against this
      project).
- [ ] **Authentication → Emails → SMTP Settings:** your own email service is
      connected (sign-up and password-reset emails depend on it).
- [ ] **Authentication → Sign In / Providers → Email:** minimum password
      length is 8 or more. If your plan offers "Leaked password protection",
      switch it on.
- [ ] **Advisors → Security Advisor:** run it once after the migrations and
      read anything it flags.
- [ ] **Never** paste the `service_role` / secret key into the app, a chat or
      a screenshot, and never switch off "Row Level Security" on a table.
- [ ] Backups: the free plan keeps no automatic backups. Move to a paid plan
      (daily backups) before the data matters.

**Where the app is hosted (for example Vercel)**

- [ ] `NEXT_PUBLIC_SITE_URL` is your real `https://` address.
- [ ] `NEXT_PUBLIC_COMPANY_NAME`, `NEXT_PUBLIC_SUPPORT_EMAIL` and (optional)
      `NEXT_PUBLIC_SUPPORT_WHATSAPP` are set, so the Help, Terms and
      Privacy pages show who runs the market and how to reach you.
- [ ] A lawyer has read the Terms and Privacy pages (`src/app/terms`,
      `src/app/privacy`). They were written to match how the app really
      works, but they are a starting draft, not legal advice.
- [ ] Choose a hosting region close to your Supabase region; every page
      talks to the database, so distance is felt on every tap.

**Deleting an account on request**

People have a legal right to have their account deleted. When someone asks
(from the email address on the account):

1. **Storage:** open each of `product-images`, `store-assets` and `avatars`
   and delete the folder named with that user's id, if there is one. (Find
   the id under **Authentication → Users**.)
2. **Authentication → Users:** find the user, then **Delete user**.

The database then removes their profile, store, products, chats and
reviews by itself. Orders they were part of stay as a record for the other
person, but no longer point at the deleted person; a deleted buyer's
address, phone number and note are wiped from them, and their orders that
were still waiting for a seller are cancelled.

**Day to day**

- To block an abusive person entirely: **Authentication → Users**, find
  them, **Ban user**. To hide a bad store, use **Admin → Stores → Suspend**
  in the app.
- Optional speed-up: **Project Settings → JWT Keys**, move to the newer
  signing keys. The app then checks logins without a network round trip.

## Changing the database later

Never edit a migration file that has already been run. Changes come as new,
higher-numbered files in `migrations/`. Apply each new file once, in order:
paste it into the SQL Editor (Option A), or run `npx supabase db push`
(Option B). See "Getting updates" in the main [README](../README.md).

## Starting over

If a run failed halfway and you want a clean slate **on a project with no
real data**, the simplest fix is to delete the project (**Project Settings →
General → Delete project**), create a new one, and repeat from Step 1.

## Troubleshooting

| Problem | Fix |
|---|---|
| `node` or `npm`: "command not found" / "not recognized" | Node.js is not installed, or the terminal was open before you installed it. Install it, close the terminal, open a new one. |
| `relation "..." already exists` | The migrations were already run. Nothing to do. |
| "Almost there: connect the database" on the home page | `.env.local` is missing or still has the example values. Fill it in, then restart `npm run dev`. |
| Home page shows no sections | Check the two Supabase values in `.env.local`, then restart `npm run dev`. |
| The terminal says it is using port 3001 instead of 3000 | Another program (often an earlier `npm run dev`) is using 3000. Close it and start again, otherwise email links point to the wrong address. |
| A confirmation or password-reset link says it has expired | Open the link in the same browser you signed up or asked from. Links also work only once. |
| Photos do not upload | Check **Storage** has the four buckets from Step 3. If they are missing, the migrations did not finish; see "Starting over". |
| New chat messages take a few seconds to appear | The app checks every few seconds when the live connection is unavailable. If it never becomes instant, check that Realtime is enabled for the project in the Supabase dashboard. |
| Opening `http://<laptop address>:3000` on your phone does not work properly | The development server only fully serves `localhost`. Use the online address from "Put it online" in the main README instead; installing the app also needs that `https://` address. |
| Sign-up says "email rate limit exceeded" | You hit the built-in email limit. Wait an hour, or turn off **Confirm email** while testing, or set up SMTP. |
| Confirmation link opens the wrong site | Fix **Site URL** and **Redirect URLs** in Step 4. |
| `permission denied` or `row-level security` errors in the app | That user is not allowed to do that action; this is the security rules working. |
