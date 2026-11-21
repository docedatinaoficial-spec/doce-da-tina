CREATE TABLE public.production_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
  planned_quantity numeric NOT NULL CHECK (planned_quantity > 0),
  produced_quantity numeric CHECK (produced_quantity IS NULL OR produced_quantity > 0),
  status text NOT NULL DEFAULT 'planejada' CHECK (status IN ('planejada','em_preparo','concluida','cancelada')),
  planned_at date NOT NULL,
  started_at timestamptz,
  completed_at timestamptz,
  cancelled_at timestamptz,
  recipe_snapshot jsonb NOT NULL,
  total_cost numeric CHECK (total_cost IS NULL OR total_cost >= 0),
  cost_status text CHECK (cost_status IS NULL OR cost_status IN ('completo','parcial')),
  notes text CHECK (notes IS NULL OR char_length(notes) <= 2000),
  created_by uuid NOT NULL DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (status <> 'concluida' OR (produced_quantity IS NOT NULL AND completed_at IS NOT NULL AND total_cost IS NOT NULL AND cost_status IS NOT NULL))
);
CREATE INDEX production_orders_status_idx ON public.production_orders(status, planned_at);

CREATE TABLE public.production_consumptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  production_order_id uuid NOT NULL REFERENCES public.production_orders(id) ON DELETE RESTRICT,
  ingredient_id uuid NOT NULL REFERENCES public.ingredients(id) ON DELETE RESTRICT,
  purchase_item_id uuid NOT NULL REFERENCES public.purchase_items(id) ON DELETE RESTRICT,
  quantity_consumed numeric NOT NULL CHECK (quantity_consumed > 0),
  unit_cost_snapshot numeric NOT NULL CHECK (unit_cost_snapshot >= 0),
  total_cost_snapshot numeric NOT NULL CHECK (total_cost_snapshot >= 0),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX production_consumptions_lot_idx ON public.production_consumptions(purchase_item_id);
CREATE INDEX production_consumptions_order_idx ON public.production_consumptions(production_order_id);

GRANT SELECT ON public.production_orders TO authenticated;
GRANT SELECT ON public.production_consumptions TO authenticated;
GRANT ALL ON public.production_orders TO service_role;
GRANT ALL ON public.production_consumptions TO service_role;
REVOKE ALL ON public.production_orders FROM anon;
REVOKE ALL ON public.production_consumptions FROM anon;

ALTER TABLE public.production_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.production_consumptions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins select" ON public.production_orders FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins select" ON public.production_consumptions FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));

CREATE TRIGGER production_orders_created_by BEFORE INSERT OR UPDATE ON public.production_orders FOR EACH ROW EXECUTE FUNCTION public.purchases_set_created_by();
CREATE TRIGGER production_orders_updated_at BEFORE UPDATE ON public.production_orders FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Saldo de um lote = quantidade comprada (unidade de estoque) - consumos
CREATE OR REPLACE FUNCTION public.purchase_item_balance(_purchase_item_id uuid)
RETURNS numeric LANGUAGE sql STABLE SET search_path TO 'public' AS $$
  SELECT pi.quantity_in_stock_unit - COALESCE((SELECT sum(c.quantity_consumed) FROM public.production_consumptions c WHERE c.purchase_item_id = pi.id), 0)
  FROM public.purchase_items pi WHERE pi.id = _purchase_item_id
$$;

