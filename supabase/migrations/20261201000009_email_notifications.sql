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
