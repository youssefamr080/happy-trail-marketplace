-- 1. Team membership helper for RLS (admin, storekeeper, viewer)
CREATE OR REPLACE FUNCTION public.is_team_member(_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles
    WHERE user_id = _user_id
      AND role IN ('admin', 'storekeeper', 'viewer')
  )
$$;

GRANT EXECUTE ON FUNCTION public.is_team_member(uuid) TO authenticated;

-- 2. Replace permissive USING (true) SELECT policies with explicit role/ownership checks
DROP POLICY IF EXISTS "Signed-in users can view profiles" ON public.profiles;
CREATE POLICY "Users view own profile or admins view all"
  ON public.profiles FOR SELECT TO authenticated
  USING (auth.uid() = id OR public.has_role(auth.uid(), 'admin'::public.app_role));

DROP POLICY IF EXISTS "Signed-in users view settings" ON public.app_settings;
CREATE POLICY "Admins view settings"
  ON public.app_settings FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::public.app_role));

DROP POLICY IF EXISTS "Signed-in users view parts" ON public.parts;
CREATE POLICY "Team members view parts"
  ON public.parts FOR SELECT TO authenticated
  USING (public.is_team_member(auth.uid()));

DROP POLICY IF EXISTS "Signed-in users view movements" ON public.stock_movements;
CREATE POLICY "Team members view movements"
  ON public.stock_movements FOR SELECT TO authenticated
  USING (public.is_team_member(auth.uid()));

DROP POLICY IF EXISTS "Signed-in users view purchase orders" ON public.purchase_orders;
CREATE POLICY "Team members view purchase orders"
  ON public.purchase_orders FOR SELECT TO authenticated
  USING (public.is_team_member(auth.uid()));

DROP POLICY IF EXISTS "Signed-in users view invoices" ON public.sales_invoices;
CREATE POLICY "Team members view invoices"
  ON public.sales_invoices FOR SELECT TO authenticated
  USING (public.is_team_member(auth.uid()));

DROP POLICY IF EXISTS "Signed-in users view invoice lines" ON public.sale_invoice_lines;
CREATE POLICY "Team members view invoice lines"
  ON public.sale_invoice_lines FOR SELECT TO authenticated
  USING (public.is_team_member(auth.uid()));

DROP POLICY IF EXISTS "Signed-in users view employees" ON public.employees;
CREATE POLICY "Team members view employees"
  ON public.employees FOR SELECT TO authenticated
  USING (public.is_team_member(auth.uid()));

DROP POLICY IF EXISTS "Signed-in users view certificates" ON public.certificates;
CREATE POLICY "Team members view certificates"
  ON public.certificates FOR SELECT TO authenticated
  USING (public.is_team_member(auth.uid()));

DROP POLICY IF EXISTS "Signed-in users view certificate types" ON public.certificate_types;
CREATE POLICY "Team members view certificate types"
  ON public.certificate_types FOR SELECT TO authenticated
  USING (public.is_team_member(auth.uid()));

-- 3. Bind storage attachment reads to owner or team role
DROP POLICY IF EXISTS "Signed-in users read attachments" ON storage.objects;
CREATE POLICY "Team members or owner read attachments"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'attachments'
    AND (
      owner_id = (SELECT auth.uid()::text)
      OR public.is_team_member(auth.uid())
    )
  );

-- 4. Atomic part creation with optional opening balance movement
CREATE OR REPLACE FUNCTION public.create_part_with_opening_balance(
  p_part_number text,
  p_name text,
  p_barcode text DEFAULT NULL,
  p_description text DEFAULT NULL,
  p_category text DEFAULT NULL,
  p_unit text DEFAULT 'قطعة',
  p_reorder_level numeric DEFAULT 1,
  p_warehouse text DEFAULT NULL,
  p_shelf text DEFAULT NULL,
  p_source_type text DEFAULT 'local',
  p_supplier_name text DEFAULT NULL,
  p_supplier_phone text DEFAULT NULL,
  p_origin_country text DEFAULT NULL,
  p_lead_time_days integer DEFAULT NULL,
  p_foreign_price numeric DEFAULT NULL,
  p_currency text DEFAULT NULL,
  p_expected_monthly_consumption numeric DEFAULT 0,
  p_auto_reorder boolean DEFAULT true,
  p_image_path text DEFAULT NULL,
  p_opening_quantity numeric DEFAULT 0
) RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_part_id uuid;
  v_opening numeric := COALESCE(p_opening_quantity, 0);
