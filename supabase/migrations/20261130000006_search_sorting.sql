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
