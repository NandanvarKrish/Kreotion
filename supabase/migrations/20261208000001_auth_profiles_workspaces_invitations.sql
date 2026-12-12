-- KREOTION Phase 02: Authentication, User Profiles, Workspace Management,
-- Members, Role-Based Permissions, Invitations & Audit Logs.

-- ============================================================================
-- 1. EXTEND PROFILES (username, bio)
-- ============================================================================
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS username TEXT,
  ADD COLUMN IF NOT EXISTS bio TEXT NOT NULL DEFAULT '';

ALTER TABLE public.profiles
  DROP CONSTRAINT IF EXISTS profiles_username_format_chk,
  ADD CONSTRAINT profiles_username_format_chk
    CHECK (username IS NULL OR username ~ '^[a-z0-9][a-z0-9_-]{2,29}$');

ALTER TABLE public.profiles
  DROP CONSTRAINT IF EXISTS profiles_bio_length_chk,
  ADD CONSTRAINT profiles_bio_length_chk
    CHECK (char_length(bio) <= 300);

CREATE UNIQUE INDEX IF NOT EXISTS idx_profiles_username_unique
  ON public.profiles (lower(username))
  WHERE username IS NOT NULL;

CREATE OR REPLACE FUNCTION private.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_raw_username TEXT := lower(trim(COALESCE(NEW.raw_user_meta_data->>'username', '')));
  v_username TEXT := NULL;
