-- 1. Internal Team Chat
CREATE TABLE IF NOT EXISTS public.team_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sender_id uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
  recipient_id uuid REFERENCES public.profiles(id) ON DELETE CASCADE,
  body text NOT NULL,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, DELETE ON public.team_messages TO authenticated;
GRANT ALL ON public.team_messages TO service_role;

ALTER TABLE public.team_messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Team members view general and own direct messages"
  ON public.team_messages FOR SELECT TO authenticated
  USING (
    is_team_member(auth.uid())
    AND (recipient_id IS NULL OR sender_id = auth.uid() OR recipient_id = auth.uid())
  );

CREATE POLICY "Team members send messages as themselves"
  ON public.team_messages FOR INSERT TO authenticated
  WITH CHECK (is_team_member(auth.uid()) AND sender_id = auth.uid());

CREATE POLICY "Senders or admins delete team messages"
  ON public.team_messages FOR DELETE TO authenticated
  USING (sender_id = auth.uid() OR has_role(auth.uid(), 'admin'::app_role));

CREATE INDEX IF NOT EXISTS idx_team_messages_channel_created
  ON public.team_messages (recipient_id, created_at DESC);

CREATE OR REPLACE FUNCTION public.list_team_directory()
RETURNS TABLE (id uuid, full_name text, phone text, role public.app_role)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p.id, p.full_name, p.phone, r.role
  FROM public.profiles p
  JOIN public.user_roles r ON r.user_id = p.id
  WHERE public.is_team_member(auth.uid())
  ORDER BY p.full_name NULLS LAST, p.created_at;
$$;

REVOKE ALL ON FUNCTION public.list_team_directory() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.list_team_directory() TO authenticated;

-- 2. WhatsApp Business Webhook Inbox & Orders/Messages
ALTER TABLE public.app_settings
  ADD COLUMN IF NOT EXISTS whatsapp_phone text;

CREATE TABLE IF NOT EXISTS public.whatsapp_webhook_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  delivery_id text NOT NULL UNIQUE,
  event text NOT NULL,
  payload jsonb NOT NULL,
  received_at timestamp with time zone NOT NULL DEFAULT now(),
  processed_at timestamp with time zone,
  processing_error text
);

GRANT SELECT ON public.whatsapp_webhook_events TO authenticated;
GRANT ALL ON public.whatsapp_webhook_events TO service_role;

ALTER TABLE public.whatsapp_webhook_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins view whatsapp webhook events"
  ON public.whatsapp_webhook_events FOR SELECT TO authenticated
  USING (has_role(auth.uid(), 'admin'::app_role));

CREATE INDEX IF NOT EXISTS idx_wa_webhook_pending
  ON public.whatsapp_webhook_events (received_at)
  WHERE processed_at IS NULL;

CREATE TABLE IF NOT EXISTS public.whatsapp_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  wa_message_id text UNIQUE,
  direction text NOT NULL,
  phone_digits text NOT NULL,
  sender_name text,
  employee_id uuid REFERENCES public.employees(id) ON DELETE SET NULL,
  profile_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  body text NOT NULL,
  status text NOT NULL DEFAULT 'received',
  order_status text NOT NULL DEFAULT 'new',
  error_detail text,
  provider_timestamp timestamp with time zone,
  created_by uuid,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE ON public.whatsapp_messages TO authenticated;
GRANT ALL ON public.whatsapp_messages TO service_role;

ALTER TABLE public.whatsapp_messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Stock managers view whatsapp messages"
  ON public.whatsapp_messages FOR SELECT TO authenticated
  USING (can_manage_stock(auth.uid()));

CREATE POLICY "Stock managers update whatsapp order status"
  ON public.whatsapp_messages FOR UPDATE TO authenticated
  USING (can_manage_stock(auth.uid()))
  WITH CHECK (can_manage_stock(auth.uid()));

CREATE POLICY "Admins insert outbound whatsapp messages"
  ON public.whatsapp_messages FOR INSERT TO authenticated
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

CREATE INDEX IF NOT EXISTS idx_wa_messages_phone_created
  ON public.whatsapp_messages (phone_digits, created_at DESC);

CREATE TRIGGER trg_whatsapp_messages_updated_at
  BEFORE UPDATE ON public.whatsapp_messages
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();