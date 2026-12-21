-- Seed current customer-facing and seller-facing marketplace subcategories.
-- Existing category rows and product category_id assignments are preserved.
-- The root "home-essentials" separates kitchen and household items from furnishings.

INSERT INTO public.categories
  (slug, name, name_ar, parent_id, depth, sort_order, is_active, deleted_at)
VALUES
  ('home-essentials', 'الأدوات المنزلية', 'الأدوات المنزلية', NULL, 0, 0, TRUE, NULL)
ON CONFLICT (slug) DO UPDATE
SET name = EXCLUDED.name,
    name_ar = EXCLUDED.name_ar,
    parent_id = NULL,
    sort_order = EXCLUDED.sort_order,
    is_active = TRUE,
    deleted_at = NULL;

WITH parents AS (
  SELECT
    (SELECT id FROM public.categories WHERE slug = 'home') AS furnishings_id,
    (SELECT id FROM public.categories WHERE slug = 'home-essentials') AS home_essentials_id,
    (SELECT id FROM public.categories WHERE slug = 'bags') AS bags_id,
    (SELECT id FROM public.categories WHERE slug = 'accessories') AS accessories_id
),
desired(slug, name_ar, parent_key, sort_order) AS (
  VALUES
    ('travel-bags', 'حقائب سفر', 'bags', 7),
    ('home-furnishings', 'مفروشات منزلية', 'furnishings', 1),
    ('bedding', 'أطقم مفارش وأسرّة', 'furnishings', 2),
    ('curtains', 'ستائر', 'furnishings', 3),
    ('rugs-carpets', 'سجاد وموكيت', 'furnishings', 4),
    ('furniture', 'أثاث منزلي', 'furnishings', 5),
    ('sofas', 'كنب ومجالس', 'furnishings', 6),
    ('mattresses', 'مراتب ومخدات', 'furnishings', 7),
    ('home-kitchen', 'أدوات ومستلزمات المطبخ', 'home_essentials', 1),
    ('kitchen-tools', 'أدوات الطبخ والتحضير', 'home_essentials', 2),
    ('kitchenware', 'أواني وأدوات مطبخ', 'home_essentials', 3),
    ('tableware', 'أدوات تقديم وسفرة', 'home_essentials', 4),
    ('home-decor', 'ديكورات منزلية', 'home_essentials', 5),
    ('household', 'مستلزمات منزلية عامة', 'home_essentials', 6),
    ('cleaning-supplies', 'أدوات تنظيف', 'home_essentials', 7),
    ('storage-organization', 'تخزين وتنظيم المنزل', 'home_essentials', 8),
    ('jewelry', 'مجوهرات وحلي', 'accessories', 2)
),
resolved AS (
  SELECT d.*,
    CASE d.parent_key
      WHEN 'furnishings' THEN p.furnishings_id
      WHEN 'home_essentials' THEN p.home_essentials_id
      WHEN 'bags' THEN p.bags_id
      WHEN 'accessories' THEN p.accessories_id
    END AS parent_id
  FROM desired d
  CROSS JOIN parents p
)
INSERT INTO public.categories
  (slug, name, name_ar, parent_id, depth, sort_order, is_active, deleted_at)
SELECT slug, name_ar, name_ar, parent_id, 1, sort_order, TRUE, NULL
FROM resolved
WHERE parent_id IS NOT NULL
ON CONFLICT (slug) DO UPDATE
SET name = EXCLUDED.name,
    name_ar = EXCLUDED.name_ar,
    parent_id = EXCLUDED.parent_id,
    sort_order = EXCLUDED.sort_order,
    is_active = TRUE,
    deleted_at = NULL;
