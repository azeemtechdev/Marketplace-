-- GENERATED FILE: all files in supabase/migrations joined in order.
-- Paste the whole file into the Supabase SQL Editor and click Run (once).
-- Do not edit here; edit or add files in supabase/migrations instead.

-- >>>>> migrations/20261130000001_tables.sql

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

-- >>>>> migrations/20261130000002_functions_and_triggers.sql

-- =====================================================================
-- 02. FUNCTIONS AND TRIGGERS
-- Business rules that must be enforced by the database, not the app.
-- =====================================================================

-- ---------- helpers ----------
create function public.is_admin()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and role = 'admin'
  );
$$;

create function public.set_updated_at()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger profiles_updated_at        before update on public.profiles        for each row execute function public.set_updated_at();
create trigger profile_private_updated_at before update on public.profile_private for each row execute function public.set_updated_at();
create trigger stores_updated_at          before update on public.stores          for each row execute function public.set_updated_at();
create trigger products_updated_at        before update on public.products        for each row execute function public.set_updated_at();
create trigger orders_updated_at          before update on public.orders          for each row execute function public.set_updated_at();
create trigger reports_updated_at         before update on public.reports         for each row execute function public.set_updated_at();

-- ---------- sign-up: create the profile automatically ----------
-- The app passes full_name, phone and (optionally) ref = the slug of the
-- store whose link the person came through, as sign-up metadata.
create function public.handle_new_user()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_ref uuid;
begin
  insert into public.profiles (id, full_name)
  values (new.id, left(coalesce(new.raw_user_meta_data ->> 'full_name', ''), 80));

  select s.id into v_ref
  from public.stores s
  where s.slug = lower(new.raw_user_meta_data ->> 'ref');

  insert into public.profile_private (id, phone, referred_by_store_id)
  values (
    new.id,
    nullif(left(coalesce(new.raw_user_meta_data ->> 'phone', new.phone, ''), 20), ''),
    v_ref
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- protected columns ----------
-- Requests coming from the app run as the "authenticated"/"anon" database
-- roles. For those requests, these triggers silently keep protected
-- columns unchanged unless the user is an admin. Database functions in
-- this file, the SQL editor and the service role are not restricted.

create function public.protect_profile_columns()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if current_user in ('authenticated', 'anon') and not public.is_admin() then
    new.role := old.role;
  end if;
  new.id := old.id;
  new.created_at := old.created_at;
  return new;
end;
$$;
create trigger profiles_protect before update on public.profiles
  for each row execute function public.protect_profile_columns();

create function public.protect_profile_private_columns()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if current_user in ('authenticated', 'anon') then
    new.referred_by_store_id := old.referred_by_store_id;
  end if;
  new.id := old.id;
  return new;
end;
$$;
create trigger profile_private_protect before update on public.profile_private
  for each row execute function public.protect_profile_private_columns();

create function public.protect_store_columns()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if current_user in ('authenticated', 'anon') and not public.is_admin() then
    if tg_op = 'INSERT' then
      new.is_verified  := false;
      new.status       := 'active';
      new.rating_avg   := 0;
      new.rating_count := 0;
    else
      new.is_verified  := old.is_verified;
      new.status       := old.status;
      new.rating_avg   := old.rating_avg;
      new.rating_count := old.rating_count;
      new.slug         := old.slug;      -- the shared link must stay stable
    end if;
  end if;
  if tg_op = 'UPDATE' then
    new.id := old.id;
    new.owner_id := old.owner_id;
    new.created_at := old.created_at;
  end if;
  return new;
end;
$$;
create trigger stores_protect before insert or update on public.stores
  for each row execute function public.protect_store_columns();

-- Opening a store turns a buyer into a seller.
create function public.handle_new_store()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  update public.profiles set role = 'seller'
  where id = new.owner_id and role = 'buyer';
  return new;
end;
$$;
create trigger stores_after_insert after insert on public.stores
  for each row execute function public.handle_new_store();

-- ---------- search ----------
-- Called from the app as: supabase.rpc('search_products', { p_query: 'iphone', ... })
create function public.search_products(
  p_query     text default null,
  p_category  text default null,   -- category slug
  p_min_price numeric default null,
  p_max_price numeric default null,
  p_state     text default null,
  p_condition public.product_condition default null,
  p_limit     integer default 24,
  p_offset    integer default 0
)
returns table (
  id uuid, name text, price numeric, condition public.product_condition,
  stock integer, images text[], created_at timestamptz,
  store_id uuid, store_name text, store_slug text, store_verified boolean,
  store_state text, store_city text, store_rating numeric, category_slug text
)
language sql stable set search_path = ''
as $$
  select p.id, p.name, p.price, p.condition, p.stock, p.images, p.created_at,
         s.id, s.name, s.slug, s.is_verified, s.state, s.city, s.rating_avg, c.slug
  from public.products p
  join public.stores s     on s.id = p.store_id
  join public.categories c on c.id = s.category_id
  where p.is_active
    and s.status = 'active'
    and (p_category  is null or c.slug = p_category)
    and (p_min_price is null or p.price >= p_min_price)
    and (p_max_price is null or p.price <= p_max_price)
    and (p_state     is null or s.state = p_state)
    and (p_condition is null or p.condition = p_condition)
    and (
      coalesce(trim(p_query), '') = ''
      or p.search @@ websearch_to_tsquery('english', p_query)
      or p.name ilike '%' || trim(p_query) || '%'
      or s.name ilike '%' || trim(p_query) || '%'
    )
  order by
    case when coalesce(trim(p_query), '') = '' then 0
         else ts_rank(p.search, websearch_to_tsquery('english', p_query)) end desc,
    p.created_at desc
  limit least(greatest(coalesce(p_limit, 24), 1), 100)
  offset greatest(coalesce(p_offset, 0), 0);
$$;

-- ---------- chat ----------
-- Opens (or returns the existing) conversation between the signed-in
-- buyer and a store. Returns the conversation id.
create function public.start_conversation(p_store_id uuid, p_product_id uuid default null)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid    uuid := auth.uid();
  v_seller uuid;
  v_id     uuid;
begin
  if v_uid is null then
    raise exception 'You must be signed in to chat';
  end if;

  select owner_id into v_seller
  from public.stores where id = p_store_id and status = 'active';
  if not found then
    raise exception 'Store not found';
  end if;
  if v_seller = v_uid then
    raise exception 'You cannot chat with your own store';
  end if;

  if p_product_id is not null and not exists (
    select 1 from public.products where id = p_product_id and store_id = p_store_id
  ) then
    p_product_id := null;
  end if;

  insert into public.conversations (buyer_id, store_id, seller_id, product_id)
  values (v_uid, p_store_id, v_seller, p_product_id)
  on conflict (buyer_id, store_id) do update
    set product_id = coalesce(excluded.product_id, public.conversations.product_id)
  returning id into v_id;

  return v_id;
end;
$$;

create function public.mark_conversation_read(p_conversation_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  update public.conversations
  set buyer_unread  = case when buyer_id  = v_uid then 0 else buyer_unread  end,
      seller_unread = case when seller_id = v_uid then 0 else seller_unread end
  where id = p_conversation_id and v_uid in (buyer_id, seller_id);
end;
$$;

-- Keep the conversation list (preview, time, unread badges) up to date.
create function public.handle_new_message()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  update public.conversations
  set last_message_at      = new.created_at,
      last_message_preview = left(
        case when new.body <> '' then new.body
             when new.image_path is not null then 'Photo'
             else 'Product' end, 120),
      buyer_unread  = case when new.sender_id = seller_id then buyer_unread + 1  else buyer_unread  end,
      seller_unread = case when new.sender_id = buyer_id  then seller_unread + 1 else seller_unread end
  where id = new.conversation_id;
  return new;
end;
$$;
create trigger messages_after_insert after insert on public.messages
  for each row execute function public.handle_new_message();

-- ---------- orders ----------
-- p_items is a JSON array: [{"product_id": "<uuid>", "quantity": 2}, ...]
-- All items must belong to the one store. Returns the new order id.
create function public.place_order(
  p_store_id         uuid,
  p_items            jsonb,
  p_delivery_address text,
  p_delivery_state   text,
  p_delivery_city    text,
  p_phone            text,
  p_payment_method   public.payment_method default 'pay_on_delivery',
  p_note             text default null
)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid     uuid := auth.uid();
  v_seller  uuid;
  v_order   uuid;
  v_total   numeric(12,2) := 0;
  v_item    record;
  v_product record;
begin
  if v_uid is null then
    raise exception 'You must be signed in to place an order';
  end if;

  select owner_id into v_seller
  from public.stores where id = p_store_id and status = 'active';
  if not found then
    raise exception 'Store not found';
  end if;
  if v_seller = v_uid then
    raise exception 'You cannot order from your own store';
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Your order is empty';
  end if;
  if coalesce(trim(p_delivery_address), '') = '' or coalesce(trim(p_delivery_state), '') = ''
     or coalesce(trim(p_delivery_city), '') = '' or coalesce(trim(p_phone), '') = '' then
    raise exception 'Delivery address, state, city and phone are required';
  end if;

  insert into public.orders (buyer_id, store_id, seller_id, payment_method,
                             delivery_address, delivery_state, delivery_city, phone, note)
  values (v_uid, p_store_id, v_seller, coalesce(p_payment_method, 'pay_on_delivery'),
          trim(p_delivery_address), trim(p_delivery_state), trim(p_delivery_city),
          trim(p_phone), nullif(trim(p_note), ''))
  returning id into v_order;

  for v_item in
    select (e ->> 'product_id')::uuid as product_id,
           sum((e ->> 'quantity')::integer) as quantity
    from jsonb_array_elements(p_items) e
    group by 1
    order by 1          -- fixed lock order avoids deadlocks
  loop
    if v_item.quantity is null or v_item.quantity < 1 then
      raise exception 'Quantity must be at least 1';
    end if;

    select id, name, price, stock into v_product
    from public.products
    where id = v_item.product_id and store_id = p_store_id and is_active
    for update;
    if not found then
      raise exception 'A product in your order is no longer available';
    end if;
    if v_product.stock < v_item.quantity then
      raise exception 'Only % left of "%"', v_product.stock, v_product.name;
    end if;

    update public.products set stock = stock - v_item.quantity where id = v_product.id;

    insert into public.order_items (order_id, product_id, product_name, unit_price, quantity)
    values (v_order, v_product.id, v_product.name, v_product.price, v_item.quantity);

    v_total := v_total + v_product.price * v_item.quantity;
  end loop;

  update public.orders set total = v_total where id = v_order;
  return v_order;
end;
$$;

-- Allowed moves:
--   seller: pending -> confirmed -> out_for_delivery -> delivered
--           pending/confirmed -> cancelled
--   buyer:  pending -> cancelled, out_for_delivery -> delivered (confirm receipt)
--   admin:  any order that is not finished -> cancelled
-- Cancelling puts the stock back.
create function public.update_order_status(p_order_id uuid, p_status public.order_status)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid   uuid := auth.uid();
  v_order public.orders%rowtype;
  v_ok    boolean := false;
begin
  if v_uid is null then
    raise exception 'You must be signed in';
  end if;

  select * into v_order from public.orders where id = p_order_id for update;
  if not found or not (v_uid in (v_order.buyer_id, v_order.seller_id) or public.is_admin()) then
    raise exception 'Order not found';
  end if;

  if v_uid = v_order.seller_id then
    v_ok := (v_order.status = 'pending'          and p_status in ('confirmed', 'cancelled'))
         or (v_order.status = 'confirmed'        and p_status in ('out_for_delivery', 'cancelled'))
         or (v_order.status = 'out_for_delivery' and p_status = 'delivered');
  elsif v_uid = v_order.buyer_id then
    v_ok := (v_order.status = 'pending'          and p_status = 'cancelled')
         or (v_order.status = 'out_for_delivery' and p_status = 'delivered');
  else -- admin
    v_ok := v_order.status not in ('delivered', 'cancelled') and p_status = 'cancelled';
  end if;

  if not v_ok then
    raise exception 'This order cannot be changed from % to %', v_order.status, p_status;
  end if;

  update public.orders
  set status       = p_status,
      confirmed_at = case when p_status = 'confirmed' then now() else confirmed_at end,
      delivered_at = case when p_status = 'delivered' then now() else delivered_at end,
      cancelled_at = case when p_status = 'cancelled' then now() else cancelled_at end,
      cancelled_by = case when p_status = 'cancelled' then v_uid  else cancelled_by end
  where id = p_order_id;

  if p_status = 'cancelled' then
    update public.products p
    set stock = p.stock + i.quantity
    from public.order_items i
    where i.order_id = p_order_id and i.product_id = p.id;
  end if;
end;
$$;

-- ---------- reviews: keep the store rating up to date ----------
create function public.refresh_store_rating()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_store uuid := coalesce(new.store_id, old.store_id);
begin
  update public.stores s
  set rating_avg   = coalesce((select round(avg(r.rating), 2) from public.reviews r where r.store_id = v_store), 0),
      rating_count = (select count(*) from public.reviews r where r.store_id = v_store)
  where s.id = v_store;
  return null;
end;
$$;
create trigger reviews_refresh_rating after insert or update or delete on public.reviews
  for each row execute function public.refresh_store_rating();

-- ---------- reports ----------
-- When a chat message is reported, check the reporter is part of that
-- chat and save a copy of the message for the admin.
create function public.handle_new_report()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_msg  public.messages%rowtype;
  v_conv public.conversations%rowtype;
begin
  new.status := 'open';
  new.admin_note := null;
  new.resolved_by := null;
  new.message_snapshot := null;

  if new.message_id is not null then
    select * into v_msg from public.messages where id = new.message_id;
    if found then
      select * into v_conv from public.conversations where id = v_msg.conversation_id;
    end if;
    if not found or new.reporter_id not in (v_conv.buyer_id, v_conv.seller_id) then
      raise exception 'Message not found';
    end if;
    new.message_snapshot := coalesce(nullif(v_msg.body, ''), '[photo or product card]');
    new.store_id := coalesce(new.store_id, v_conv.store_id);
  end if;

  if num_nonnulls(new.store_id, new.product_id, new.message_id) = 0 then
    raise exception 'A report must be about a store, a product or a message';
  end if;
  return new;
end;
$$;
create trigger reports_before_insert before insert on public.reports
  for each row execute function public.handle_new_report();

-- ---------- seller referral count ----------
-- How many people registered through the signed-in seller's store link.
create function public.my_referral_count()
returns integer
language sql stable security definer set search_path = ''
as $$
  select count(*)::integer
  from public.profile_private pp
  join public.stores s on s.id = pp.referred_by_store_id
  where s.owner_id = (select auth.uid());
$$;

-- ---------- who may call what ----------
revoke execute on all functions in schema public from public, anon;
grant execute on function public.is_admin()                                   to anon, authenticated;
grant execute on function public.search_products(text, text, numeric, numeric, text, public.product_condition, integer, integer) to anon, authenticated;
grant execute on function public.start_conversation(uuid, uuid)               to authenticated;
grant execute on function public.mark_conversation_read(uuid)                 to authenticated;
grant execute on function public.place_order(uuid, jsonb, text, text, text, text, public.payment_method, text) to authenticated;
grant execute on function public.update_order_status(uuid, public.order_status) to authenticated;
grant execute on function public.my_referral_count()                          to authenticated;

-- >>>>> migrations/20261130000003_security_policies.sql

-- =====================================================================
-- 03. SECURITY (Row Level Security)
-- Who can read and change which rows. "anon" = visitor not signed in,
-- "authenticated" = signed-in user. Anything not allowed here is denied.
-- =====================================================================

alter table public.profiles        enable row level security;
alter table public.profile_private enable row level security;
alter table public.categories      enable row level security;
alter table public.stores          enable row level security;
alter table public.products        enable row level security;
alter table public.conversations   enable row level security;
alter table public.messages        enable row level security;
alter table public.orders          enable row level security;
alter table public.order_items     enable row level security;
alter table public.reviews         enable row level security;
alter table public.reports         enable row level security;

-- ---------- table privileges ----------
grant usage on schema public to anon, authenticated;

grant select on public.profiles, public.categories, public.stores,
                public.products, public.reviews to anon;

grant select, update                 on public.profiles        to authenticated;
grant select, update                 on public.profile_private to authenticated;
grant select, insert, update, delete on public.categories      to authenticated;
grant select, insert, update, delete on public.stores          to authenticated;
grant select, insert, update, delete on public.products        to authenticated;
grant select                         on public.conversations   to authenticated;
grant select, insert                 on public.messages        to authenticated;
grant select                         on public.orders          to authenticated;
grant select                         on public.order_items     to authenticated;
grant select, insert, update, delete on public.reviews         to authenticated;
grant select, insert, update         on public.reports         to authenticated;

-- ---------- profiles ----------
create policy "Profiles are visible to everyone"
  on public.profiles for select to anon, authenticated
  using (true);

create policy "Users update their own profile, admins any"
  on public.profiles for update to authenticated
  using      (id = (select auth.uid()) or public.is_admin())
  with check (id = (select auth.uid()) or public.is_admin());

-- ---------- profile_private ----------
create policy "Users read their own private details, admins any"
  on public.profile_private for select to authenticated
  using (id = (select auth.uid()) or public.is_admin());

create policy "Users update their own private details"
  on public.profile_private for update to authenticated
  using      (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- ---------- categories ----------
create policy "Active categories are visible to everyone"
  on public.categories for select to anon, authenticated
  using (is_active or public.is_admin());

create policy "Admins add categories"
  on public.categories for insert to authenticated
  with check (public.is_admin());

create policy "Admins edit categories"
  on public.categories for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy "Admins delete categories"
  on public.categories for delete to authenticated
  using (public.is_admin());

-- ---------- stores ----------
create policy "Active stores are visible to everyone"
  on public.stores for select to anon, authenticated
  using (status = 'active' or owner_id = (select auth.uid()) or public.is_admin());

create policy "A user opens their own store"
  on public.stores for insert to authenticated
  with check (owner_id = (select auth.uid()));

create policy "Owners edit their store, admins any"
  on public.stores for update to authenticated
  using      (owner_id = (select auth.uid()) or public.is_admin())
  with check (owner_id = (select auth.uid()) or public.is_admin());

create policy "Admins delete stores"
  on public.stores for delete to authenticated
  using (public.is_admin());

-- ---------- products ----------
create policy "Active products of active stores are visible to everyone"
  on public.products for select to anon, authenticated
  using (
    public.is_admin()
    or exists (
      select 1 from public.stores s
      where s.id = store_id
        and (s.owner_id = (select auth.uid()) or (is_active and s.status = 'active'))
    )
  );

create policy "Sellers add products to their own store"
  on public.products for insert to authenticated
  with check (exists (
    select 1 from public.stores s
    where s.id = store_id and s.owner_id = (select auth.uid()) and s.status = 'active'
  ));

create policy "Sellers edit their own products, admins any"
  on public.products for update to authenticated
  using (public.is_admin() or exists (
    select 1 from public.stores s where s.id = store_id and s.owner_id = (select auth.uid())
  ))
  with check (public.is_admin() or exists (
    select 1 from public.stores s where s.id = store_id and s.owner_id = (select auth.uid())
  ));

create policy "Sellers delete their own products, admins any"
  on public.products for delete to authenticated
  using (public.is_admin() or exists (
    select 1 from public.stores s where s.id = store_id and s.owner_id = (select auth.uid())
  ));

-- ---------- chat ----------
-- Conversations are created with start_conversation(); nobody but the
-- two people in a chat can read it (admins included).
create policy "People see their own conversations"
  on public.conversations for select to authenticated
  using ((select auth.uid()) in (buyer_id, seller_id));

create policy "People read messages in their own conversations"
  on public.messages for select to authenticated
  using (exists (
    select 1 from public.conversations c
    where c.id = conversation_id and (select auth.uid()) in (c.buyer_id, c.seller_id)
  ));

create policy "People send messages in their own conversations"
  on public.messages for insert to authenticated
  with check (
    sender_id = (select auth.uid())
    and exists (
      select 1 from public.conversations c
      where c.id = conversation_id and (select auth.uid()) in (c.buyer_id, c.seller_id)
    )
  );

-- ---------- orders ----------
-- Created with place_order(), changed with update_order_status().
create policy "Buyer, seller and admins see an order"
  on public.orders for select to authenticated
  using ((select auth.uid()) in (buyer_id, seller_id) or public.is_admin());

create policy "Order items follow their order"
  on public.order_items for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id));

-- ---------- reviews ----------
create policy "Reviews are visible to everyone"
  on public.reviews for select to anon, authenticated
  using (true);

create policy "Buyers review their own delivered orders"
  on public.reviews for insert to authenticated
  with check (
    buyer_id = (select auth.uid())
    and exists (
      select 1 from public.orders o
      where o.id = order_id
        and o.buyer_id = (select auth.uid())
        and o.store_id = reviews.store_id
        and o.status = 'delivered'
    )
  );

create policy "Buyers edit their own review"
  on public.reviews for update to authenticated
  using (buyer_id = (select auth.uid()))
  with check (
    buyer_id = (select auth.uid())
    and exists (
      select 1 from public.orders o
      where o.id = order_id and o.buyer_id = (select auth.uid()) and o.store_id = reviews.store_id
    )
  );

create policy "Buyers delete their own review, admins any"
  on public.reviews for delete to authenticated
  using (buyer_id = (select auth.uid()) or public.is_admin());

-- ---------- reports ----------
create policy "Reporters see their own reports, admins all"
  on public.reports for select to authenticated
  using (reporter_id = (select auth.uid()) or public.is_admin());

create policy "Signed-in users file reports"
  on public.reports for insert to authenticated
  with check (reporter_id = (select auth.uid()));

create policy "Admins handle reports"
  on public.reports for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- >>>>> migrations/20261130000004_storage_and_realtime.sql

-- =====================================================================
-- 04. FILE STORAGE AND REALTIME
-- =====================================================================

-- ---------- buckets ----------
-- Public buckets: anyone with the file URL can view the image.
-- chat-images is private: only the two people in the chat can view.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('avatars',        'avatars',        true,  2097152, array['image/jpeg', 'image/png', 'image/webp']),
  ('store-assets',   'store-assets',   true,  5242880, array['image/jpeg', 'image/png', 'image/webp']),
  ('product-images', 'product-images', true,  5242880, array['image/jpeg', 'image/png', 'image/webp']),
  ('chat-images',    'chat-images',    false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

-- Public buckets: files live under a folder named after the uploader's
-- user id, e.g.  product-images/<user id>/<file name>.jpg
create policy "Users see their own uploads"
  on storage.objects for select to authenticated
  using (
    bucket_id in ('avatars', 'store-assets', 'product-images')
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "Users upload into their own folder"
  on storage.objects for insert to authenticated
  with check (
    bucket_id in ('avatars', 'store-assets', 'product-images')
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "Users replace their own uploads"
  on storage.objects for update to authenticated
  using (
    bucket_id in ('avatars', 'store-assets', 'product-images')
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id in ('avatars', 'store-assets', 'product-images')
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "Users delete their own uploads"
  on storage.objects for delete to authenticated
  using (
    bucket_id in ('avatars', 'store-assets', 'product-images')
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

-- Chat photos live under a folder named after the conversation id:
--   chat-images/<conversation id>/<file name>.jpg
create policy "Chat members view chat photos"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'chat-images'
    and exists (
      select 1 from public.conversations c
      where c.id::text = (storage.foldername(name))[1]
        and (select auth.uid()) in (c.buyer_id, c.seller_id)
    )
  );

create policy "Chat members send chat photos"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'chat-images'
    and exists (
      select 1 from public.conversations c
      where c.id::text = (storage.foldername(name))[1]
        and (select auth.uid()) in (c.buyer_id, c.seller_id)
    )
  );

-- ---------- realtime ----------
-- Lets the app receive new chat messages, unread badges and order
-- status changes instantly. Row Level Security still applies.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.messages;
    alter publication supabase_realtime add table public.conversations;
    alter publication supabase_realtime add table public.orders;
  end if;
end;
$$;

-- >>>>> migrations/20261130000005_seed_categories.sql

-- =====================================================================
-- 05. STARTING MARKET SECTIONS
-- Safe to run again. Admins can add, rename or hide sections later.
-- =====================================================================
insert into public.categories (name, slug, description, icon, sort_order) values
  ('Gadgets & Phones',          'gadgets',            'Phones, tablets, smart watches and accessories',        '📱', 10),
  ('Electronics',               'electronics',        'TVs, sound systems, generators, inverters',             '📺', 20),
  ('Computers & Accessories',   'computers',          'Laptops, desktops, printers and parts',                 '💻', 30),
  ('Furniture',                 'furniture',          'Chairs, tables, beds, wardrobes, office furniture',     '🪑', 40),
  ('Interior Design & Decor',   'interior-design',    'Curtains, wallpaper, rugs, lighting, wall art',         '🖼️', 50),
  ('Building Materials',        'building-materials', 'Paint, cement, tiles, roofing, plumbing, electricals',  '🧱', 60),
  ('Home & Kitchen Appliances', 'home-appliances',    'Fridges, cookers, washing machines, fans, ACs',         '🍳', 70),
  ('Fashion & Clothing',        'fashion',            'Clothes, native wear, fabrics, tailoring',              '👗', 80),
  ('Shoes, Bags & Jewellery',   'shoes-bags',         'Footwear, bags, watches, jewellery',                    '👜', 90),
  ('Beauty & Personal Care',    'beauty',             'Skincare, hair, makeup, perfumes',                      '💄', 100),
  ('Groceries & Food',          'groceries',          'Foodstuff, drinks, provisions',                         '🛒', 110),
  ('Baby & Kids',               'baby-kids',          'Baby items, toys, children''s wear',                    '🧸', 120),
  ('Vehicles & Auto Parts',     'auto',               'Cars, motorcycles, spare parts, accessories',           '🚗', 130),
  ('Health & Wellness',         'health',             'Supplements, medical supplies, fitness',                '💊', 140),
  ('Books & Stationery',        'books-stationery',   'Books, school and office supplies',                     '📚', 150),
  ('Agriculture',               'agriculture',        'Farm produce, feeds, equipment',                        '🌾', 160)
on conflict (slug) do nothing;

-- >>>>> migrations/20261130000006_search_sorting.sql

-- =====================================================================
-- 06. SEARCH SORTING
-- Replaces search_products() with a version that can also sort:
--   p_sort = 'relevance' (default) | 'newest' | 'price_asc' | 'price_desc'
-- =====================================================================

drop function if exists public.search_products(text, text, numeric, numeric, text, public.product_condition, integer, integer);

create function public.search_products(
  p_query     text default null,
  p_category  text default null,   -- category slug
  p_min_price numeric default null,
  p_max_price numeric default null,
  p_state     text default null,
  p_condition public.product_condition default null,
  p_sort      text default 'relevance',
  p_limit     integer default 24,
  p_offset    integer default 0
)
returns table (
  id uuid, name text, price numeric, condition public.product_condition,
  stock integer, images text[], created_at timestamptz,
  store_id uuid, store_name text, store_slug text, store_verified boolean,
  store_state text, store_city text, store_rating numeric, category_slug text
)
language sql stable set search_path = ''
as $$
  select p.id, p.name, p.price, p.condition, p.stock, p.images, p.created_at,
         s.id, s.name, s.slug, s.is_verified, s.state, s.city, s.rating_avg, c.slug
  from public.products p
  join public.stores s     on s.id = p.store_id
  join public.categories c on c.id = s.category_id
  where p.is_active
    and s.status = 'active'
    and (p_category  is null or c.slug = p_category)
    and (p_min_price is null or p.price >= p_min_price)
    and (p_max_price is null or p.price <= p_max_price)
    and (p_state     is null or s.state = p_state)
    and (p_condition is null or p.condition = p_condition)
    and (
      coalesce(trim(p_query), '') = ''
      or p.search @@ websearch_to_tsquery('english', p_query)
      or p.name ilike '%' || trim(p_query) || '%'
      or s.name ilike '%' || trim(p_query) || '%'
    )
  order by
    case when p_sort = 'price_asc'  then p.price end asc,
    case when p_sort = 'price_desc' then p.price end desc,
    case when coalesce(p_sort, 'relevance') = 'relevance' and coalesce(trim(p_query), '') <> ''
         then ts_rank(p.search, websearch_to_tsquery('english', p_query)) end desc nulls last,
    p.created_at desc,
    p.id
  limit least(greatest(coalesce(p_limit, 24), 1), 100)
  offset greatest(coalesce(p_offset, 0), 0);
$$;

revoke execute on function public.search_products(text, text, numeric, numeric, text, public.product_condition, text, integer, integer) from public;
grant  execute on function public.search_products(text, text, numeric, numeric, text, public.product_condition, text, integer, integer) to anon, authenticated;

-- >>>>> migrations/20261201000007_hardening_and_speed.sql

-- =====================================================================
-- 07. HARDENING AND SPEED
-- Results of the security and performance review. Nothing here changes
-- what the app looks like; it closes gaps and makes hot queries cheaper.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Faster security rules
-- A bare is_admin() call in a rule runs once for every row checked.
-- Wrapped in (select ...) it runs once per query.
-- ---------------------------------------------------------------------
alter policy "Users update their own profile, admins any" on public.profiles
  using      (id = (select auth.uid()) or (select public.is_admin()))
  with check (id = (select auth.uid()) or (select public.is_admin()));

alter policy "Users read their own private details, admins any" on public.profile_private
  using (id = (select auth.uid()) or (select public.is_admin()));

alter policy "Active categories are visible to everyone" on public.categories
  using (is_active or (select public.is_admin()));
alter policy "Admins add categories" on public.categories
  with check ((select public.is_admin()));
alter policy "Admins edit categories" on public.categories
  using ((select public.is_admin())) with check ((select public.is_admin()));
alter policy "Admins delete categories" on public.categories
  using ((select public.is_admin()));

alter policy "Active stores are visible to everyone" on public.stores
  using (status = 'active' or owner_id = (select auth.uid()) or (select public.is_admin()));
alter policy "Owners edit their store, admins any" on public.stores
  using      (owner_id = (select auth.uid()) or (select public.is_admin()))
  with check (owner_id = (select auth.uid()) or (select public.is_admin()));
alter policy "Admins delete stores" on public.stores
  using ((select public.is_admin()));

alter policy "Active products of active stores are visible to everyone" on public.products
  using (
    (select public.is_admin())
    or exists (
      select 1 from public.stores s
      where s.id = store_id
        and (s.owner_id = (select auth.uid()) or (products.is_active and s.status = 'active'))
    )
  );
alter policy "Sellers edit their own products, admins any" on public.products
  using ((select public.is_admin()) or exists (
    select 1 from public.stores s where s.id = store_id and s.owner_id = (select auth.uid())
  ))
  with check ((select public.is_admin()) or exists (
    select 1 from public.stores s where s.id = store_id and s.owner_id = (select auth.uid())
  ));
alter policy "Sellers delete their own products, admins any" on public.products
  using ((select public.is_admin()) or exists (
    select 1 from public.stores s where s.id = store_id and s.owner_id = (select auth.uid())
  ));

alter policy "Buyer, seller and admins see an order" on public.orders
  using ((select auth.uid()) in (buyer_id, seller_id) or (select public.is_admin()));

alter policy "Buyers delete their own review, admins any" on public.reviews
  using (buyer_id = (select auth.uid()) or (select public.is_admin()));

alter policy "Admins handle reports" on public.reports
  using ((select public.is_admin())) with check ((select public.is_admin()));

-- ---------------------------------------------------------------------
-- 2. Close two small information leaks
-- ---------------------------------------------------------------------
-- Reports (including the admin's private note) are for admins only. The
-- person who filed a report does not need to read it back.
alter policy "Reporters see their own reports, admins all" on public.reports
  rename to "Admins see reports";
alter policy "Admins see reports" on public.reports
  using ((select public.is_admin()));

-- Do not let the public list who the admins are. The app asks
-- is_admin() about the signed-in user instead of reading the role.
revoke select on public.profiles from anon, authenticated;
grant select (id, full_name, avatar_url, created_at, updated_at)
  on public.profiles to anon, authenticated;

-- ---------------------------------------------------------------------
-- 3. Size limits the app already applied, now enforced by the database
-- (someone calling the database directly could otherwise store huge text)
-- ---------------------------------------------------------------------
alter table public.profiles
  add constraint profiles_avatar_len check (char_length(avatar_url) <= 500);

alter table public.profile_private
  add constraint profile_private_lengths check (
    char_length(phone) <= 20 and char_length(state) <= 40
    and char_length(city) <= 60 and char_length(address) <= 200
  );

alter table public.stores
  add constraint stores_lengths check (
    char_length(phone) <= 20 and char_length(whatsapp) <= 20 and char_length(state) <= 40
    and char_length(city) <= 60 and char_length(address) <= 200
    and char_length(logo_url) <= 500 and char_length(banner_url) <= 500
  );

alter table public.products
  add constraint products_images_len check (char_length(array_to_string(images, '')) <= 4000);

alter table public.messages
  add constraint messages_image_path_len check (char_length(image_path) <= 200);

alter table public.orders
  add constraint orders_lengths check (
    char_length(delivery_address) <= 200 and char_length(delivery_state) <= 40
    and char_length(delivery_city) <= 60 and char_length(phone) <= 20
  );

alter table public.reports
  add constraint reports_admin_note_len check (char_length(admin_note) <= 2000);

-- ---------------------------------------------------------------------
-- 4. Indexes
-- ---------------------------------------------------------------------
-- seller's "new orders" badge
create index orders_seller_pending_idx on public.orders (seller_id) where status = 'pending';
-- buyer's open orders (order limits below)
create index orders_buyer_pending_idx on public.orders (buyer_id) where status = 'pending';
-- message rate limit, and report rate limit
create index messages_sender_time_idx on public.messages (sender_id, created_at desc);
create index reports_reporter_time_idx on public.reports (reporter_id, created_at desc);
-- deleting a product, store or message must not scan whole tables
create index order_items_product_idx    on public.order_items (product_id);
create index messages_product_idx       on public.messages (product_id) where product_id is not null;
create index conversations_store_idx    on public.conversations (store_id);
create index conversations_product_idx  on public.conversations (product_id) where product_id is not null;
create index reports_store_idx          on public.reports (store_id);
create index reports_product_idx        on public.reports (product_id) where product_id is not null;
create index reports_message_idx        on public.reports (message_id) where message_id is not null;
-- store page: newest products of one store
create index products_store_created_idx on public.products (store_id, created_at desc);

-- ---------------------------------------------------------------------
-- 5. Search: faster, and wildcards typed by a visitor are treated as text
-- Runs with its own rights and applies the public visibility rules itself
-- (active product, active store, visible section), so the per-row
-- security checks are not repeated for every product scanned. Keyword
-- matches come from the search indexes; browsing newest-first or by price
-- reads straight from an index instead of sorting every product.
-- ---------------------------------------------------------------------
create or replace function public.search_products(
  p_query     text default null,
  p_category  text default null,   -- category slug
  p_min_price numeric default null,
  p_max_price numeric default null,
  p_state     text default null,
  p_condition public.product_condition default null,
  p_sort      text default 'relevance',
  p_limit     integer default 24,
  p_offset    integer default 0
)
returns table (
  id uuid, name text, price numeric, condition public.product_condition,
  stock integer, images text[], created_at timestamptz,
  store_id uuid, store_name text, store_slug text, store_verified boolean,
  store_state text, store_city text, store_rating numeric, category_slug text
)
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_query   text := nullif(trim(left(coalesce(p_query, ''), 100)), '');
  v_pattern text;
  v_source  text;
  v_order   text;
begin
  -- Only these fixed pieces of text are ever placed into the query;
  -- everything the visitor typed is passed separately as a value.
  if v_query is null then
    v_source := 'public.products p';
  else
    v_pattern := '%' || replace(replace(replace(v_query, '\', '\\'), '%', '\%'), '_', '\_') || '%';
    v_source := '(
        select x.id, max(x.rank) as rank from (
          select p2.id, ts_rank(p2.search, websearch_to_tsquery(''english'', $1)) as rank
          from public.products p2
          where p2.search @@ websearch_to_tsquery(''english'', $1) or p2.name ilike $2
          union all
          select p3.id, 0::real
          from public.stores s3 join public.products p3 on p3.store_id = s3.id
          where s3.name ilike $2
        ) x group by x.id
      ) m join public.products p on p.id = m.id';
  end if;

  v_order := case
    when p_sort = 'price_asc'  then 'p.price asc, p.created_at desc, p.id'
    when p_sort = 'price_desc' then 'p.price desc, p.created_at desc, p.id'
    when p_sort = 'newest' or v_query is null then 'p.created_at desc, p.id'
    else 'm.rank desc, p.created_at desc, p.id'
  end;

  return query execute
    'select p.id, p.name, p.price, p.condition, p.stock, p.images, p.created_at,
            s.id, s.name, s.slug, s.is_verified, s.state, s.city, s.rating_avg, c.slug
     from ' || v_source || '
     join public.stores s     on s.id = p.store_id
     join public.categories c on c.id = s.category_id
     where p.is_active and s.status = ''active'' and c.is_active
       and ($3::text is null or c.slug = $3)
       and ($4::numeric is null or p.price >= $4)
       and ($5::numeric is null or p.price <= $5)
       and ($6::text is null or s.state = $6)
       and ($7::public.product_condition is null or p.condition = $7)
     order by ' || v_order || '
     limit $8 offset $9'
  using v_query, v_pattern, p_category, p_min_price, p_max_price, p_state, p_condition,
        least(greatest(coalesce(p_limit, 24), 1), 100),
        least(greatest(coalesce(p_offset, 0), 0), 20000);
end;
$$;

-- ---------------------------------------------------------------------
-- 6. One request for both navigation badges
-- ---------------------------------------------------------------------
create function public.my_badges()
returns json
language sql stable security definer set search_path = ''
as $$
  select json_build_object(
    'unread_chats', coalesce((
      select sum(case when c.buyer_id = me.id then c.buyer_unread else c.seller_unread end)
      from public.conversations c
      where me.id in (c.buyer_id, c.seller_id)
    ), 0),
    'pending_orders', (
      select count(*) from public.orders o
      where o.seller_id = me.id and o.status = 'pending'
    )
  )
  from (select auth.uid() as id) me;
$$;

-- ---------------------------------------------------------------------
-- 7. Limits against spam and abuse by ordinary accounts
-- ---------------------------------------------------------------------
-- 7a. Chat: at most 30 messages a minute per person, and none from a
-- suspended store. The count is checked once per request, after the rows
-- are in, so sending many rows in one request cannot get around it.
create function public.block_suspended_seller_message()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if exists (
    select 1 from public.conversations c join public.stores s on s.id = c.store_id
    where c.id = new.conversation_id and c.seller_id = new.sender_id and s.status = 'suspended'
  ) then
    raise exception 'Your store is suspended, so you cannot send messages.';
  end if;
  return new;
end;
$$;
create trigger messages_suspended_seller before insert on public.messages
  for each row execute function public.block_suspended_seller_message();

create function public.limit_message_rate()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if exists (
    select 1 from (select distinct sender_id from new_rows) n
    where (select count(*) from public.messages m
           where m.sender_id = n.sender_id and m.created_at > now() - interval '1 minute') > 30
  ) then
    raise exception 'You are sending messages too fast. Please wait a moment.';
  end if;
  return null;
end;
$$;
create trigger messages_rate_limit after insert on public.messages
  referencing new table as new_rows
  for each statement execute function public.limit_message_rate();

-- 7b. Chat: a buyer can start at most 40 new conversations a day.
create or replace function public.start_conversation(p_store_id uuid, p_product_id uuid default null)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid    uuid := auth.uid();
  v_seller uuid;
  v_id     uuid;
begin
  if v_uid is null then
    raise exception 'You must be signed in to chat';
  end if;

  select owner_id into v_seller
  from public.stores where id = p_store_id and status = 'active';
  if not found then
    raise exception 'Store not found';
  end if;
  if v_seller = v_uid then
    raise exception 'You cannot chat with your own store';
  end if;

  if p_product_id is not null and not exists (
    select 1 from public.products where id = p_product_id and store_id = p_store_id
  ) then
    p_product_id := null;
  end if;

  if not exists (
    select 1 from public.conversations where buyer_id = v_uid and store_id = p_store_id
  ) and (
    select count(*) from public.conversations
    where buyer_id = v_uid and created_at > now() - interval '1 day'
  ) >= 40 then
    raise exception 'You have started a lot of chats today. Please try again tomorrow.';
  end if;

  insert into public.conversations (buyer_id, store_id, seller_id, product_id)
  values (v_uid, p_store_id, v_seller, p_product_id)
  on conflict (buyer_id, store_id) do update
    set product_id = coalesce(excluded.product_id, public.conversations.product_id)
  returning id into v_id;

  return v_id;
end;
$$;

-- 7c. A store can list up to 500 products.
create function public.limit_store_products()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if exists (
    select 1 from (select distinct store_id from new_rows) n
    where (select count(*) from public.products p where p.store_id = n.store_id) > 500
  ) then
    raise exception 'A store can list up to 500 products. Delete one you no longer sell first.';
  end if;
  return null;
end;
$$;
create trigger products_limit after insert on public.products
  referencing new table as new_rows
  for each statement execute function public.limit_store_products();

-- 7d. Reports: at most 10 a day per person.
create or replace function public.handle_new_report()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_msg  public.messages%rowtype;
  v_conv public.conversations%rowtype;
begin
  new.status := 'open';
  new.admin_note := null;
  new.resolved_by := null;
  new.message_snapshot := null;

  if new.message_id is not null then
    select * into v_msg from public.messages where id = new.message_id;
    if found then
      select * into v_conv from public.conversations where id = v_msg.conversation_id;
    end if;
    if not found or new.reporter_id not in (v_conv.buyer_id, v_conv.seller_id) then
      raise exception 'Message not found';
    end if;
    -- otherwise someone could write a bad message themselves and blame the store
    if v_msg.sender_id = new.reporter_id then
      raise exception 'You cannot report your own message';
    end if;
    new.message_snapshot := coalesce(nullif(v_msg.body, ''), '[photo or product card]');
    new.store_id := coalesce(new.store_id, v_conv.store_id);
  end if;

  if num_nonnulls(new.store_id, new.product_id, new.message_id) = 0 then
    raise exception 'A report must be about a store, a product or a message';
  end if;
  return new;
end;
$$;

create function public.limit_report_rate()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if exists (
    select 1 from (select distinct reporter_id from new_rows) n
    where (select count(*) from public.reports r
           where r.reporter_id = n.reporter_id and r.created_at > now() - interval '1 day') > 10
  ) then
    raise exception 'You have sent a lot of reports today. Please try again tomorrow.';
  end if;
  return null;
end;
$$;
create trigger reports_rate_limit after insert on public.reports
  referencing new table as new_rows
  for each statement execute function public.limit_report_rate();

-- 7e. Orders.
-- Before: placing an order took the items out of stock straight away, so
-- one fake order could make a competitor's product show "Sold out".
-- Now: an order only reserves stock when the SELLER confirms it. A buyer
-- can have at most 3 unconfirmed orders with one store and 10 in total.
create or replace function public.place_order(
  p_store_id         uuid,
  p_items            jsonb,
  p_delivery_address text,
  p_delivery_state   text,
  p_delivery_city    text,
  p_phone            text,
  p_payment_method   public.payment_method default 'pay_on_delivery',
  p_note             text default null
)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid        uuid := auth.uid();
  v_seller     uuid;
  v_order      uuid;
  v_total      numeric(12,2) := 0;
  v_item       record;
  v_product    record;
  v_with_store integer;
  v_open       integer;
begin
  if v_uid is null then
    raise exception 'You must be signed in to place an order';
  end if;

  select owner_id into v_seller
  from public.stores where id = p_store_id and status = 'active';
  if not found then
    raise exception 'Store not found';
  end if;
  if v_seller = v_uid then
    raise exception 'You cannot order from your own store';
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Your order is empty';
  end if;
  if jsonb_array_length(p_items) > 20 then
    raise exception 'An order can hold up to 20 different products';
  end if;
  if coalesce(trim(p_delivery_address), '') = '' or coalesce(trim(p_delivery_state), '') = ''
     or coalesce(trim(p_delivery_city), '') = '' or coalesce(trim(p_phone), '') = '' then
    raise exception 'Delivery address, state, city and phone are required';
  end if;
  if char_length(p_delivery_address) > 200 or char_length(p_delivery_state) > 40
     or char_length(p_delivery_city) > 60 or char_length(p_phone) > 20
     or char_length(coalesce(p_note, '')) > 1000 then
    raise exception 'Some of your delivery details are too long';
  end if;

  select count(*) filter (where store_id = p_store_id), count(*)
  into v_with_store, v_open
  from public.orders where buyer_id = v_uid and status = 'pending';
  if v_with_store >= 3 then
    raise exception 'You already have 3 orders waiting for this seller to confirm. Wait for a reply or cancel one first.';
  end if;
  if v_open >= 10 then
    raise exception 'You have 10 orders waiting for sellers to confirm. Wait for a reply or cancel one first.';
  end if;

  insert into public.orders (buyer_id, store_id, seller_id, payment_method,
                             delivery_address, delivery_state, delivery_city, phone, note)
  values (v_uid, p_store_id, v_seller, coalesce(p_payment_method, 'pay_on_delivery'),
          trim(p_delivery_address), trim(p_delivery_state), trim(p_delivery_city),
          trim(p_phone), nullif(trim(p_note), ''))
  returning id into v_order;

  for v_item in
    select (e ->> 'product_id')::uuid as product_id,
           sum((e ->> 'quantity')::integer) as quantity
    from jsonb_array_elements(p_items) e
    group by 1
    order by 1
  loop
    if v_item.quantity is null or v_item.quantity < 1 or v_item.quantity > 10000 then
      raise exception 'Quantity must be between 1 and 10,000';
    end if;

    select id, name, price, stock into v_product
    from public.products
    where id = v_item.product_id and store_id = p_store_id and is_active;
    if not found then
      raise exception 'A product in your order is no longer available';
    end if;
    if v_product.stock < v_item.quantity then
      raise exception 'Only % left of "%"', v_product.stock, v_product.name;
    end if;

    insert into public.order_items (order_id, product_id, product_name, unit_price, quantity)
    values (v_order, v_product.id, v_product.name, v_product.price, v_item.quantity);

    v_total := v_total + v_product.price * v_item.quantity;
  end loop;

  update public.orders set total = v_total where id = v_order;
  return v_order;
end;
$$;

-- Confirming an order takes the items out of stock (and fails with a clear
-- message if there is no longer enough). Cancelling a confirmed order puts
-- them back.
create or replace function public.update_order_status(p_order_id uuid, p_status public.order_status)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid   uuid := auth.uid();
  v_order public.orders%rowtype;
  v_ok    boolean := false;
  v_item  record;
  v_stock integer;
begin
  if v_uid is null then
    raise exception 'You must be signed in';
  end if;

  select * into v_order from public.orders where id = p_order_id for update;
  if not found or not (v_uid in (v_order.buyer_id, v_order.seller_id) or public.is_admin()) then
    raise exception 'Order not found';
  end if;

  if v_uid = v_order.seller_id then
    v_ok := (v_order.status = 'pending'          and p_status in ('confirmed', 'cancelled'))
         or (v_order.status = 'confirmed'        and p_status in ('out_for_delivery', 'cancelled'))
         or (v_order.status = 'out_for_delivery' and p_status = 'delivered');
  elsif v_uid = v_order.buyer_id then
    v_ok := (v_order.status = 'pending'          and p_status = 'cancelled')
         or (v_order.status = 'out_for_delivery' and p_status = 'delivered');
  else -- admin
    v_ok := v_order.status not in ('delivered', 'cancelled') and p_status = 'cancelled';
  end if;

  if not v_ok then
    raise exception 'This order cannot be changed from % to %', v_order.status, p_status;
  end if;

  if p_status = 'confirmed' then
    for v_item in
      select i.product_id, i.product_name, i.quantity
      from public.order_items i
      where i.order_id = p_order_id and i.product_id is not null
      order by i.product_id          -- fixed lock order avoids deadlocks
    loop
      select stock into v_stock from public.products where id = v_item.product_id for update;
      if found then
        if v_stock < v_item.quantity then
          raise exception 'You only have % left of "%". Update your stock or cancel this order.',
            v_stock, v_item.product_name;
        end if;
        update public.products set stock = stock - v_item.quantity where id = v_item.product_id;
      end if;
    end loop;
  end if;

  -- Stock was only taken if the order had been confirmed.
  if p_status = 'cancelled' and v_order.status in ('confirmed', 'out_for_delivery') then
    for v_item in
      select i.product_id, i.quantity from public.order_items i
      where i.order_id = p_order_id and i.product_id is not null
      order by i.product_id
    loop
      update public.products set stock = stock + v_item.quantity where id = v_item.product_id;
    end loop;
  end if;

  update public.orders
  set status       = p_status,
      confirmed_at = case when p_status = 'confirmed' then now() else confirmed_at end,
      delivered_at = case when p_status = 'delivered' then now() else delivered_at end,
      cancelled_at = case when p_status = 'cancelled' then now() else cancelled_at end,
      cancelled_by = case when p_status = 'cancelled' then v_uid  else cancelled_by end
  where id = p_order_id;
end;
$$;

-- 7f. File storage: smaller files, and a cap on how many one account can
-- upload, so nobody can fill the storage.
update storage.buckets set file_size_limit = 2097152
where id in ('product-images', 'chat-images');

create function public.my_upload_count(p_bucket text)
returns bigint
language sql stable security definer set search_path = ''
as $$
  select count(*) from storage.objects o
  where o.bucket_id = p_bucket and o.name like (select auth.uid())::text || '/%';
$$;

create function public.chat_upload_count(p_conversation text)
returns bigint
language sql stable security definer set search_path = ''
as $$
  select count(*) from storage.objects o
  where o.bucket_id = 'chat-images' and o.name like p_conversation || '/%'
    and exists (
      select 1 from public.conversations c
      where c.id::text = p_conversation and (select auth.uid()) in (c.buyer_id, c.seller_id)
    );
$$;

alter policy "Users upload into their own folder" on storage.objects
  with check (
    bucket_id in ('avatars', 'store-assets', 'product-images')
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and public.my_upload_count(bucket_id) <
        case bucket_id when 'avatars' then 20 when 'store-assets' then 50 else 3000 end
  );

alter policy "Chat members send chat photos" on storage.objects
  with check (
    bucket_id = 'chat-images'
    and exists (
      select 1 from public.conversations c
      where c.id::text = (storage.foldername(name))[1]
        and (select auth.uid()) in (c.buyer_id, c.seller_id)
    )
    and public.chat_upload_count((storage.foldername(name))[1]) < 500
  );

-- ---------------------------------------------------------------------
-- 8. Who may call the new functions
-- ---------------------------------------------------------------------
revoke execute on function public.my_badges()                  from public, anon;
revoke execute on function public.my_upload_count(text)        from public, anon;
revoke execute on function public.chat_upload_count(text)      from public, anon;
revoke execute on function public.limit_message_rate()         from public, anon, authenticated;
revoke execute on function public.block_suspended_seller_message() from public, anon, authenticated;
revoke execute on function public.limit_store_products()       from public, anon, authenticated;
revoke execute on function public.limit_report_rate()          from public, anon, authenticated;
grant  execute on function public.my_badges()                  to authenticated;
grant  execute on function public.my_upload_count(text)        to authenticated;
grant  execute on function public.chat_upload_count(text)      to authenticated;

-- ---------------------------------------------------------------------
-- 9. Reviews cannot be moved or stacked
-- Before: editing a review could change which order and store it belonged
-- to, so one real purchase could be turned into many reviews on any store.
-- Now only the rating and the comment can be edited, and a buyer can have
-- one review per store.
-- ---------------------------------------------------------------------
revoke update on public.reviews from anon, authenticated;
grant update (rating, comment) on public.reviews to authenticated;

create unique index reviews_one_per_buyer_per_store on public.reviews (store_id, buyer_id);

create or replace function public.refresh_store_rating()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  update public.stores s
  set rating_avg   = coalesce((select round(avg(r.rating), 2) from public.reviews r where r.store_id = s.id), 0),
      rating_count = (select count(*) from public.reviews r where r.store_id = s.id)
  where s.id in (
    case when tg_op <> 'DELETE' then new.store_id end,
    case when tg_op <> 'INSERT' then old.store_id end
  );
  return null;
end;
$$;

-- ---------------------------------------------------------------------
-- 10. Dates cannot be faked
-- Before: a seller could set a product's "created" date in the future to
-- stay at the top of "newest", and a chat message could be backdated.
-- Now the database sets the date itself for anything coming from the app.
-- ---------------------------------------------------------------------
create function public.protect_created_at()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if current_user in ('authenticated', 'anon') then
      new.created_at := now();
    end if;
  else
    new.created_at := old.created_at;
  end if;
  return new;
end;
$$;
create trigger products_created_at before insert or update on public.products
  for each row execute function public.protect_created_at();
create trigger messages_created_at before insert or update on public.messages
  for each row execute function public.protect_created_at();
create trigger reviews_created_at before insert or update on public.reviews
  for each row execute function public.protect_created_at();
create trigger reports_created_at before insert or update on public.reports
  for each row execute function public.protect_created_at();
create trigger stores_created_at before insert on public.stores
  for each row execute function public.protect_created_at();
revoke execute on function public.protect_created_at() from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 11. Sellers' phone numbers and addresses are not public
-- The app never shows them to buyers (buyers chat in the app), but anyone
-- could download them all from the database. Now only the store's owner
-- and admins can read them, through store_contacts().
-- ---------------------------------------------------------------------
revoke select on public.stores from anon, authenticated;
grant select (id, owner_id, category_id, name, slug, description, logo_url, banner_url,
              state, city, is_verified, status, rating_avg, rating_count, created_at, updated_at)
  on public.stores to anon, authenticated;

create function public.store_contacts(p_store_ids uuid[])
returns table (store_id uuid, phone text, whatsapp text, address text)
language sql stable security definer set search_path = ''
as $$
  select s.id, s.phone, s.whatsapp, s.address
  from public.stores s
  where s.id = any(p_store_ids)
    and (s.owner_id = (select auth.uid()) or (select public.is_admin()));
$$;
revoke execute on function public.store_contacts(uuid[]) from public, anon;
grant  execute on function public.store_contacts(uuid[]) to authenticated;

-- ---------------------------------------------------------------------
-- 12. "Joined by your link" only counts people who confirmed their email
-- (so the number cannot be pumped up with throwaway sign-ups)
-- ---------------------------------------------------------------------
create or replace function public.my_referral_count()
returns integer
language sql stable security definer set search_path = ''
as $$
  select count(*)::integer
  from public.profile_private pp
  join public.stores s on s.id = pp.referred_by_store_id
  join auth.users u on u.id = pp.id
  where s.owner_id = (select auth.uid())
    and u.email_confirmed_at is not null;
$$;

-- >>>>> migrations/20261201000008_smaller_photo_limit.sql

-- =====================================================================
-- 08. SMALLER PHOTO LIMIT
-- The app now compresses every photo to WebP before uploading: at most
-- about 250 KB for a product photo and 200 KB for a chat photo. The
-- storage limit drops to 1 MB to match, so nobody can bypass the app and
-- fill the storage with large files.
-- =====================================================================
update storage.buckets set file_size_limit = 1048576
where id in ('product-images', 'chat-images');

-- >>>>> migrations/20261201000009_email_notifications.sql

-- =====================================================================
-- 09. EMAIL NOTIFICATIONS
-- Emails a seller about a new order or a new chat message, and a buyer
-- when their order moves. Emails are sent by the database itself through
-- Resend (https://resend.com), so nothing extra has to be deployed.
--
-- Nothing is sent until you finish the set-up in supabase/README.md
-- ("Email notifications"). Until then every notification is simply
-- recorded as "not set up".
--
-- Safety: a problem with email can never stop an order or a message.
-- Every step is wrapped so that a failure is recorded and ignored.
-- =====================================================================

-- pg_net lets the database make web requests. It ships with Supabase.
do $$
begin
  create extension if not exists pg_net;
exception when others then
  raise notice 'pg_net could not be enabled here (%). Enable it under Database > Extensions.', sqlerrm;
end;
$$;

-- Store logos and banners are compressed by the app like product photos.
update storage.buckets set file_size_limit = 1048576 where id = 'store-assets';

-- People can switch the emails off on their Account page.
alter table public.profile_private
  add column email_notifications boolean not null default true;

-- ---------- record of every notification ----------
-- status: sent | not_set_up | off | no_email | limit | error
create table public.notification_log (
  id           bigint generated always as identity primary key,
  recipient_id uuid references public.profiles (id) on delete cascade,
  kind         text not null,
  subject      text not null,
  status       text not null,
  detail       text,
  created_at   timestamptz not null default now()
);
create index notification_log_time_idx      on public.notification_log (created_at desc);
create index notification_log_recipient_idx on public.notification_log (recipient_id, created_at desc);

alter table public.notification_log enable row level security;
grant select on public.notification_log to authenticated;
create policy "Admins see the notification record"
  on public.notification_log for select to authenticated
  using ((select public.is_admin()));

-- ---------- helpers ----------
create function public.html_escape(p_text text)
returns text
language sql immutable set search_path = ''
as $$
  select replace(replace(replace(replace(coalesce(p_text, ''), '&', '&amp;'), '<', '&lt;'), '>', '&gt;'), '"', '&quot;');
$$;

-- Sends one email (or records why it was not sent). Returns the status.
create function public.notify_user(
  p_recipient uuid,
  p_kind      text,   -- order | message | test
  p_subject   text,
  p_message   text,   -- one or two plain sentences
  p_path      text,   -- page to open, e.g. /orders/<id>
  p_button    text    -- text on the button
)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  v_status  text := 'error';
  v_detail  text;
  v_email   text;
  v_wants   boolean;
  v_key     text;
  v_from    text;
  v_site    text;
  v_app     text;
  v_request bigint;
begin
  begin
    select u.email into v_email
    from auth.users u where u.id = p_recipient and u.email_confirmed_at is not null;
    select pp.email_notifications into v_wants
    from public.profile_private pp where pp.id = p_recipient;

    if v_email is null then
      v_status := 'no_email';
    elsif v_wants is false and p_kind <> 'test' then
      v_status := 'off';
    elsif (select count(*) from public.notification_log l
           where l.recipient_id = p_recipient and l.status = 'sent'
             and l.created_at > now() - interval '1 hour') >= 20 then
      v_status := 'limit';   -- at most 20 emails an hour to one person
    elsif to_regclass('vault.decrypted_secrets') is null
       or not exists (select 1 from pg_catalog.pg_proc p
                      join pg_catalog.pg_namespace n on n.oid = p.pronamespace
                      where n.nspname = 'net' and p.proname = 'http_post') then
      v_status := 'not_set_up';
      v_detail := 'pg_net or Vault is not available';
    else
      execute $q$
        select max(decrypted_secret) filter (where name = 'resend_api_key'),
               max(decrypted_secret) filter (where name = 'email_from'),
               max(decrypted_secret) filter (where name = 'site_url'),
               max(decrypted_secret) filter (where name = 'app_name')
        from vault.decrypted_secrets
        where name in ('resend_api_key', 'email_from', 'site_url', 'app_name')
      $q$ into v_key, v_from, v_site, v_app;
      v_app  := coalesce(nullif(trim(v_app), ''), 'Marketplace');
      v_site := rtrim(coalesce(v_site, ''), '/');

      if coalesce(v_key, '') = '' or coalesce(v_from, '') = '' or v_site = '' then
        v_status := 'not_set_up';
        v_detail := 'missing: '
          || case when coalesce(v_key, '') = ''  then 'resend_api_key ' else '' end
          || case when coalesce(v_from, '') = '' then 'email_from '     else '' end
          || case when v_site = ''               then 'site_url'        else '' end;
      else
        execute 'select net.http_post(url := $1, headers := $2, body := $3)'
        using
          'https://api.resend.com/emails',
          jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || v_key),
          jsonb_build_object(
            'from', v_from,
            'to', jsonb_build_array(v_email),
            'subject', left(p_subject, 150),
            'text', p_message || E'\n\n' || p_button || ': ' || v_site || p_path
                    || E'\n\nYou can turn these emails off on your Account page.',
            'html',
              '<div style="font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;max-width:480px;margin:0 auto;padding:28px 20px;color:#171715">'
              || '<p style="font-size:18px;font-weight:800;color:#0d3528;margin:0 0 20px">' || public.html_escape(v_app) || '</p>'
              || '<p style="font-size:16px;line-height:1.5;margin:0 0 24px">' || public.html_escape(p_message) || '</p>'
              || '<p style="margin:0 0 28px"><a href="' || public.html_escape(v_site || p_path)
              || '" style="display:inline-block;background:#186e52;color:#ffffff;text-decoration:none;font-weight:600;padding:12px 22px;border-radius:10px">'
              || public.html_escape(p_button) || '</a></p>'
              || '<p style="font-size:12px;line-height:1.5;color:#77756f;margin:0">You are getting this because you have an account on '
              || public.html_escape(v_app) || '. You can turn these emails off on your Account page.</p></div>'
          )
        into v_request;
        v_status := 'sent';
        v_detail := 'request ' || v_request;
      end if;
    end if;
  exception when others then
    v_status := 'error';
    v_detail := left(sqlerrm, 500);
  end;

  begin
    insert into public.notification_log (recipient_id, kind, subject, status, detail)
    values (p_recipient, p_kind, left(p_subject, 150), v_status, v_detail);
  exception when others then
    null;
  end;
  return v_status;
end;
$$;

-- ---------- orders ----------
create function public.notify_order_change()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_no    text := '#' || new.order_no;
  v_path  text := '/orders/' || new.id;
  v_store text;
  v_buyer text;
  v_total numeric;
begin
  begin
    select s.name into v_store from public.stores s where s.id = new.store_id;
    select coalesce(nullif(split_part(trim(p.full_name), ' ', 1), ''), 'A customer') into v_buyer
    from public.profiles p where p.id = new.buyer_id;

    if tg_op = 'INSERT' then
      select o.total into v_total from public.orders o where o.id = new.id;
      perform public.notify_user(new.seller_id, 'order', 'New order ' || v_no,
        v_buyer || ' placed an order worth NGN ' || to_char(coalesce(v_total, 0), 'FM999,999,999,990')
          || ' in your store. Confirm it so they know it is coming.',
        v_path, 'View the order');

    elsif new.status = 'confirmed' then
      perform public.notify_user(new.buyer_id, 'order', 'Order ' || v_no || ' confirmed',
        v_store || ' has confirmed your order and is getting it ready.', v_path, 'View your order');

    elsif new.status = 'out_for_delivery' then
      perform public.notify_user(new.buyer_id, 'order', 'Order ' || v_no || ' is on the way',
        v_store || ' has sent out your order. When it arrives, open the order and tap "I have received it".',
        v_path, 'View your order');

    elsif new.status = 'delivered' then
      if v_actor = new.buyer_id then
        perform public.notify_user(new.seller_id, 'order', 'Order ' || v_no || ' was received',
          v_buyer || ' confirmed that they received their order.', v_path, 'View the order');
      else
        perform public.notify_user(new.buyer_id, 'order', 'Order ' || v_no || ' delivered',
          v_store || ' marked your order as delivered. Tell other buyers how it went.',
          v_path, 'Rate the store');
      end if;

    elsif new.status = 'cancelled' then
      if v_actor is distinct from new.seller_id then
        perform public.notify_user(new.seller_id, 'order', 'Order ' || v_no || ' was cancelled',
          case when v_actor = new.buyer_id then v_buyer || ' cancelled their order.'
               else 'This order was cancelled by the market team.' end,
          v_path, 'View the order');
      end if;
      if v_actor is distinct from new.buyer_id then
        perform public.notify_user(new.buyer_id, 'order', 'Order ' || v_no || ' was cancelled',
          case when v_actor = new.seller_id then v_store || ' cancelled your order.'
               else 'Your order was cancelled by the market team.' end,
          v_path, 'View your order');
      end if;
    end if;
  exception when others then
    null;   -- never block the order
  end;
  return null;
end;
$$;

-- "deferred": runs at the end of the request, when the order total is final.
create constraint trigger orders_notify_new
  after insert on public.orders
  deferrable initially deferred
  for each row execute function public.notify_order_change();

create trigger orders_notify_status
  after update of status on public.orders
  for each row when (old.status is distinct from new.status)
  execute function public.notify_order_change();

-- ---------- chat ----------
-- One email when a conversation goes from "all read" to "one unread", so a
-- burst of messages does not become a burst of emails. The message text is
-- not put in the email.
create or replace function public.handle_new_message()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_conv record;
  v_name text;
begin
  update public.conversations
  set last_message_at      = new.created_at,
      last_message_preview = left(
        case when new.body <> '' then new.body
             when new.image_path is not null then 'Photo'
             else 'Product' end, 120),
      buyer_unread  = case when new.sender_id = seller_id then buyer_unread + 1  else buyer_unread  end,
      seller_unread = case when new.sender_id = buyer_id  then seller_unread + 1 else seller_unread end
  where id = new.conversation_id
  returning buyer_id, seller_id, store_id, buyer_unread, seller_unread into v_conv;

  begin
    if new.sender_id = v_conv.buyer_id and v_conv.seller_unread = 1 then
      select coalesce(nullif(split_part(trim(p.full_name), ' ', 1), ''), 'A customer') into v_name
      from public.profiles p where p.id = v_conv.buyer_id;
      perform public.notify_user(v_conv.seller_id, 'message', 'New message from ' || v_name,
        v_name || ' sent your store a message. Quick replies win more sales.',
        '/messages/' || new.conversation_id, 'Reply now');
    elsif new.sender_id = v_conv.seller_id and v_conv.buyer_unread = 1 then
      select s.name into v_name from public.stores s where s.id = v_conv.store_id;
      perform public.notify_user(v_conv.buyer_id, 'message', 'New message from ' || v_name,
        v_name || ' replied to you.', '/messages/' || new.conversation_id, 'Open the chat');
    end if;
  exception when others then
    null;   -- never block the message
  end;
  return new;
end;
$$;

-- ---------- test button for admins ----------
create function public.send_test_email()
returns text
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Admins only';
  end if;
  return public.notify_user(auth.uid(), 'test', 'Test email',
    'This is a test. If you can read it, email notifications are working.', '/admin/emails', 'Open the admin page');
end;
$$;

-- ---------- who may call what ----------
revoke execute on function public.html_escape(text)                              from public, anon, authenticated;
revoke execute on function public.notify_user(uuid, text, text, text, text, text) from public, anon, authenticated;
revoke execute on function public.notify_order_change()                          from public, anon, authenticated;
revoke execute on function public.send_test_email()                              from public, anon;
grant  execute on function public.send_test_email()                              to authenticated;

-- >>>>> migrations/20261201000010_account_deletion.sql

-- =====================================================================
-- 10. DELETING AN ACCOUNT ON REQUEST
-- People have the right to have their account and personal data deleted
-- (Nigeria Data Protection Act). Before this, deleting a user who had ever
-- bought or sold something was refused by the database.
--
-- Now, deleting the user (Dashboard > Authentication > Users > Delete)
-- removes their profile, store, products, chats and reviews. Orders stay
-- as a record for the other person, but no longer point at the deleted
-- person, and a deleted buyer's address, phone number and note are wiped.
-- See "Deleting an account on request" in supabase/README.md.
-- =====================================================================

alter table public.orders
  alter column buyer_id  drop not null,
  alter column seller_id drop not null,
  alter column store_id  drop not null;

alter table public.orders
  drop constraint orders_buyer_id_fkey,
  drop constraint orders_seller_id_fkey,
  drop constraint orders_store_id_fkey,
  add constraint orders_buyer_id_fkey  foreign key (buyer_id)  references public.profiles (id) on delete set null,
  add constraint orders_seller_id_fkey foreign key (seller_id) references public.profiles (id) on delete set null,
  add constraint orders_store_id_fkey  foreign key (store_id)  references public.stores (id)   on delete set null;

-- Wipe a deleted buyer's delivery details from the orders that remain,
-- and cancel their orders that were still waiting for a seller.
create function public.scrub_deleted_profile()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  -- orders the seller has not confirmed yet are cancelled (no stock is held for them)
  update public.orders
  set status = 'cancelled', cancelled_at = now()
  where buyer_id = old.id and status = 'pending';

  update public.orders
  set delivery_address = '(deleted)',
      delivery_city    = '(deleted)',
      phone            = '(deleted)',
      note             = null
  where buyer_id = old.id;
  return old;
end;
$$;
create trigger profiles_scrub_orders before delete on public.profiles
  for each row execute function public.scrub_deleted_profile();
revoke execute on function public.scrub_deleted_profile() from public, anon, authenticated;
