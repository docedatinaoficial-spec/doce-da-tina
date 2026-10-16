REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.purchases FROM authenticated, anon;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.purchase_items FROM authenticated, anon;

ALTER TABLE public.purchase_items ADD CONSTRAINT purchase_items_unique_lot UNIQUE NULLS NOT DISTINCT (purchase_id, ingredient_id, lot_code);

CREATE OR REPLACE FUNCTION public.register_purchase(
  _supplier_id uuid, _purchase_date date, _invoice_reference text, _notes text, _items jsonb)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE v_id uuid; it jsonb; v_ing record; v_qty numeric; v_price numeric; v_unit text; v_exp date; v_lot text;
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Sua conta não tem permissão para registrar compras.' USING ERRCODE = '42501';
  END IF;
  IF _purchase_date IS NULL THEN RAISE EXCEPTION 'Informe a data da compra.' USING ERRCODE = '23514'; END IF;
  IF _purchase_date > current_date THEN RAISE EXCEPTION 'A data da compra não pode ser no futuro.' USING ERRCODE = '23514'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.suppliers WHERE id = _supplier_id AND is_active) THEN
    RAISE EXCEPTION 'Selecione um fornecedor ativo.' USING ERRCODE = '23514';
  END IF;
  IF _items IS NULL OR jsonb_typeof(_items) <> 'array' OR jsonb_array_length(_items) = 0 THEN
    RAISE EXCEPTION 'Adicione pelo menos um ingrediente à compra.' USING ERRCODE = '23514';
  END IF;
  IF jsonb_array_length(_items) > 200 THEN RAISE EXCEPTION 'Compra com itens demais.' USING ERRCODE = '23514'; END IF;

  INSERT INTO public.purchases (supplier_id, purchase_date, invoice_reference, notes)
  VALUES (_supplier_id, _purchase_date, NULLIF(btrim(_invoice_reference), ''), NULLIF(btrim(_notes), ''))
  RETURNING id INTO v_id;

  FOR it IN SELECT * FROM jsonb_array_elements(_items) LOOP
    SELECT id, name, is_active INTO v_ing FROM public.ingredients WHERE id = (it->>'ingredient_id')::uuid;
    IF v_ing.id IS NULL OR NOT v_ing.is_active THEN
      RAISE EXCEPTION 'Selecione apenas ingredientes ativos.' USING ERRCODE = '23514';
    END IF;
    v_qty := (it->>'quantity')::numeric; v_price := (it->>'total_price')::numeric; v_unit := it->>'unit';
    v_lot := NULLIF(btrim(it->>'lot_code'), ''); v_exp := NULLIF(it->>'expiry_date', '')::date;
    IF v_qty IS NULL OR v_qty <= 0 THEN RAISE EXCEPTION 'Quantidade de % deve ser maior que zero.', v_ing.name USING ERRCODE = '23514'; END IF;
    IF v_price IS NULL OR v_price < 0 THEN RAISE EXCEPTION 'Valor de % não pode ser negativo.', v_ing.name USING ERRCODE = '23514'; END IF;
    BEGIN
      INSERT INTO public.purchase_items (purchase_id, ingredient_id, quantity, unit, total_price, lot_code, expiry_date)
      VALUES (v_id, v_ing.id, v_qty, v_unit, round(v_price, 2), v_lot, v_exp);
    EXCEPTION WHEN unique_violation THEN
      RAISE EXCEPTION 'O ingrediente % aparece mais de uma vez com o mesmo lote.', v_ing.name USING ERRCODE = '23505';
    END;
  END LOOP;
  RETURN v_id;
END $$;

REVOKE ALL ON FUNCTION public.register_purchase(uuid, date, text, text, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.register_purchase(uuid, date, text, text, jsonb) TO authenticated;