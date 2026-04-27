-- Disable email confirmation for the system user
-- This allows the system user to be created without email verification
-- Run this in your Supabase SQL editor if email confirmation is enabled

-- Note: This is a project-wide setting. If you want email confirmation for other users,
-- you'll need to handle the system user differently or disable confirmation in the Supabase dashboard:
-- Authentication > Providers > Email > Enable email confirmations (toggle off)

-- Alternatively, you can manually confirm the system user:
UPDATE auth.users 
SET email_confirmed_at = NOW() 
WHERE email = 'system@familymealplanner.local' 
AND email_confirmed_at IS NULL;
