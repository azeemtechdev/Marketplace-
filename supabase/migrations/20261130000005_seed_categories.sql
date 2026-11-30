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
