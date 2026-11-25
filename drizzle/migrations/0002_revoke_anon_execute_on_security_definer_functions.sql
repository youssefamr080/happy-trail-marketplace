REVOKE EXECUTE ON FUNCTION public.can_manage_stock(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_manage_stock(uuid) TO authenticated;

REVOKE EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated;

REVOKE EXECUTE ON FUNCTION public.is_team_member(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_team_member(uuid) TO authenticated;

REVOKE EXECUTE ON FUNCTION public.create_sale_invoice(text, text, numeric, numeric, text, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_sale_invoice(text, text, numeric, numeric, text, jsonb) TO authenticated;

REVOKE EXECUTE ON FUNCTION public.create_part_with_opening_balance(
  text, text, text, text, text, text, numeric, text, text, text, text, text, text, integer, numeric, text, numeric, boolean, text, numeric
) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_part_with_opening_balance(
  text, text, text, text, text, text, numeric, text, text, text, text, text, text, integer, numeric, text, numeric, boolean, text, numeric
) TO authenticated;

REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;