DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.categories WHERE slug='clothes' AND parent_id IS NULL AND NOT is_deleted) THEN
    INSERT INTO public.categories(name,slug,icon,sort_order,is_active,is_deleted,description_ar,description_en)
    VALUES('ملابس وأزياء','clothes','shirt',1,true,false,'الملابس والأزياء لجميع الفئات','Clothing and fashion for all audiences');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.categories WHERE slug='furnishings' AND parent_id IS NULL AND NOT is_deleted) THEN
    INSERT INTO public.categories(name,slug,icon,sort_order,is_active,is_deleted,description_ar,description_en)
    VALUES('مفروشات وأثاث','furnishings','sofa',12,true,false,'مفروشات المنازل والأثاث والمنسوجات المنزلية','Home furnishings, furniture and textiles');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.categories WHERE slug='home' AND parent_id IS NULL AND NOT is_deleted) THEN
    INSERT INTO public.categories(name,slug,icon,sort_order,is_active,is_deleted,description_ar,description_en)
    VALUES('أدوات ومستلزمات منزلية','home','house',13,true,false,'أدوات المطبخ والتنظيم والتنظيف ومستلزمات المنزل','Household, kitchen, organization and cleaning supplies');
  END IF;
END $$;
