ALTER VIEW public.certificates_view SET (security_invoker = true);
REVOKE ALL ON public.certificates_view FROM PUBLIC, anon;
GRANT SELECT ON public.certificates_view TO authenticated;
GRANT ALL ON public.certificates_view TO service_role;

REVOKE EXECUTE ON FUNCTION public.list_team_directory() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.list_team_directory() TO authenticated, service_role;

REVOKE ALL ON public.passkey_challenges FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.passkey_challenges TO service_role;
ALTER TABLE public.passkey_challenges ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Service verification manages passkey challenges"
ON public.passkey_challenges FOR ALL TO service_role
USING (true) WITH CHECK (true);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_class WHERE oid = 'public.certificates_view'::regclass AND reloptions @> ARRAY['security_invoker=true']) THEN
    RAISE EXCEPTION 'Certificate view must enforce caller permissions';
  END IF;
  IF has_table_privilege('anon', 'public.certificates_view', 'SELECT') THEN
    RAISE EXCEPTION 'Anonymous certificate access must be denied';
  END IF;
  IF has_function_privilege('anon', 'public.list_team_directory()', 'EXECUTE') OR NOT has_function_privilege('authenticated', 'public.list_team_directory()', 'EXECUTE') THEN
    RAISE EXCEPTION 'Directory must allow authenticated callers only';
  END IF;
  IF has_table_privilege('anon', 'public.passkey_challenges', 'SELECT,INSERT,UPDATE,DELETE') OR has_table_privilege('authenticated', 'public.passkey_challenges', 'SELECT,INSERT,UPDATE,DELETE') THEN
    RAISE EXCEPTION 'Browser roles must not access passkey challenges';
  END IF;
  IF NOT has_table_privilege('service_role', 'public.passkey_challenges', 'SELECT') OR NOT has_table_privilege('service_role', 'public.passkey_challenges', 'INSERT') OR NOT has_table_privilege('service_role', 'public.passkey_challenges', 'UPDATE') OR NOT has_table_privilege('service_role', 'public.passkey_challenges', 'DELETE') THEN
    RAISE EXCEPTION 'Verification service must retain challenge access';
  END IF;
END $$;