create sequence if not exists public.sales_invoice_number_seq start 1001;

create table public.sales_invoices (
  id uuid primary key default gen_random_uuid(),
  invoice_number integer not null unique default nextval('public.sales_invoice_number_seq'),
  customer_name text,
  customer_phone text,
  sale_date date not null default current_date,
  vat_percent numeric(5,2) not null default 14,
  discount_percent numeric(5,2) not null default 0,
  subtotal numeric(12,2) not null default 0,
  discount_amount numeric(12,2) not null default 0,
  vat_amount numeric(12,2) not null default 0,
  total numeric(12,2) not null default 0,
  currency text not null default 'EGP',
  note text,
  created_by uuid,
  created_at timestamptz not null default now()
);

create table public.sale_invoice_lines (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.sales_invoices(id) on delete cascade,
  part_id uuid references public.parts(id) on delete set null,
  part_name text not null,
  part_number text,
  unit text,
  quantity numeric(12,2) not null,
  unit_price numeric(12,2) not null default 0,
  line_total numeric(12,2) not null default 0
);

grant select on public.sales_invoices to authenticated;
grant all on public.sales_invoices to service_role;
grant select on public.sale_invoice_lines to authenticated;
grant all on public.sale_invoice_lines to service_role;
grant usage, select on sequence public.sales_invoice_number_seq to authenticated, service_role;

alter table public.sales_invoices enable row level security;
alter table public.sale_invoice_lines enable row level security;

create policy "Signed-in users view invoices" on public.sales_invoices for select to authenticated using (true);
create policy "Admins delete invoices" on public.sales_invoices for delete to authenticated using (has_role(auth.uid(), 'admin'));
create policy "Signed-in users view invoice lines" on public.sale_invoice_lines for select to authenticated using (true);
create policy "Admins delete invoice lines" on public.sale_invoice_lines for delete to authenticated using (has_role(auth.uid(), 'admin'));

create or replace function public.create_sale_invoice(
  p_customer_name text,
  p_customer_phone text,
  p_vat_percent numeric,
  p_discount_percent numeric,
  p_note text,
  p_lines jsonb
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_inv_id uuid;
  v_number integer;
  v_line jsonb;
  v_part_id uuid;
  v_name text; v_pn text; v_unit text;
  v_qty numeric; v_price numeric; v_total numeric;
  v_subtotal numeric := 0;
  v_discount numeric; v_taxable numeric; v_vat numeric; v_grand numeric;
  v_customer text := nullif(trim(coalesce(p_customer_name, '')), '');
begin
  if not can_manage_stock(auth.uid()) then
    raise exception 'ليس لديك صلاحية إنشاء فاتورة';
  end if;
  if p_lines is null or jsonb_array_length(p_lines) = 0 then
    raise exception 'الفاتورة فاضية';
  end if;

  insert into public.sales_invoices (customer_name, customer_phone, vat_percent, discount_percent, note, created_by)
  values (v_customer, nullif(trim(coalesce(p_customer_phone, '')), ''), coalesce(p_vat_percent, 14), coalesce(p_discount_percent, 0), nullif(trim(coalesce(p_note, '')), ''), auth.uid())
  returning id, invoice_number into v_inv_id, v_number;

  for v_line in select * from jsonb_array_elements(p_lines) loop
    v_part_id := (v_line->>'part_id')::uuid;
    v_qty := (v_line->>'quantity')::numeric;
    v_price := coalesce((v_line->>'unit_price')::numeric, 0);
    if v_qty is null or v_qty <= 0 then raise exception 'لازم كمية أكبر من صفر'; end if;

    select name, part_number, unit into v_name, v_pn, v_unit from public.parts where id = v_part_id;
    if not found then raise exception 'قطعة الغيار غير موجودة'; end if;

    v_total := round(v_qty * v_price, 2);
    v_subtotal := v_subtotal + v_total;

    insert into public.sale_invoice_lines (invoice_id, part_id, part_name, part_number, unit, quantity, unit_price, line_total)
    values (v_inv_id, v_part_id, v_name, v_pn, v_unit, v_qty, v_price, v_total);

    insert into public.stock_movements (part_id, movement_type, entered_quantity, movement_date, reference, note)
    values (v_part_id, 'issue', v_qty, current_date, 'فاتورة بيع #' || v_number, v_customer);
  end loop;

  v_discount := round(v_subtotal * coalesce(p_discount_percent, 0) / 100, 2);
  v_taxable := v_subtotal - v_discount;
  v_vat := round(v_taxable * coalesce(p_vat_percent, 14) / 100, 2);
  v_grand := v_taxable + v_vat;

  update public.sales_invoices set subtotal = v_subtotal, discount_amount = v_discount, vat_amount = v_vat, total = v_grand where id = v_inv_id;

  return jsonb_build_object('id', v_inv_id, 'invoice_number', v_number, 'total', v_grand);
end;
$$;

grant execute on function public.create_sale_invoice(text, text, numeric, numeric, text, jsonb) to authenticated;