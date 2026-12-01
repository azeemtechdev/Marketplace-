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
