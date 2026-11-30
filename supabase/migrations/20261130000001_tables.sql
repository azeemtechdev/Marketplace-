-- =====================================================================
-- 01. TABLES
-- Core data model for the marketplace: profiles, market sections
-- (categories), stores, products, chat, orders, reviews and reports.
-- Money is stored in naira as numeric(12,2).
-- =====================================================================

create extension if not exists pg_trgm with schema extensions;

-- ---------- enums ----------
create type public.user_role         as enum ('buyer', 'seller', 'admin');
create type public.store_status      as enum ('active', 'suspended');
create type public.product_condition as enum ('new', 'used');
create type public.order_status      as enum ('pending', 'confirmed', 'out_for_delivery', 'delivered', 'cancelled');
create type public.payment_method    as enum ('pay_on_delivery', 'bank_transfer');
create type public.report_status     as enum ('open', 'reviewing', 'resolved', 'dismissed');

-- ---------- profiles (public part of a user) ----------
-- One row per auth user, created automatically by a trigger on sign-up.
-- Everything in this table is visible to everyone (name + avatar only).
create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  full_name   text not null default '' check (char_length(full_name) <= 80),
  avatar_url  text,
  role        public.user_role not null default 'buyer',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- ---------- categories (the sections of the market) ----------
create table public.categories (
  id          uuid primary key default gen_random_uuid(),
  name        text not null unique,
  slug        text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  description text not null default '',
  icon        text not null default '',
  sort_order  integer not null default 0,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now()
);

-- ---------- stores ----------
-- One store per seller (owner_id is unique). The slug is the store's
-- shareable link: yourapp.com/s/<slug>
create table public.stores (
  id           uuid primary key default gen_random_uuid(),
  owner_id     uuid not null unique references public.profiles (id) on delete cascade,
  category_id  uuid not null references public.categories (id) on delete restrict,
  name         text not null check (char_length(name) between 2 and 60),
  slug         text not null unique
               check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) between 3 and 40),
  description  text not null default '' check (char_length(description) <= 1000),
  logo_url     text,
  banner_url   text,
  phone        text,
  whatsapp     text,
  state        text,
  city         text,
  address      text,
  is_verified  boolean not null default false,
  status       public.store_status not null default 'active',
  rating_avg   numeric(3,2) not null default 0,
  rating_count integer not null default 0,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index stores_category_idx on public.stores (category_id);
create index stores_state_idx    on public.stores (state);
create index stores_name_trgm_idx on public.stores using gin (name extensions.gin_trgm_ops);

-- ---------- profile_private (private part of a user) ----------
-- Only the user themself (and admins) can read this.
create table public.profile_private (
  id                   uuid primary key references public.profiles (id) on delete cascade,
  phone                text,
  state                text,
  city                 text,
  address              text,
  -- the store whose link this user signed up through (seller referral credit)
  referred_by_store_id uuid references public.stores (id) on delete set null,
  updated_at           timestamptz not null default now()
);
create index profile_private_referred_idx on public.profile_private (referred_by_store_id);

-- ---------- products ----------
create table public.products (
  id          uuid primary key default gen_random_uuid(),
  store_id    uuid not null references public.stores (id) on delete cascade,
  name        text not null check (char_length(name) between 2 and 120),
  description text not null default '' check (char_length(description) <= 5000),
  price       numeric(12,2) not null check (price >= 0),
  condition   public.product_condition not null default 'new',
  stock       integer not null default 1 check (stock >= 0),
  images      text[] not null default '{}' check (cardinality(images) <= 8),
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  search      tsvector generated always as (
                to_tsvector('english', coalesce(name, '') || ' ' || coalesce(description, ''))
              ) stored
);
create index products_store_idx     on public.products (store_id);
create index products_price_idx     on public.products (price);
create index products_created_idx   on public.products (created_at desc);
create index products_search_idx    on public.products using gin (search);
create index products_name_trgm_idx on public.products using gin (name extensions.gin_trgm_ops);