BEGIN
  IF v_raw_username ~ '^[a-z0-9][a-z0-9_-]{2,29}$' THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.profiles WHERE lower(username) = v_raw_username
    ) THEN
      v_username := v_raw_username;
    END IF;
  END IF;

  INSERT INTO public.profiles (id, email, full_name, username, avatar_url, bio)
  VALUES (
    NEW.id,
    COALESCE(NEW.email, ''),
    COALESCE(
      NULLIF(trim(NEW.raw_user_meta_data->>'full_name'), ''),
      split_part(COALESCE(NEW.email, 'User'), '@', 1)
    ),
    v_username,
    NEW.raw_user_meta_data->>'avatar_url',
    ''
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

-- ============================================================================
-- 2. EXTEND WORKSPACES (description) & WORKSPACE MEMBERS (updated_at + RBAC)
-- ============================================================================
ALTER TABLE public.workspaces
  ADD COLUMN IF NOT EXISTS description TEXT NOT NULL DEFAULT '';

ALTER TABLE public.workspaces
  DROP CONSTRAINT IF EXISTS workspaces_description_length_chk,
  ADD CONSTRAINT workspaces_description_length_chk
    CHECK (char_length(description) <= 500);

ALTER TABLE public.workspace_members
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

DROP TRIGGER IF EXISTS trg_workspace_members_updated_at ON public.workspace_members;
CREATE TRIGGER trg_workspace_members_updated_at
  BEFORE UPDATE ON public.workspace_members
  FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

-- Harden workspace_members UPDATE / DELETE policies so frontend role tampering is impossible
DROP POLICY IF EXISTS workspace_members_update_admin ON public.workspace_members;
CREATE POLICY workspace_members_update_admin ON public.workspace_members
  FOR UPDATE TO authenticated
  USING (
    (
      private.workspace_role(workspace_id) = 'owner'
      AND user_id <> auth.uid()
      AND role <> 'owner'
    )
    OR (
      private.workspace_role(workspace_id) = 'admin'
      AND role IN ('member', 'guest')
    )
  )
  WITH CHECK (
    (
      private.workspace_role(workspace_id) = 'owner'
      AND role IN ('admin', 'member', 'guest')
    )
    OR (
      private.workspace_role(workspace_id) = 'admin'
      AND role IN ('member', 'guest')
    )
  );

DROP POLICY IF EXISTS workspace_members_delete_admin ON public.workspace_members;
CREATE POLICY workspace_members_delete_admin ON public.workspace_members
  FOR DELETE TO authenticated
  USING (
    (
      private.workspace_role(workspace_id) = 'owner'
      AND role <> 'owner'
    )
    OR (
      private.workspace_role(workspace_id) = 'admin'
      AND role IN ('member', 'guest')
    )
    OR (
      user_id = auth.uid()
      AND role <> 'owner'
    )
  );

-- ============================================================================
-- 3. WORKSPACE INVITATIONS
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.workspace_invitations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  email TEXT NOT NULL CHECK (char_length(trim(email)) BETWEEN 3 AND 320),
  role TEXT NOT NULL CHECK (role IN ('admin', 'member', 'guest')),
  token_hash TEXT NOT NULL UNIQUE,
  invited_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'revoked', 'expired')),
  expires_at TIMESTAMPTZ NOT NULL,
  accepted_at TIMESTAMPTZ,
  accepted_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_workspace_invitations_ws_status
  ON public.workspace_invitations (workspace_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_workspace_invitations_email_status
  ON public.workspace_invitations (lower(email), status);

CREATE UNIQUE INDEX IF NOT EXISTS idx_workspace_invitations_pending_unique
  ON public.workspace_invitations (workspace_id, lower(email))
  WHERE status = 'pending';

DROP TRIGGER IF EXISTS trg_workspace_invitations_updated_at ON public.workspace_invitations;
CREATE TRIGGER trg_workspace_invitations_updated_at
  BEFORE UPDATE ON public.workspace_invitations
  FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

ALTER TABLE public.workspace_invitations ENABLE ROW LEVEL SECURITY;

CREATE POLICY workspace_invitations_select ON public.workspace_invitations
  FOR SELECT TO authenticated
  USING (
    private.workspace_role(workspace_id) IN ('owner', 'admin')
    OR lower(email) = lower(COALESCE(auth.jwt()->>'email', ''))
  );

CREATE POLICY workspace_invitations_insert ON public.workspace_invitations
  FOR INSERT TO authenticated
  WITH CHECK (
    invited_by = auth.uid()
    AND (
      private.workspace_role(workspace_id) = 'owner'
      OR (
        private.workspace_role(workspace_id) = 'admin'
        AND role IN ('member', 'guest')
      )
    )
  );

CREATE POLICY workspace_invitations_update ON public.workspace_invitations
  FOR UPDATE TO authenticated
  USING (private.workspace_role(workspace_id) IN ('owner', 'admin'))
  WITH CHECK (private.workspace_role(workspace_id) IN ('owner', 'admin'));

CREATE POLICY workspace_invitations_delete ON public.workspace_invitations
  FOR DELETE TO authenticated
  USING (private.workspace_role(workspace_id) IN ('owner', 'admin'));

-- ============================================================================
-- 4. AUDIT LOGS
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  actor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id UUID,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_ws_created
  ON public.audit_logs (workspace_id, created_at DESC);

ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY audit_logs_select_admin ON public.audit_logs
  FOR SELECT TO authenticated
  USING (private.workspace_role(workspace_id) IN ('owner', 'admin'));

-- ============================================================================
-- 5. ATOMIC WORKSPACE, OWNERSHIP & INVITATION RPCs
-- ============================================================================
DROP FUNCTION IF EXISTS public.create_workspace_with_owner(TEXT, TEXT);

CREATE OR REPLACE FUNCTION public.create_workspace_with_owner(
  p_name TEXT,
  p_description TEXT DEFAULT '',
  p_icon TEXT DEFAULT NULL
)
RETURNS public.workspaces
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_clean_name TEXT := trim(p_name);
  v_clean_desc TEXT := trim(COALESCE(p_description, ''));
  v_base_slug TEXT;
  v_slug TEXT;
  v_workspace public.workspaces%ROWTYPE;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF char_length(v_clean_name) < 1 OR char_length(v_clean_name) > 80 THEN
    RAISE EXCEPTION 'Workspace name must be between 1 and 80 characters';
  END IF;

  IF char_length(v_clean_desc) > 500 THEN
    RAISE EXCEPTION 'Workspace description must be 500 characters or less';
  END IF;

  v_base_slug := regexp_replace(lower(v_clean_name), '[^a-z0-9]+', '-', 'g');
  v_base_slug := trim(both '-' FROM v_base_slug);
  IF v_base_slug = '' THEN
    v_base_slug := 'workspace';
  END IF;

  v_slug := v_base_slug || '-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 6);

  INSERT INTO public.workspaces (name, description, slug, icon, created_by)
  VALUES (v_clean_name, v_clean_desc, v_slug, p_icon, v_user_id)
  RETURNING * INTO v_workspace;

  INSERT INTO public.workspace_members (workspace_id, user_id, role)
  VALUES (v_workspace.id, v_user_id, 'owner');

  INSERT INTO public.audit_logs (workspace_id, actor_id, action, target_type, target_id, metadata)
  VALUES (
    v_workspace.id,
    v_user_id,
    'workspace.created',
    'workspace',
    v_workspace.id,
    jsonb_build_object('name', v_clean_name)
  );

  RETURN v_workspace;
END;
$$;

GRANT EXECUTE ON FUNCTION public.create_workspace_with_owner(TEXT, TEXT, TEXT) TO authenticated;

CREATE OR REPLACE FUNCTION public.transfer_workspace_ownership(
  p_workspace_id UUID,
  p_new_owner_id UUID
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor_id UUID := auth.uid();
  v_actor_role TEXT;
  v_target_exists BOOLEAN;
BEGIN
  IF v_actor_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF v_actor_id = p_new_owner_id THEN
    RAISE EXCEPTION 'You already own this workspace';
  END IF;

  v_actor_role := private.workspace_role(p_workspace_id);
  IF v_actor_role <> 'owner' THEN
    RAISE EXCEPTION 'Only the workspace owner can transfer ownership';
  END IF;

  SELECT EXISTS (
    SELECT 1
    FROM public.workspace_members
    WHERE workspace_id = p_workspace_id AND user_id = p_new_owner_id
  ) INTO v_target_exists;

  IF NOT v_target_exists THEN
    RAISE EXCEPTION 'Target user is not a member of this workspace';
  END IF;

  UPDATE public.workspace_members
  SET role = 'admin'
  WHERE workspace_id = p_workspace_id AND user_id = v_actor_id;

  UPDATE public.workspace_members
  SET role = 'owner'
  WHERE workspace_id = p_workspace_id AND user_id = p_new_owner_id;

  INSERT INTO public.audit_logs (workspace_id, actor_id, action, target_type, target_id, metadata)
  VALUES (
    p_workspace_id,
    v_actor_id,
    'workspace.ownership_transferred',
    'user',
    p_new_owner_id,
    jsonb_build_object('previous_owner_id', v_actor_id)
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.transfer_workspace_ownership(UUID, UUID) TO authenticated;

CREATE OR REPLACE FUNCTION public.create_workspace_invitation(
  p_workspace_id UUID,
  p_email TEXT,
  p_role TEXT,
  p_token_hash TEXT,
  p_expires_at TIMESTAMPTZ
)
RETURNS public.workspace_invitations
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor_id UUID := auth.uid();
  v_actor_role TEXT;
  v_clean_email TEXT := lower(trim(p_email));
  v_already_member BOOLEAN;
  v_invite public.workspace_invitations%ROWTYPE;
BEGIN
  IF v_actor_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  v_actor_role := private.workspace_role(p_workspace_id);
  IF v_actor_role NOT IN ('owner', 'admin') THEN
    RAISE EXCEPTION 'Only workspace owners and admins can send invitations';
  END IF;

  IF p_role NOT IN ('admin', 'member', 'guest') THEN
    RAISE EXCEPTION 'Invalid invitation role';
  END IF;

  IF p_role = 'admin' AND v_actor_role <> 'owner' THEN
    RAISE EXCEPTION 'Only the workspace owner can invite admins';
  END IF;

  SELECT EXISTS (
    SELECT 1
    FROM public.workspace_members wm
    JOIN public.profiles pr ON pr.id = wm.user_id
    WHERE wm.workspace_id = p_workspace_id
      AND lower(pr.email) = v_clean_email
  ) INTO v_already_member;

  IF v_already_member THEN
    RAISE EXCEPTION 'User is already a member of this workspace';
  END IF;

  -- Expire any stale pending invitation for the same email
  UPDATE public.workspace_invitations
  SET status = 'expired'
  WHERE workspace_id = p_workspace_id
    AND lower(email) = v_clean_email
    AND status = 'pending'
    AND expires_at <= now();

  IF EXISTS (
    SELECT 1 FROM public.workspace_invitations
    WHERE workspace_id = p_workspace_id
      AND lower(email) = v_clean_email
      AND status = 'pending'
  ) THEN
    RAISE EXCEPTION 'A pending invitation already exists for this email';
  END IF;

  INSERT INTO public.workspace_invitations (
    workspace_id, email, role, token_hash, invited_by, expires_at
  )
  VALUES (
    p_workspace_id, v_clean_email, p_role, p_token_hash, v_actor_id, p_expires_at
  )
  RETURNING * INTO v_invite;

  INSERT INTO public.audit_logs (workspace_id, actor_id, action, target_type, target_id, metadata)
  VALUES (
    p_workspace_id,
    v_actor_id,
    'invitation.created',
    'invitation',
    v_invite.id,
    jsonb_build_object('email', v_clean_email, 'role', p_role)
  );

  RETURN v_invite;
END;
$$;

GRANT EXECUTE ON FUNCTION public.create_workspace_invitation(UUID, TEXT, TEXT, TEXT, TIMESTAMPTZ) TO authenticated;

CREATE OR REPLACE FUNCTION public.accept_workspace_invitation(
  p_token_hash TEXT
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_user_email TEXT;
  v_invite public.workspace_invitations%ROWTYPE;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required to accept an invitation';
  END IF;

  SELECT email INTO v_user_email
  FROM auth.users
  WHERE id = v_user_id;

  SELECT * INTO v_invite
  FROM public.workspace_invitations
  WHERE token_hash = p_token_hash
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invitation not found or invalid token';
  END IF;

  IF v_invite.status <> 'pending' THEN
    RAISE EXCEPTION 'Invitation is no longer active (status: %)', v_invite.status;
  END IF;

  IF v_invite.expires_at <= now() THEN
    UPDATE public.workspace_invitations SET status = 'expired' WHERE id = v_invite.id;
    RAISE EXCEPTION 'Invitation has expired';
  END IF;

  IF lower(COALESCE(v_user_email, '')) <> lower(v_invite.email) THEN
    RAISE EXCEPTION 'This invitation was issued to a different email address';
  END IF;

  INSERT INTO public.workspace_members (workspace_id, user_id, role)
  VALUES (v_invite.workspace_id, v_user_id, v_invite.role)
  ON CONFLICT (workspace_id, user_id) DO NOTHING;

  UPDATE public.workspace_invitations
  SET status = 'accepted',
      accepted_at = now(),
      accepted_by = v_user_id
  WHERE id = v_invite.id;

  INSERT INTO public.audit_logs (workspace_id, actor_id, action, target_type, target_id, metadata)
  VALUES (
    v_invite.workspace_id,
    v_user_id,
    'invitation.accepted',
    'invitation',
    v_invite.id,
    jsonb_build_object('role', v_invite.role)
  );

  RETURN v_invite.workspace_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.accept_workspace_invitation(TEXT) TO authenticated;

-- ============================================================================
-- 6. AVATARS STORAGE BUCKET & RLS
-- ============================================================================
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'avatars',
  'avatars',
  true,
  2097152,
  ARRAY['image/png', 'image/jpeg', 'image/webp']
)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS avatars_insert_own ON storage.objects;
CREATE POLICY avatars_insert_own ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS avatars_update_own ON storage.objects;
CREATE POLICY avatars_update_own ON storage.objects
  FOR UPDATE TO authenticated
  USING (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS avatars_delete_own ON storage.objects;
CREATE POLICY avatars_delete_own ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

-- ============================================================================
-- 7. REALTIME PUBLICATION
-- ============================================================================
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.profiles;
    ALTER PUBLICATION supabase_realtime ADD TABLE public.workspace_invitations;
  END IF;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END;
$$;