CREATE OR REPLACE FUNCTION public.create_production_order(_product_id uuid, _planned_quantity numeric, _planned_at date, _notes text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_prod record; v_items jsonb; v_id uuid;
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Sua conta não tem permissão para esta ação.' USING ERRCODE = '42501'; END IF;
  SELECT id, name, yield_quantity, yield_unit, is_active INTO v_prod FROM public.products WHERE id = _product_id;
  IF v_prod.id IS NULL OR NOT v_prod.is_active THEN RAISE EXCEPTION 'Selecione um produto ativo.' USING ERRCODE = '23514'; END IF;
  IF _planned_quantity IS NULL OR _planned_quantity <= 0 THEN RAISE EXCEPTION 'A quantidade planejada deve ser maior que zero.' USING ERRCODE = '23514'; END IF;
  IF _planned_at IS NULL THEN RAISE EXCEPTION 'Informe a data planejada.' USING ERRCODE = '23514'; END IF;
  SELECT jsonb_agg(jsonb_build_object(
      'ingredient_id', i.id, 'ingredient_name', i.name, 'quantity', ri.quantity, 'unit', ri.unit,
      'stock_unit', i.stock_unit, 'quantity_in_stock_unit', round(ri.quantity * ff.factor / ft.factor, 6)) ORDER BY i.name)
    INTO v_items
  FROM public.recipe_items ri JOIN public.ingredients i ON i.id = ri.ingredient_id
  CROSS JOIN LATERAL public.unit_factor(ri.unit) ff CROSS JOIN LATERAL public.unit_factor(i.stock_unit) ft
  WHERE ri.product_id = _product_id AND ri.is_active AND ff.dimension = ft.dimension;
  IF v_items IS NULL THEN RAISE EXCEPTION 'O produto não tem ficha técnica ativa.' USING ERRCODE = '23514'; END IF;
  IF jsonb_array_length(v_items) <> (SELECT count(*) FROM public.recipe_items WHERE product_id = _product_id AND is_active) THEN
    RAISE EXCEPTION 'A ficha técnica tem unidades incompatíveis.' USING ERRCODE = '23514'; END IF;
  INSERT INTO public.production_orders (product_id, planned_quantity, planned_at, notes, recipe_snapshot)
  VALUES (_product_id, _planned_quantity, _planned_at, NULLIF(btrim(_notes), ''),
    jsonb_build_object('product_name', v_prod.name, 'yield_quantity', v_prod.yield_quantity, 'yield_unit', v_prod.yield_unit, 'items', v_items))
  RETURNING id INTO v_id;
  RETURN v_id;
END $$;

CREATE OR REPLACE FUNCTION public.start_production_order(_order_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_status text;
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Sua conta não tem permissão para esta ação.' USING ERRCODE = '42501'; END IF;
  SELECT status INTO v_status FROM public.production_orders WHERE id = _order_id FOR UPDATE;
  IF v_status IS NULL THEN RAISE EXCEPTION 'Ordem de produção não encontrada.' USING ERRCODE = 'P0002'; END IF;
  IF v_status <> 'planejada' THEN RAISE EXCEPTION 'Só é possível iniciar uma ordem planejada.' USING ERRCODE = '23514'; END IF;
  UPDATE public.production_orders SET status = 'em_preparo', started_at = now() WHERE id = _order_id;
END $$;

CREATE OR REPLACE FUNCTION public.cancel_production_order(_order_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_status text;
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Sua conta não tem permissão para esta ação.' USING ERRCODE = '42501'; END IF;
  SELECT status INTO v_status FROM public.production_orders WHERE id = _order_id FOR UPDATE;
  IF v_status IS NULL THEN RAISE EXCEPTION 'Ordem de produção não encontrada.' USING ERRCODE = 'P0002'; END IF;
  IF v_status NOT IN ('planejada','em_preparo') THEN RAISE EXCEPTION 'Esta ordem não pode mais ser cancelada.' USING ERRCODE = '23514'; END IF;
  UPDATE public.production_orders SET status = 'cancelada', cancelled_at = now() WHERE id = _order_id;
END $$;

CREATE OR REPLACE FUNCTION public.complete_production_order(_order_id uuid, _produced_quantity numeric)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_ord record; it jsonb; v_need numeric; v_take numeric; v_bal numeric; v_unit_cost numeric;
  v_total numeric := 0; v_partial boolean := false; lot record; v_ing record;
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Sua conta não tem permissão para esta ação.' USING ERRCODE = '42501'; END IF;
  -- trava da ordem: impede conclusão simultânea ou repetida
  SELECT * INTO v_ord FROM public.production_orders WHERE id = _order_id FOR UPDATE;
  IF v_ord.id IS NULL THEN RAISE EXCEPTION 'Ordem de produção não encontrada.' USING ERRCODE = 'P0002'; END IF;
  IF v_ord.status NOT IN ('planejada','em_preparo') THEN
    RAISE EXCEPTION 'Esta ordem já foi concluída ou cancelada.' USING ERRCODE = '23514'; END IF;
  IF _produced_quantity IS NULL OR _produced_quantity <= 0 THEN
    RAISE EXCEPTION 'A quantidade produzida deve ser maior que zero.' USING ERRCODE = '23514'; END IF;
  IF (v_ord.recipe_snapshot->>'yield_quantity')::numeric IS NULL OR (v_ord.recipe_snapshot->>'yield_quantity')::numeric <= 0 THEN
    RAISE EXCEPTION 'Rendimento inválido na ficha da ordem.' USING ERRCODE = '23514'; END IF;

  FOR it IN SELECT * FROM jsonb_array_elements(v_ord.recipe_snapshot->'items') LOOP
    SELECT id, name, stock_unit INTO v_ing FROM public.ingredients WHERE id = (it->>'ingredient_id')::uuid;
    IF v_ing.id IS NULL OR v_ing.stock_unit IS DISTINCT FROM it->>'stock_unit' THEN
      RAISE EXCEPTION 'A unidade de estoque de % mudou desde a criação da ordem.', COALESCE(v_ing.name, it->>'ingredient_name') USING ERRCODE = '23514'; END IF;
    v_need := round((it->>'quantity_in_stock_unit')::numeric * _produced_quantity / (v_ord.recipe_snapshot->>'yield_quantity')::numeric, 3);
    IF v_need <= 0 THEN CONTINUE; END IF;
    -- trava todos os lotes do ingrediente (ordem fixa por id evita impasse)
    PERFORM 1 FROM public.purchase_items WHERE ingredient_id = v_ing.id ORDER BY id FOR UPDATE;
    FOR lot IN
      SELECT pi.id, pi.total_price, pi.quantity_in_stock_unit
      FROM public.purchase_items pi JOIN public.purchases p ON p.id = pi.purchase_id
      WHERE pi.ingredient_id = v_ing.id AND (pi.expiry_date IS NULL OR pi.expiry_date >= current_date)
      ORDER BY (pi.expiry_date IS NULL), pi.expiry_date, p.purchase_date, pi.id
    LOOP
      EXIT WHEN v_need <= 0;
      v_bal := public.purchase_item_balance(lot.id);
      IF v_bal <= 0 THEN CONTINUE; END IF;
      v_take := LEAST(v_bal, v_need);
      v_unit_cost := lot.total_price / lot.quantity_in_stock_unit;
      IF lot.total_price = 0 THEN v_partial := true; END IF;
      INSERT INTO public.production_consumptions (production_order_id, ingredient_id, purchase_item_id, quantity_consumed, unit_cost_snapshot, total_cost_snapshot)
      VALUES (v_ord.id, v_ing.id, lot.id, v_take, v_unit_cost, round(v_take * v_unit_cost, 4));
      v_total := v_total + v_take * v_unit_cost;
      v_need := v_need - v_take;
    END LOOP;
    IF v_need > 0 THEN
      RAISE EXCEPTION 'Estoque insuficiente de % (faltam % %, desconsiderando lotes vencidos).', v_ing.name, v_need, v_ing.stock_unit USING ERRCODE = '23514'; END IF;
  END LOOP;

  UPDATE public.production_orders SET status = 'concluida', produced_quantity = _produced_quantity,
    started_at = COALESCE(started_at, now()), completed_at = now(), total_cost = round(v_total, 2),
    cost_status = CASE WHEN v_partial THEN 'parcial' ELSE 'completo' END
  WHERE id = v_ord.id;
END $$;

REVOKE ALL ON FUNCTION public.create_production_order(uuid, numeric, date, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.start_production_order(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.cancel_production_order(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.complete_production_order(uuid, numeric) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.purchase_item_balance(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_production_order(uuid, numeric, date, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.start_production_order(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.cancel_production_order(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.complete_production_order(uuid, numeric) TO authenticated;
GRANT EXECUTE ON FUNCTION public.purchase_item_balance(uuid) TO authenticated;