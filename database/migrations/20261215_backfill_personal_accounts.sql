-- Ensure every existing BLIN9 user has the Personal Account foundation.
-- This preserves users and company records; it only normalizes the active BLIN9
-- account context and creates missing personal profile/settings rows.
INSERT INTO public.user_account_settings(user_id, active_account_type, active_company_id)
SELECT id, 'personal', NULL FROM public.users
ON CONFLICT (user_id) DO NOTHING;

UPDATE public.user_account_settings
SET active_account_type = 'personal',
    active_company_id = NULL,
    updated_at = now()
WHERE active_account_type <> 'personal' OR active_company_id IS NOT NULL;

INSERT INTO public.personal_profiles(user_id, full_name)
SELECT u.id, u.name
FROM public.users u
LEFT JOIN public.personal_profiles p ON p.user_id = u.id
WHERE p.user_id IS NULL
ON CONFLICT (user_id) DO NOTHING;

UPDATE public.personal_profiles p
SET full_name = u.name, updated_at = now()
FROM public.users u
WHERE p.user_id = u.id AND p.full_name IS NULL AND u.name IS NOT NULL;
