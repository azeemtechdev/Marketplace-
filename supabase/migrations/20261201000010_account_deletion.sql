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
