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
