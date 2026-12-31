CREATE OR REPLACE FUNCTION public.adjust_stock(
  p_product uuid,
  p_variant uuid,
  p_delta integer,
  p_type text DEFAULT 'adjustment',
  p_note text DEFAULT NULL
)
RETURNS integer
LANGUAGE sql
SET search_path TO ''
AS $function$
  SELECT private.adjust_stock($1,$2,$3,$4,$5);
$function$;

REVOKE ALL ON FUNCTION public.adjust_stock(uuid,uuid,integer,text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.adjust_stock(uuid,uuid,integer,text,text) TO authenticated;
