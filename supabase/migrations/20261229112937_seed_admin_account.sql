UPDATE auth.users SET email_confirmed_at = NOW() WHERE email = 'studio@miaoda.com';

UPDATE public.profiles
SET role = 'admin'::public.user_role, display_name = 'Studio Admin'
WHERE email = 'studio@miaoda.com';
