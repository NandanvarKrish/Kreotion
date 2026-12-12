-- KREOTION: Profiles RLS Insert Policy, Existing-User Backfill, Self-Heal RPC & PostgREST Reload
-- Safe and idempotent: preserves all existing profiles and auth.users rows.

-- 1. Allow authenticated users to insert ONLY their own profile row if missing
DROP POLICY IF EXISTS profiles_insert_own ON public.profiles;
CREATE POLICY profiles_insert_own ON public.profiles
  FOR INSERT TO authenticated
  WITH CHECK (id = auth.uid());

-- 2. Ensure trigger on auth.users exists
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION private.handle_new_user();

-- 3. Backfill profiles for any existing auth.users missing a public.profiles row
INSERT INTO public.profiles (id, email, full_name, username, avatar_url, bio)
SELECT
  u.id,
  COALESCE(u.email, ''),
  COALESCE(
    NULLIF(trim(u.raw_user_meta_data->>'full_name'), ''),
    NULLIF(split_part(COALESCE(u.email, ''), '@', 1), ''),
    'User'
  ),
  NULL,
  u.raw_user_meta_data->>'avatar_url',
  ''
FROM auth.users u
WHERE NOT EXISTS (
  SELECT 1 FROM public.profiles p WHERE p.id = u.id
)
ON CONFLICT DO NOTHING;

-- 4. Atomic self-heal RPC for authenticated sessions missing a profile row
CREATE OR REPLACE FUNCTION public.ensure_current_user_profile()
RETURNS public.profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_profile public.profiles%ROWTYPE;
  v_auth_user auth.users%ROWTYPE;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT * INTO v_profile
  FROM public.profiles
  WHERE id = v_user_id;

  IF FOUND THEN
    RETURN v_profile;
  END IF;

  SELECT * INTO v_auth_user
  FROM auth.users
  WHERE id = v_user_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Authenticated user record not found in auth.users';
  END IF;

  INSERT INTO public.profiles (id, email, full_name, avatar_url, bio)
  VALUES (
    v_auth_user.id,
    COALESCE(v_auth_user.email, ''),
    COALESCE(
      NULLIF(trim(v_auth_user.raw_user_meta_data->>'full_name'), ''),
      NULLIF(split_part(COALESCE(v_auth_user.email, ''), '@', 1), ''),
      'User'
    ),
    v_auth_user.raw_user_meta_data->>'avatar_url',
    ''
  )
  ON CONFLICT (id) DO UPDATE SET
    email = COALESCE(NULLIF(public.profiles.email, ''), EXCLUDED.email)
  RETURNING * INTO v_profile;

  RETURN v_profile;
END;
$$;

REVOKE ALL ON FUNCTION public.ensure_current_user_profile() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.ensure_current_user_profile() TO authenticated;

-- 5. Refresh PostgREST schema cache immediately
NOTIFY pgrst, 'reload schema';
