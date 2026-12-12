-- KREOTION Phase 01: Core Foundation Schema & Row Level Security
-- Establishes profiles, workspaces, workspace_members, pages, page_favorites,
-- notifications, RLS helper functions, hierarchy triggers, and Realtime publication.

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC;
GRANT USAGE ON SCHEMA private TO authenticated, service_role;

-- ============================================================================
-- 1. PROFILES
-- ============================================================================
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL DEFAULT '',
  avatar_url TEXT,
  preferences JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- 2. WORKSPACES & MEMBERSHIP
-- ============================================================================
CREATE TABLE public.workspaces (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL CHECK (char_length(trim(name)) BETWEEN 1 AND 80),
  slug TEXT NOT NULL UNIQUE,
  icon TEXT,
  plan TEXT NOT NULL DEFAULT 'free' CHECK (plan IN ('free', 'pro', 'team', 'enterprise')),
  settings JSONB NOT NULL DEFAULT '{}'::jsonb,
  ai_monthly_token_limit BIGINT NOT NULL DEFAULT 500000,
  created_by UUID NOT NULL REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.workspace_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('owner', 'admin', 'member', 'guest')),
  joined_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (workspace_id, user_id)
);

CREATE INDEX idx_workspace_members_user ON public.workspace_members (user_id, workspace_id);
CREATE INDEX idx_workspace_members_ws_role ON public.workspace_members (workspace_id, role);

ALTER TABLE public.workspaces ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workspace_members ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- 3. PAGES & FAVORITES
-- ============================================================================
CREATE TABLE public.pages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  parent_id UUID REFERENCES public.pages(id) ON DELETE CASCADE,
  ancestor_ids UUID[] NOT NULL DEFAULT '{}',
  kind TEXT NOT NULL DEFAULT 'document' CHECK (kind IN ('document', 'database', 'database_row')),
  visibility TEXT NOT NULL DEFAULT 'private' CHECK (visibility IN ('private', 'workspace', 'shared')),
  title TEXT NOT NULL DEFAULT 'Untitled',
  icon TEXT,
  cover_url TEXT,
  cover_position SMALLINT NOT NULL DEFAULT 50,
  order_key TEXT NOT NULL DEFAULT 'a0',
  is_locked BOOLEAN NOT NULL DEFAULT false,
  is_full_width BOOLEAN NOT NULL DEFAULT false,
  font_style TEXT NOT NULL DEFAULT 'sans' CHECK (font_style IN ('sans', 'serif', 'mono')),
  is_template BOOLEAN NOT NULL DEFAULT false,
  is_deleted BOOLEAN NOT NULL DEFAULT false,
  deleted_at TIMESTAMPTZ,
  deleted_by UUID REFERENCES public.profiles(id),
  public_share_token TEXT UNIQUE,
  created_by UUID NOT NULL REFERENCES public.profiles(id),
  last_edited_by UUID NOT NULL REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_pages_ws_parent ON public.pages (workspace_id, parent_id, is_deleted, order_key);
CREATE INDEX idx_pages_ancestors ON public.pages USING GIN (ancestor_ids);
CREATE INDEX idx_pages_title_trgm ON public.pages USING GIN (title gin_trgm_ops);
CREATE INDEX idx_pages_ws_updated ON public.pages (workspace_id, is_deleted, updated_at DESC);

CREATE TABLE public.page_favorites (
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  page_id UUID NOT NULL REFERENCES public.pages(id) ON DELETE CASCADE,
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  order_key TEXT NOT NULL DEFAULT 'a0',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, page_id)
);

CREATE INDEX idx_page_favorites_user_ws ON public.page_favorites (user_id, workspace_id);

