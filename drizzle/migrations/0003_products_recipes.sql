CREATE TABLE public.products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 150),
  category text NOT NULL CHECK (category IN ('bolos','tortas','doces_tradicionais','sobremesas','salgados','outros')),
  yield_quantity numeric NOT NULL CHECK (yield_quantity > 0),
  yield_unit text NOT NULL CHECK (yield_unit IN ('unidade','fatia','cento','kg','porcao')),
  selling_price numeric CHECK (selling_price IS NULL OR selling_price >= 0),
  prep_time_minutes integer CHECK (prep_time_minutes IS NULL OR prep_time_minutes >= 0),
  notes text CHECK (notes IS NULL OR char_length(notes) <= 2000),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX products_name_unique ON public.products (lower(btrim(name)));

CREATE TABLE public.recipe_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
  ingredient_id uuid NOT NULL REFERENCES public.ingredients(id) ON DELETE RESTRICT,
  quantity numeric NOT NULL CHECK (quantity > 0),
  unit text NOT NULL CHECK (unit IN ('g','kg','ml','litro','unidade')),
  notes text CHECK (notes IS NULL OR char_length(notes) <= 500),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT recipe_items_product_ingredient_unique UNIQUE (product_id, ingredient_id)
);
CREATE INDEX recipe_items_ingredient_idx ON public.recipe_items (ingredient_id);

GRANT SELECT, INSERT, UPDATE ON public.products TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.recipe_items TO authenticated;
GRANT ALL ON public.products, public.recipe_items TO service_role;
REVOKE ALL ON public.products, public.recipe_items FROM anon;

ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.recipe_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins select" ON public.products FOR SELECT TO authenticated USING (public.has_role(auth.uid(),'admin'));
CREATE POLICY "Admins insert" ON public.products FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(),'admin'));
CREATE POLICY "Admins update" ON public.products FOR UPDATE TO authenticated USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));
CREATE POLICY "Admins select" ON public.recipe_items FOR SELECT TO authenticated USING (public.has_role(auth.uid(),'admin'));
CREATE POLICY "Admins insert" ON public.recipe_items FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(),'admin'));
CREATE POLICY "Admins update" ON public.recipe_items FOR UPDATE TO authenticated USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));

CREATE TRIGGER products_updated_at BEFORE UPDATE ON public.products FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER recipe_items_updated_at BEFORE UPDATE ON public.recipe_items FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE FUNCTION public.recipe_items_validate()
RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $$
DECLARE v_ing record; f_from record; f_to record;
BEGIN
  SELECT stock_unit, is_active INTO v_ing FROM public.ingredients WHERE id = NEW.ingredient_id;
  IF v_ing.stock_unit IS NULL THEN RAISE EXCEPTION 'Ingrediente não encontrado.' USING ERRCODE = '23503'; END IF;
  IF (TG_OP = 'INSERT' OR NEW.ingredient_id IS DISTINCT FROM OLD.ingredient_id) AND NOT v_ing.is_active THEN
    RAISE EXCEPTION 'Selecione apenas ingredientes ativos.' USING ERRCODE = '23514';
  END IF;
  SELECT * INTO f_from FROM public.unit_factor(NEW.unit);
  SELECT * INTO f_to FROM public.unit_factor(v_ing.stock_unit);
  IF f_from.dimension IS NULL OR f_from.dimension IS DISTINCT FROM f_to.dimension THEN
    RAISE EXCEPTION 'Unidade % incompatível com a unidade de estoque % do ingrediente.', NEW.unit, v_ing.stock_unit USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.recipe_items_validate() FROM PUBLIC, anon;
CREATE TRIGGER recipe_items_validate BEFORE INSERT OR UPDATE ON public.recipe_items FOR EACH ROW EXECUTE FUNCTION public.recipe_items_validate();

CREATE OR REPLACE FUNCTION public.get_ingredient_replacement_cost(_ingredient_id uuid)
RETURNS numeric LANGUAGE sql STABLE SECURITY INVOKER SET search_path TO 'public' AS $$
  SELECT pi.total_price / pi.quantity_in_stock_unit
  FROM public.purchase_items pi JOIN public.purchases p ON p.id = pi.purchase_id
  WHERE pi.ingredient_id = _ingredient_id AND p.purchase_date <= current_date
    AND pi.quantity_in_stock_unit IS NOT NULL AND pi.quantity_in_stock_unit > 0
  ORDER BY p.purchase_date DESC, p.created_at DESC, pi.created_at DESC
  LIMIT 1
$$;
REVOKE EXECUTE ON FUNCTION public.get_ingredient_replacement_cost(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_ingredient_replacement_cost(uuid) TO authenticated;