-- ---------- chat ----------
-- One conversation per (buyer, store). seller_id is copied from the store
-- so access rules stay simple and fast.
create table public.conversations (
  id                   uuid primary key default gen_random_uuid(),
  buyer_id             uuid not null references public.profiles (id) on delete cascade,
  store_id             uuid not null references public.stores (id) on delete cascade,
  seller_id            uuid not null references public.profiles (id) on delete cascade,
  product_id           uuid references public.products (id) on delete set null,
  last_message_at      timestamptz,
  last_message_preview text,
  buyer_unread         integer not null default 0,
  seller_unread        integer not null default 0,
  created_at           timestamptz not null default now(),
  unique (buyer_id, store_id),
  check (buyer_id <> seller_id)
);
create index conversations_buyer_idx  on public.conversations (buyer_id, last_message_at desc);
create index conversations_seller_idx on public.conversations (seller_id, last_message_at desc);

create table public.messages (
  id              uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  sender_id       uuid not null references public.profiles (id) on delete cascade,
  body            text not null default '' check (char_length(body) <= 4000),
  image_path      text,   -- path inside the private "chat-images" bucket
  product_id      uuid references public.products (id) on delete set null, -- product card
  created_at      timestamptz not null default now(),
  check (body <> '' or image_path is not null or product_id is not null)
);
create index messages_conversation_idx on public.messages (conversation_id, created_at);

-- ---------- orders ----------
-- Orders are created only through the place_order() function, which
-- reads prices from the database so a buyer can never set their own price.
create table public.orders (
  id               uuid primary key default gen_random_uuid(),
  order_no         bigint generated always as identity (start with 1001) unique,
  buyer_id         uuid not null references public.profiles (id) on delete restrict,
  store_id         uuid not null references public.stores (id) on delete restrict,
  seller_id        uuid not null references public.profiles (id) on delete restrict,
  status           public.order_status not null default 'pending',
  payment_method   public.payment_method not null default 'pay_on_delivery',
  total            numeric(12,2) not null default 0 check (total >= 0),
  delivery_address text not null,
  delivery_state   text not null,
  delivery_city    text not null,
  phone            text not null,
  note             text check (char_length(note) <= 1000),
  cancelled_by     uuid references public.profiles (id) on delete set null,
  confirmed_at     timestamptz,
  delivered_at     timestamptz,
  cancelled_at     timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index orders_buyer_idx  on public.orders (buyer_id, created_at desc);
create index orders_seller_idx on public.orders (seller_id, created_at desc);
create index orders_store_idx  on public.orders (store_id);

create table public.order_items (
  id           uuid primary key default gen_random_uuid(),
  order_id     uuid not null references public.orders (id) on delete cascade,
  product_id   uuid references public.products (id) on delete set null,
  product_name text not null,            -- copied at order time
  unit_price   numeric(12,2) not null,   -- copied at order time
  quantity     integer not null check (quantity > 0)
);
create index order_items_order_idx on public.order_items (order_id);

-- ---------- reviews ----------
-- One review per delivered order.
create table public.reviews (
  id         uuid primary key default gen_random_uuid(),
  order_id   uuid not null unique references public.orders (id) on delete cascade,
  store_id   uuid not null references public.stores (id) on delete cascade,
  buyer_id   uuid not null references public.profiles (id) on delete cascade,
  rating     smallint not null check (rating between 1 and 5),
  comment    text not null default '' check (char_length(comment) <= 1000),
  created_at timestamptz not null default now()
);
create index reviews_store_idx on public.reviews (store_id, created_at desc);

-- ---------- reports ----------
create table public.reports (
  id               uuid primary key default gen_random_uuid(),
  reporter_id      uuid not null references public.profiles (id) on delete cascade,
  store_id         uuid references public.stores (id) on delete cascade,
  product_id       uuid references public.products (id) on delete set null,
  message_id       uuid references public.messages (id) on delete set null,
  -- copy of the reported message, so admins can review it without
  -- having access to anyone's private chats
  message_snapshot text,
  reason           text not null check (char_length(reason) between 3 and 100),
  details          text not null default '' check (char_length(details) <= 2000),
  status           public.report_status not null default 'open',
  admin_note       text,
  resolved_by      uuid references public.profiles (id) on delete set null,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index reports_status_idx on public.reports (status, created_at desc);
