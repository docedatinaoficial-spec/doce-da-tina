ALTER TABLE public.recipe_items ADD COLUMN is_active boolean NOT NULL DEFAULT true;
COMMENT ON COLUMN public.recipe_items.is_active IS 'Removed recipe links are preserved as inactive and excluded from current recipe costs.';
CREATE OR REPLACE FUNCTION public.recipe_items_validate()
RETURNS trigger LANGUAGE plpgsql SET search_path TO public AS $$
DECLARE v_ing record; f_from record; f_to record;
BEGIN
 SELECT stock_unit, is_active INTO v_ing FROM public.ingredients WHERE id = NEW.ingredient_id;
 IF v_ing.stock_unit IS NULL THEN RAISE EXCEPTION 'Ingrediente não encontrado.' USING ERRCODE = '23503'; END IF;
 IF NOT v_ing.is_active AND (TG_OP = 'INSERT' OR NEW.ingredient_id IS DISTINCT FROM OLD.ingredient_id OR (NEW.is_active AND NOT OLD.is_active)) THEN
 RAISE EXCEPTION 'Selecione apenas ingredientes ativos.' USING ERRCODE = '23514'; END IF;
 SELECT * INTO f_from FROM public.unit_factor(NEW.unit);
 SELECT * INTO f_to FROM public.unit_factor(v_ing.stock_unit);
 IF f_from.dimension IS NULL OR f_from.dimension IS DISTINCT FROM f_to.dimension THEN
 RAISE EXCEPTION 'Unidade % incompatível com a unidade de estoque % do ingrediente.', NEW.unit, v_ing.stock_unit USING ERRCODE = '23514'; END IF;
 RETURN NEW;
END $$;