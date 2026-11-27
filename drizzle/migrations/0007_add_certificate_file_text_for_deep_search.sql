ALTER TABLE public.certificates
  ADD COLUMN IF NOT EXISTS file_name text,
  ADD COLUMN IF NOT EXISTS extracted_text text;

CREATE OR REPLACE VIEW public.certificates_view AS
SELECT
  c.id,
  c.employee_id,
  c.certificate_type_id,
  c.certificate_number,
  c.issuer,
  c.issue_date,
  c.expiry_date,
  c.file_path,
  c.created_at,
  e.full_name AS employee_name,
  e.job_title AS employee_job_title,
  t.name AS type_name,
  c.expiry_date - CURRENT_DATE AS days_left,
  CASE
    WHEN c.expiry_date < CURRENT_DATE THEN 'expired'::text
    WHEN (c.expiry_date - CURRENT_DATE) <= COALESCE(
      (SELECT app_settings.cert_warning_days FROM public.app_settings WHERE app_settings.id = 1),
      60
    ) THEN 'expiring'::text
    ELSE 'valid'::text
  END AS status,
  c.file_name,
  c.extracted_text
FROM public.certificates c
JOIN public.employees e ON e.id = c.employee_id
JOIN public.certificate_types t ON t.id = c.certificate_type_id;