BEGIN
  IF NOT public.can_manage_stock(auth.uid()) THEN
    RAISE EXCEPTION 'ليس لديك صلاحية إضافة قطع غيار';
  END IF;
  IF v_opening < 0 THEN
    RAISE EXCEPTION 'الكمية الافتتاحية لا يمكن أن تكون سالبة';
  END IF;

  INSERT INTO public.parts (
    part_number,
    barcode,
    name,
    description,
    category,
    unit,
    quantity,
    reorder_level,
    warehouse,
    shelf,
    source_type,
    supplier_name,
    supplier_phone,
    origin_country,
    lead_time_days,
    foreign_price,
    currency,
    expected_monthly_consumption,
    auto_reorder,
    image_path
  ) VALUES (
    trim(p_part_number),
    nullif(trim(coalesce(p_barcode, '')), ''),
    trim(p_name),
    nullif(p_description, ''),
    nullif(p_category, ''),
    coalesce(nullif(p_unit, ''), 'قطعة'),
    0,
    coalesce(p_reorder_level, 1),
    nullif(p_warehouse, ''),
    nullif(p_shelf, ''),
    coalesce(nullif(p_source_type, ''), 'local'),
    nullif(p_supplier_name, ''),
    nullif(p_supplier_phone, ''),
    nullif(p_origin_country, ''),
    p_lead_time_days,
    p_foreign_price,
    nullif(p_currency, ''),
    coalesce(p_expected_monthly_consumption, 0),
    coalesce(p_auto_reorder, true),
    nullif(p_image_path, '')
  )
  RETURNING id INTO v_part_id;

  IF v_opening > 0 THEN
    INSERT INTO public.stock_movements (part_id, movement_type, entered_quantity, reference)
    VALUES (v_part_id, 'receive', v_opening, 'رصيد افتتاحي');
  END IF;

  RETURN v_part_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.create_part_with_opening_balance(
  text, text, text, text, text, text, numeric, text, text, text, text, text, text, integer, numeric, text, numeric, boolean, text, numeric
) TO authenticated;

-- 5. Align sales invoice precision (2 decimals) and range validation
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
  v_qty numeric(12,2); v_price numeric(12,2); v_total numeric(12,2);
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
    IF v_qty IS NULL OR v_qty <= 0 THEN RAISE EXCEPTION 'لازم كمية أكبر من صفر'; END IF;
    IF v_price < 0 THEN RAISE EXCEPTION 'سعر الوحدة لا يمكن أن يكون سالباً'; END IF;

    SELECT name, part_number, unit INTO v_name, v_pn, v_unit FROM public.parts WHERE id = v_part_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'قطعة الغيار غير موجودة'; END IF;

    v_total := round(v_qty * v_price, 2);
    v_subtotal := v_subtotal + v_total;

    INSERT INTO public.sale_invoice_lines (invoice_id, part_id, part_name, part_number, unit, quantity, unit_price, line_total)
    VALUES (v_inv_id, v_part_id, v_name, v_pn, v_unit, v_qty, v_price, v_total);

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

-- 6. Add missing foreign-key indexes
CREATE INDEX IF NOT EXISTS idx_certificates_employee_id ON public.certificates (employee_id);
CREATE INDEX IF NOT EXISTS idx_certificates_certificate_type_id ON public.certificates (certificate_type_id);
CREATE INDEX IF NOT EXISTS idx_purchase_orders_part_id ON public.purchase_orders (part_id);
CREATE INDEX IF NOT EXISTS idx_sale_invoice_lines_invoice_id ON public.sale_invoice_lines (invoice_id);
CREATE INDEX IF NOT EXISTS idx_sale_invoice_lines_part_id ON public.sale_invoice_lines (part_id);