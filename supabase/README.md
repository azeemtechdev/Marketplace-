# Database setup (Supabase)

Everything the marketplace needs in the database is in this folder. Follow
the steps below once, on your laptop. It takes about 15 minutes.

```
supabase/
├── README.md          ← this guide
├── all_in_one.sql     ← every migration joined into one file (for copy and paste)
└── migrations/        ← the same SQL split into 6 ordered files
    ├── 20261130000001_tables.sql
    ├── 20261130000002_functions_and_triggers.sql
    ├── 20261130000003_security_policies.sql
    ├── 20261130000004_storage_and_realtime.sql
    ├── 20261130000005_seed_categories.sql
    └── 20261130000006_search_sorting.sql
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

This is the recommended way once you are comfortable, because future
database changes will just be new files in `migrations/` and one command.

```bash
# in the repo root, with Node.js installed
npx supabase login
npx supabase link --project-ref YOUR_PROJECT_REF
npx supabase db push
```

`YOUR_PROJECT_REF` is the code in your dashboard URL:
`https://supabase.com/dashboard/project/<this part>`. The `link` command
asks for the database password from Step 1.

## Step 3: Check that it worked

In the dashboard:

- **Table Editor** shows 11 tables: `profiles`, `profile_private`,
  `categories`, `stores`, `products`, `conversations`, `messages`, `orders`,
  `order_items`, `reviews`, `reports`.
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
   email** so test accounts work instantly. Turn it back on before launch.

Notes for later:

- Supabase's built-in email sender is limited to a few emails per hour. Before
  launch, connect your own email service under **Authentication → Emails →
  SMTP Settings** (Resend, Brevo and similar have free tiers).
- Signing in with a phone number and SMS code needs a paid SMS provider. We
  are leaving that for a later version.

## Step 5: Connect the app

1. In the dashboard open **Project Settings → API Keys** (the project URL is
   under **Project Settings → Data API**, and the **Connect** button at the
   top of the dashboard shows both together).
2. In the repo root, copy `.env.example` to a new file named `.env.local`.
3. Fill it in:

   ```
   NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=your anon / publishable key
   NEXT_PUBLIC_SITE_URL=http://localhost:3000
   ```

4. Start the app:

   ```bash
   npm install
   npm run dev
   ```

   Open <http://localhost:3000>. The home page should list the market
   sections from your database. If it does, the app is connected.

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

3. Reload the app. An **Admin** link now appears at the bottom of every
   page; it opens `/admin`.

Admins can verify and suspend stores, manage market sections, handle
reports, and see or cancel any order. To make someone else an admin, run
the same SQL with their email.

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
| `reviews` | One rating per delivered order; store rating updates automatically. |
| `reports` | Complaints about a store, product or chat message, for admin review. |

Rules the database enforces by itself, whatever the app does:

- A user can only become an admin from the SQL Editor or by another admin.
- Opening a store makes a buyer a seller. One store per person.
- A seller cannot verify their own store, change its rating, or change its
  link after creating it.
- A buyer cannot set their own price: orders are created by the
  `place_order` function, which reads prices and stock from the database.
- Order status can only move in allowed steps (see below), and cancelling
  puts the stock back.
- A review needs a delivered order from that store.
- Chat photos are only visible to the two people in the chat.

### Functions the app calls

| Function | Purpose |
|---|---|
| `search_products(p_query, p_category, p_min_price, p_max_price, p_state, p_condition, p_sort, p_limit, p_offset)` | Search, filter and sort products. |
| `start_conversation(p_store_id, p_product_id)` | Open (or reopen) the chat with a store. |
| `mark_conversation_read(p_conversation_id)` | Clear the unread badge. |
| `place_order(p_store_id, p_items, p_delivery_address, p_delivery_state, p_delivery_city, p_phone, p_payment_method, p_note)` | Create an order. `p_items` looks like `[{"product_id": "...", "quantity": 2}]`. |
| `update_order_status(p_order_id, p_status)` | Move an order forward or cancel it. |
| `my_referral_count()` | For a seller: how many people registered through their link. |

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

Images only (JPEG, PNG, WebP), up to 5 MB (2 MB for avatars).

### How the store link gives the seller credit

When someone opens `yourapp.com/s/ade-gadgets` and registers, the app sends
`ref: "ade-gadgets"` with the sign-up. The database saves that store on the
new user's `profile_private.referred_by_store_id`, and the seller sees the
total through `my_referral_count()`.

## Changing the database later

Never edit a migration file that has already been run. Add a new file in
`migrations/` with a later timestamp in its name, then either run
`npx supabase db push` or paste just that new file into the SQL Editor.

## Starting over

If a run failed halfway and you want a clean slate **on a project with no
real data**, the simplest fix is to delete the project (**Project Settings →
General → Delete project**), create a new one, and repeat from Step 1.

## Troubleshooting

| Problem | Fix |
|---|---|
| `relation "..." already exists` | The migrations were already run. Nothing to do. |
| Home page shows no sections | Check the two values in `.env.local`, then restart `npm run dev`. |
| Sign-up says "email rate limit exceeded" | You hit the built-in email limit. Wait an hour, or turn off **Confirm email** while testing, or set up SMTP. |
| Confirmation link opens the wrong site | Fix **Site URL** and **Redirect URLs** in Step 4. |
| `permission denied` or `row-level security` errors in the app | That user is not allowed to do that action; this is the security rules working. |
