-- BLIN9 external Business Chat schema
ALTER TABLE public.blink_conversations DROP CONSTRAINT IF EXISTS blink_conversations_conversation_type_check;
ALTER TABLE public.blink_conversations ADD CONSTRAINT blink_conversations_conversation_type_check CHECK (conversation_type IN ('direct','group','company','business'));
ALTER TABLE public.blink_conversations ADD COLUMN IF NOT EXISTS business_key text;
CREATE UNIQUE INDEX IF NOT EXISTS blink_conversations_business_key_unique ON public.blink_conversations(business_key) WHERE conversation_type='business' AND business_key IS NOT NULL;
CREATE TABLE IF NOT EXISTS public.blink_business_conversation_companies (
 conversation_id uuid NOT NULL REFERENCES public.blink_conversations(id) ON DELETE CASCADE,
 company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
 added_by_user_id integer NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(conversation_id,company_id)
);
CREATE INDEX IF NOT EXISTS blink_business_chat_company_idx ON public.blink_business_conversation_companies(company_id,conversation_id);

ALTER TABLE public.blink_messages ADD COLUMN IF NOT EXISTS sender_company_id uuid REFERENCES public.companies(id) ON DELETE SET NULL;
