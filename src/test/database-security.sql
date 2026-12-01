-- Read-only regression checks. Run against the database; every result must pass.
SELECT 'Certificate view enforces caller permissions' AS rule,
  EXISTS (SELECT 1 FROM pg_class WHERE oid = 'public.certificates_view'::regclass
    AND reloptions @> ARRAY['security_invoker=true']) AS passed
UNION ALL
SELECT 'Anonymous certificate reads are denied',
  NOT has_table_privilege('anon', 'public.certificates_view', 'SELECT')
UNION ALL
SELECT 'Authenticated certificate reads remain allowed',
  has_table_privilege('authenticated', 'public.certificates_view', 'SELECT')
UNION ALL
SELECT 'Anonymous directory execution is denied',
  NOT has_function_privilege('anon', 'public.list_team_directory()', 'EXECUTE')
UNION ALL
SELECT 'Authenticated directory execution remains allowed',
  has_function_privilege('authenticated', 'public.list_team_directory()', 'EXECUTE')
UNION ALL
SELECT 'Anonymous challenge access is denied',
  NOT has_table_privilege('anon', 'public.passkey_challenges', 'SELECT,INSERT,UPDATE,DELETE')
UNION ALL
SELECT 'Authenticated direct challenge access is denied',
  NOT has_table_privilege('authenticated', 'public.passkey_challenges', 'SELECT,INSERT,UPDATE,DELETE')
UNION ALL
SELECT 'Challenge row security remains enabled',
  (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.passkey_challenges'::regclass)
UNION ALL
SELECT 'Verification service retains all required challenge operations',
  has_table_privilege('service_role', 'public.passkey_challenges', 'SELECT')
  AND has_table_privilege('service_role', 'public.passkey_challenges', 'INSERT')
  AND has_table_privilege('service_role', 'public.passkey_challenges', 'UPDATE')
  AND has_table_privilege('service_role', 'public.passkey_challenges', 'DELETE')
UNION ALL
SELECT 'Anonymous execution of has_role is denied',
  NOT has_function_privilege('anon', 'public.has_role(uuid, public.app_role)', 'EXECUTE')
UNION ALL
SELECT 'Anonymous execution of is_team_member is denied',
  NOT has_function_privilege('anon', 'public.is_team_member(uuid)', 'EXECUTE')
UNION ALL
SELECT 'has_role restricts checks to auth.uid()',
  pg_get_functiondef('public.has_role(uuid, public.app_role)'::regprocedure) ILIKE '%_user_id = auth.uid()%'
UNION ALL
SELECT 'is_team_member restricts checks to auth.uid()',
  pg_get_functiondef('public.is_team_member(uuid)'::regprocedure) ILIKE '%_user_id = auth.uid()%'
UNION ALL
SELECT 'handle_new_user never auto-grants admin role',
  pg_get_functiondef('public.handle_new_user()'::regprocedure) NOT ILIKE '%''admin''%'
  AND pg_get_functiondef('public.handle_new_user()'::regprocedure) NOT ILIKE '%owner_user_id%'
UNION ALL
SELECT 'handle_new_user cannot be invoked by anon or authenticated',
  NOT has_function_privilege('anon', 'public.handle_new_user()', 'EXECUTE')
  AND NOT has_function_privilege('authenticated', 'public.handle_new_user()', 'EXECUTE');