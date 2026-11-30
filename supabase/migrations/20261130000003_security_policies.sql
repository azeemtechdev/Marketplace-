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