ALTER TABLE public.pages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.page_favorites ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- 4. NOTIFICATIONS (INBOX)
-- ============================================================================
CREATE TABLE public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  recipient_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  actor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  type TEXT NOT NULL CHECK (type IN ('mention', 'comment_reply', 'task_assigned', 'page_shared', 'reminder')),
  resource_type TEXT NOT NULL CHECK (resource_type IN ('page', 'comment', 'database_row')),
  resource_id UUID NOT NULL,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  is_read BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_notifications_recipient ON public.notifications (recipient_id, workspace_id, is_read, created_at DESC);

ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- 5. SECURITY DEFINER RLS HELPER FUNCTIONS
-- ============================================================================
CREATE OR REPLACE FUNCTION private.is_workspace_member(p_workspace_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.workspace_members wm
    WHERE wm.workspace_id = p_workspace_id
      AND wm.user_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION private.workspace_role(p_workspace_id UUID)
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT wm.role
  FROM public.workspace_members wm
  WHERE wm.workspace_id = p_workspace_id
    AND wm.user_id = auth.uid()
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION private.can_access_page(p_page_id UUID, p_required_level TEXT DEFAULT 'view')
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_page public.pages%ROWTYPE;
  v_role TEXT;
BEGIN
  SELECT * INTO v_page FROM public.pages WHERE id = p_page_id;
  IF NOT FOUND THEN
    RETURN false;
  END IF;

  v_role := private.workspace_role(v_page.workspace_id);
  IF v_role IS NULL THEN
    RETURN false;
  END IF;

  IF v_page.visibility = 'private' THEN
    RETURN v_page.created_by = auth.uid();
  END IF;

  IF v_role = 'guest' THEN
    RETURN false;
  END IF;

  IF p_required_level = 'edit' AND v_page.is_locked AND v_role NOT IN ('owner', 'admin') THEN
    RETURN false;
  END IF;

  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION private.is_workspace_member(UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION private.workspace_role(UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION private.can_access_page(UUID, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.is_workspace_member(UUID) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.workspace_role(UUID) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.can_access_page(UUID, TEXT) TO authenticated, service_role;

-- ============================================================================
-- 6. ROW LEVEL SECURITY POLICIES
-- ============================================================================
-- Profiles: users can view profiles of fellow workspace members and edit their own
CREATE POLICY profiles_select_member ON public.profiles
  FOR SELECT TO authenticated
  USING (
    id = auth.uid()
    OR EXISTS (
      SELECT 1
      FROM public.workspace_members wm_self
      JOIN public.workspace_members wm_other ON wm_other.workspace_id = wm_self.workspace_id
      WHERE wm_self.user_id = auth.uid()
        AND wm_other.user_id = profiles.id
    )
  );

CREATE POLICY profiles_update_own ON public.profiles
  FOR UPDATE TO authenticated
  USING (id = auth.uid())
  WITH CHECK (id = auth.uid());

-- Workspaces
CREATE POLICY workspaces_select_member ON public.workspaces
  FOR SELECT TO authenticated
  USING (created_by = auth.uid() OR private.is_workspace_member(id));

CREATE POLICY workspaces_insert_auth ON public.workspaces
  FOR INSERT TO authenticated
  WITH CHECK (created_by = auth.uid());

CREATE POLICY workspaces_update_admin ON public.workspaces
  FOR UPDATE TO authenticated
  USING (private.workspace_role(id) IN ('owner', 'admin'))
  WITH CHECK (private.workspace_role(id) IN ('owner', 'admin'));

CREATE POLICY workspaces_delete_owner ON public.workspaces
  FOR DELETE TO authenticated
  USING (private.workspace_role(id) = 'owner');

-- Workspace Members
CREATE POLICY workspace_members_select ON public.workspace_members
  FOR SELECT TO authenticated
  USING (private.is_workspace_member(workspace_id));

CREATE POLICY workspace_members_insert_owner ON public.workspace_members
  FOR INSERT TO authenticated
  WITH CHECK (
    private.workspace_role(workspace_id) IN ('owner', 'admin')
    OR (
      user_id = auth.uid()
      AND role = 'owner'
      AND EXISTS (
        SELECT 1 FROM public.workspaces w
        WHERE w.id = workspace_id AND w.created_by = auth.uid()
      )
    )
  );

CREATE POLICY workspace_members_delete_admin ON public.workspace_members
  FOR DELETE TO authenticated
  USING (
    private.workspace_role(workspace_id) IN ('owner', 'admin')
    OR user_id = auth.uid()
  );

-- Pages
CREATE POLICY pages_select_policy ON public.pages
  FOR SELECT TO authenticated
  USING (private.can_access_page(id, 'view'));

CREATE POLICY pages_insert_policy ON public.pages
  FOR INSERT TO authenticated
  WITH CHECK (
    created_by = auth.uid()
    AND last_edited_by = auth.uid()
    AND private.workspace_role(workspace_id) IN ('owner', 'admin', 'member')
    AND (parent_id IS NULL OR private.can_access_page(parent_id, 'edit'))
  );

CREATE POLICY pages_update_policy ON public.pages
  FOR UPDATE TO authenticated
  USING (private.can_access_page(id, 'edit'))
  WITH CHECK (private.can_access_page(id, 'edit'));

CREATE POLICY pages_delete_policy ON public.pages
  FOR DELETE TO authenticated
  USING (
    private.can_access_page(id, 'edit')
    AND (visibility <> 'private' OR created_by = auth.uid())
  );

-- Page Favorites
CREATE POLICY page_favorites_select ON public.page_favorites
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() AND private.can_access_page(page_id, 'view'));

CREATE POLICY page_favorites_insert ON public.page_favorites
  FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid() AND private.can_access_page(page_id, 'view'));

CREATE POLICY page_favorites_delete ON public.page_favorites
  FOR DELETE TO authenticated
  USING (user_id = auth.uid());

-- Notifications
CREATE POLICY notifications_select_own ON public.notifications
  FOR SELECT TO authenticated
  USING (recipient_id = auth.uid());

CREATE POLICY notifications_update_own ON public.notifications
  FOR UPDATE TO authenticated
  USING (recipient_id = auth.uid())
  WITH CHECK (recipient_id = auth.uid());

-- ============================================================================
-- 7. TRIGGERS & ATOMIC RPCs
-- ============================================================================
CREATE OR REPLACE FUNCTION private.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

CREATE TRIGGER trg_workspaces_updated_at
  BEFORE UPDATE ON public.workspaces
  FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

CREATE TRIGGER trg_pages_updated_at
  BEFORE UPDATE ON public.pages
  FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

-- Auto-provision profile on Supabase Auth signup
CREATE OR REPLACE FUNCTION private.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name, avatar_url)
  VALUES (
    NEW.id,
    COALESCE(NEW.email, ''),
    COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(COALESCE(NEW.email, 'User'), '@', 1)),
    NEW.raw_user_meta_data->>'avatar_url'
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION private.handle_new_user();

-- Maintain pages.ancestor_ids and prevent hierarchy cycles
CREATE OR REPLACE FUNCTION private.maintain_page_ancestors()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_parent_ancestors UUID[];
BEGIN
  IF NEW.parent_id IS NULL THEN
    NEW.ancestor_ids := '{}';
  ELSE
    SELECT ancestor_ids || id INTO v_parent_ancestors
    FROM public.pages
    WHERE id = NEW.parent_id AND workspace_id = NEW.workspace_id;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Parent page not found in target workspace';
    END IF;

    IF NEW.id = ANY(v_parent_ancestors) THEN
      RAISE EXCEPTION 'Cycle detected in page hierarchy';
    END IF;

    NEW.ancestor_ids := v_parent_ancestors;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_pages_ancestors
  BEFORE INSERT OR UPDATE OF parent_id ON public.pages
  FOR EACH ROW EXECUTE FUNCTION private.maintain_page_ancestors();

-- Atomic workspace creation RPC
CREATE OR REPLACE FUNCTION public.create_workspace_with_owner(
  p_name TEXT,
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

  v_base_slug := regexp_replace(lower(v_clean_name), '[^a-z0-9]+', '-', 'g');
  v_base_slug := trim(both '-' FROM v_base_slug);
  IF v_base_slug = '' THEN
    v_base_slug := 'workspace';
  END IF;

  v_slug := v_base_slug || '-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 6);

  INSERT INTO public.workspaces (name, slug, icon, created_by)
  VALUES (v_clean_name, v_slug, p_icon, v_user_id)
  RETURNING * INTO v_workspace;

  INSERT INTO public.workspace_members (workspace_id, user_id, role)
  VALUES (v_workspace.id, v_user_id, 'owner');

  RETURN v_workspace;
END;
$$;

GRANT EXECUTE ON FUNCTION public.create_workspace_with_owner(TEXT, TEXT) TO authenticated;

-- ============================================================================
-- 8. REALTIME PUBLICATION
-- ============================================================================
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.workspaces;
    ALTER PUBLICATION supabase_realtime ADD TABLE public.workspace_members;
    ALTER PUBLICATION supabase_realtime ADD TABLE public.pages;
    ALTER PUBLICATION supabase_realtime ADD TABLE public.page_favorites;
    ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
  END IF;
END;
$$;
