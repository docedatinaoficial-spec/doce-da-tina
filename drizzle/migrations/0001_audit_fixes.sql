REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.user_roles FROM anon, authenticated;
REVOKE SELECT ON public.user_roles FROM anon;

CREATE OR REPLACE FUNCTION public.purchases_set_created_by()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF auth.uid() IS NOT NULL THEN
      NEW.created_by := auth.uid();
    ELSIF NEW.created_by IS NULL THEN
      RAISE EXCEPTION 'created_by requires an authenticated session';
    END IF;
  ELSE
    NEW.created_by := OLD.created_by;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER purchases_created_by BEFORE INSERT OR UPDATE ON public.purchases
FOR EACH ROW EXECUTE FUNCTION public.purchases_set_created_by();

ALTER TABLE public.purchase_items ADD COLUMN quantity_in_stock_unit numeric(14,3);
COMMENT ON COLUMN public.purchase_items.quantity_in_stock_unit IS 'Quantity converted to the ingredient stock unit; computed by trigger, never sent by the client.';
ALTER TABLE public.purchase_items ADD CONSTRAINT purchase_items_qty_stock_unit_check CHECK (quantity_in_stock_unit IS NOT NULL AND quantity_in_stock_unit > 0);

CREATE OR REPLACE FUNCTION public.unit_factor(_unit text)
RETURNS TABLE(dimension text, factor numeric) LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT v.d, v.f FROM (VALUES ('g','massa',1::numeric),('kg','massa',1000::numeric),('ml','volume',1::numeric),('litro','volume',1000::numeric),('unidade','unidade',1::numeric)) v(u,d,f)
  WHERE v.u = _unit
$$;

CREATE OR REPLACE FUNCTION public.purchase_items_validate()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
DECLARE v_date date; v_stock_unit text; f_from record; f_to record;
BEGIN
  SELECT purchase_date INTO v_date FROM public.purchases WHERE id = NEW.purchase_id;
  IF NEW.expiry_date IS NOT NULL AND v_date IS NOT NULL AND NEW.expiry_date < v_date THEN
    RAISE EXCEPTION 'A validade (%) não pode ser anterior à data da compra (%).', NEW.expiry_date, v_date USING ERRCODE = '23514';
  END IF;
  SELECT stock_unit INTO v_stock_unit FROM public.ingredients WHERE id = NEW.ingredient_id;
  SELECT * INTO f_from FROM public.unit_factor(NEW.unit);
  SELECT * INTO f_to FROM public.unit_factor(v_stock_unit);
  IF f_from.dimension IS NULL OR f_from.dimension IS DISTINCT FROM f_to.dimension THEN
    RAISE EXCEPTION 'Unidade % incompatível com a unidade de estoque % do ingrediente.', NEW.unit, v_stock_unit USING ERRCODE = '23514';
  END IF;
  NEW.quantity_in_stock_unit := round(NEW.quantity * f_from.factor / f_to.factor, 3);
  RETURN NEW;
END $$;
CREATE TRIGGER purchase_items_validate BEFORE INSERT OR UPDATE ON public.purchase_items
FOR EACH ROW EXECUTE FUNCTION public.purchase_items_validate();

CREATE OR REPLACE FUNCTION public.purchases_check_item_expiry()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.purchase_date IS DISTINCT FROM OLD.purchase_date AND EXISTS (
    SELECT 1 FROM public.purchase_items WHERE purchase_id = NEW.id AND expiry_date < NEW.purchase_date) THEN
    RAISE EXCEPTION 'Há itens com validade anterior à nova data da compra.' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER purchases_check_item_expiry BEFORE UPDATE OF purchase_date ON public.purchases
FOR EACH ROW EXECUTE FUNCTION public.purchases_check_item_expiry();

CREATE OR REPLACE FUNCTION public.ingredients_lock_stock_unit()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.stock_unit IS DISTINCT FROM OLD.stock_unit AND EXISTS (SELECT 1 FROM public.purchase_items WHERE ingredient_id = NEW.id) THEN
    RAISE EXCEPTION 'A unidade de estoque não pode mudar depois que o ingrediente tem compras.' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER ingredients_lock_stock_unit BEFORE UPDATE OF stock_unit ON public.ingredients
FOR EACH ROW EXECUTE FUNCTION public.ingredients_lock_stock_unit();

REVOKE EXECUTE ON FUNCTION public.purchases_set_created_by(), public.purchase_items_validate(), public.purchases_check_item_expiry(), public.ingredients_lock_stock_unit(), public.set_updated_at() FROM PUBLIC, anon;