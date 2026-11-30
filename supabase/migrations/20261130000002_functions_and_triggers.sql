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
