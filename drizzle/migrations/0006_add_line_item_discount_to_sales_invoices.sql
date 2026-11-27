ALTER TABLE public.sale_invoice_lines
  ADD COLUMN IF NOT EXISTS discount_percent numeric(5,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS discount_amount numeric(12,2) NOT NULL DEFAULT 0;

CREATE OR REPLACE FUNCTION public.create_sale_invoice(
  p_customer_name text,
  p_customer_phone text,
  p_vat_percent numeric,
  p_discount_percent numeric,
  p_note text,
  p_lines jsonb
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_inv_id uuid;
  v_number integer;
  v_line jsonb;
  v_part_id uuid;
  v_name text; v_pn text; v_unit text;
  v_qty numeric(12,2); v_price numeric(12,2);
  v_line_disc_pct numeric(5,2); v_line_gross numeric(12,2); v_line_disc numeric(12,2); v_total numeric(12,2);
  v_vat_pct numeric(5,2) := round(coalesce(p_vat_percent, 14), 2);
  v_disc_pct numeric(5,2) := round(coalesce(p_discount_percent, 0), 2);
  v_subtotal numeric(12,2) := 0;
  v_discount numeric(12,2); v_taxable numeric(12,2); v_vat numeric(12,2); v_grand numeric(12,2);
  v_customer text := nullif(trim(coalesce(p_customer_name, '')), '');
BEGIN
  IF NOT can_manage_stock(auth.uid()) THEN
    RAISE EXCEPTION 'ليس لديك صلاحية إنشاء فاتورة';
  END IF;
  IF p_lines IS NULL OR jsonb_array_length(p_lines) = 0 THEN
    RAISE EXCEPTION 'الفاتورة فاضية';
  END IF;
  IF v_vat_pct < 0 OR v_vat_pct > 100 THEN
    RAISE EXCEPTION 'نسبة الضريبة لازم تكون بين 0 و 100';
  END IF;
  IF v_disc_pct < 0 OR v_disc_pct > 100 THEN
    RAISE EXCEPTION 'نسبة الخصم لازم تكون بين 0 و 100';
  END IF;

  INSERT INTO public.sales_invoices (customer_name, customer_phone, vat_percent, discount_percent, note, created_by)
  VALUES (v_customer, nullif(trim(coalesce(p_customer_phone, '')), ''), v_vat_pct, v_disc_pct, nullif(trim(coalesce(p_note, '')), ''), auth.uid())
  RETURNING id, invoice_number INTO v_inv_id, v_number;

  FOR v_line IN SELECT * FROM jsonb_array_elements(p_lines) LOOP
    v_part_id := (v_line->>'part_id')::uuid;
    v_qty := round((v_line->>'quantity')::numeric, 2);
    v_price := round(coalesce((v_line->>'unit_price')::numeric, 0), 2);
    v_line_disc_pct := round(coalesce((v_line->>'discount_percent')::numeric, 0), 2);
    IF v_qty IS NULL OR v_qty <= 0 THEN RAISE EXCEPTION 'لازم كمية أكبر من صفر'; END IF;
    IF v_price < 0 THEN RAISE EXCEPTION 'سعر الوحدة لا يمكن أن يكون سالباً'; END IF;
    IF v_line_disc_pct < 0 OR v_line_disc_pct > 100 THEN RAISE EXCEPTION 'نسبة خصم الصنف لازم تكون بين 0 و 100'; END IF;

    SELECT name, part_number, unit INTO v_name, v_pn, v_unit FROM public.parts WHERE id = v_part_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'قطعة الغيار غير موجودة'; END IF;

    v_line_gross := round(v_qty * v_price, 2);
    v_line_disc := round(v_line_gross * v_line_disc_pct / 100, 2);
    v_total := round(v_line_gross - v_line_disc, 2);
    v_subtotal := v_subtotal + v_total;

    INSERT INTO public.sale_invoice_lines (invoice_id, part_id, part_name, part_number, unit, quantity, unit_price, discount_percent, discount_amount, line_total)
    VALUES (v_inv_id, v_part_id, v_name, v_pn, v_unit, v_qty, v_price, v_line_disc_pct, v_line_disc, v_total);

    INSERT INTO public.stock_movements (part_id, movement_type, entered_quantity, movement_date, reference, note)
    VALUES (v_part_id, 'issue', v_qty, current_date, 'فاتورة بيع #' || v_number, v_customer);
  END LOOP;

  v_discount := round(v_subtotal * v_disc_pct / 100, 2);
  v_taxable := v_subtotal - v_discount;
  v_vat := round(v_taxable * v_vat_pct / 100, 2);
  v_grand := v_taxable + v_vat;

  UPDATE public.sales_invoices
  SET subtotal = v_subtotal, discount_amount = v_discount, vat_amount = v_vat, total = v_grand
  WHERE id = v_inv_id;

  RETURN jsonb_build_object('id', v_inv_id, 'invoice_number', v_number, 'total', v_grand);
END;
$$;