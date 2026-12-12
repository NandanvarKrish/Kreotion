-- KREOTION: Single-User / No-Login Open Workspace Mode
-- Preserves all existing tables, records, RLS protection, Storage, and Realtime.
-- Keeps private workspaces, private pages, profiles, invitations, audit logs,
-- and notifications strictly protected from anonymous/unauthenticated access.

-- ============================================================================
-- 1. EXPLICIT OPEN-WORKSPACE FLAG, PAGE FAVORITE FLAG & NULLABLE AUTHOR REFS
-- ============================================================================
ALTER TABLE public.workspaces
  ADD COLUMN IF NOT EXISTS is_workspace_open BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE public.workspaces
  ALTER COLUMN created_by DROP NOT NULL;

ALTER TABLE public.pages
  ADD COLUMN IF NOT EXISTS is_favorite BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE public.pages
  ALTER COLUMN created_by DROP NOT NULL,
  ALTER COLUMN last_edited_by DROP NOT NULL;

ALTER TABLE public.blocks
  ALTER COLUMN created_by DROP NOT NULL,
  ALTER COLUMN updated_by DROP NOT NULL;

ALTER TABLE public.page_media
  ALTER COLUMN uploaded_by DROP NOT NULL;

-- ============================================================================
-- 2. OPEN-WORKSPACE RLS HELPERS (ONLY EXPLICITLY OPEN WORKSPACES & NON-PRIVATE PAGES)
-- ============================================================================
GRANT USAGE ON SCHEMA private TO anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION private.is_open_workspace(p_workspace_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.workspaces w
    WHERE w.id = p_workspace_id
      AND w.is_workspace_open = true
  );
$$;

CREATE OR REPLACE FUNCTION private.can_access_open_page(p_page_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.pages p
    JOIN public.workspaces w ON w.id = p.workspace_id
    WHERE p.id = p_page_id
      AND w.is_workspace_open = true
      AND p.visibility IN ('workspace', 'shared')
  );
$$;

GRANT EXECUTE ON FUNCTION private.is_open_workspace(UUID) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.can_access_open_page(UUID) TO anon, authenticated, service_role;

-- ============================================================================
-- 3. SCOPED TABLE GRANTS & RLS POLICIES FOR NO-LOGIN WORKSPACE MODE
--    (profiles, workspace_members, workspace_invitations, audit_logs,
--     notifications, page_favorites, private workspaces, and visibility='private'
--     pages intentionally have NO anon access policies.)
-- ============================================================================
GRANT SELECT, UPDATE, DELETE ON public.workspaces TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.pages, public.blocks, public.page_media TO anon;

DROP POLICY IF EXISTS workspaces_select_open_anon ON public.workspaces;
CREATE POLICY workspaces_select_open_anon ON public.workspaces
  FOR SELECT TO anon
  USING (is_workspace_open = true);

DROP POLICY IF EXISTS workspaces_update_open_anon ON public.workspaces;
CREATE POLICY workspaces_update_open_anon ON public.workspaces
  FOR UPDATE TO anon
  USING (is_workspace_open = true)
  WITH CHECK (is_workspace_open = true);

DROP POLICY IF EXISTS workspaces_delete_open_anon ON public.workspaces;
CREATE POLICY workspaces_delete_open_anon ON public.workspaces
  FOR DELETE TO anon
  USING (is_workspace_open = true);

DROP POLICY IF EXISTS pages_select_open_anon ON public.pages;
CREATE POLICY pages_select_open_anon ON public.pages
  FOR SELECT TO anon
  USING (
    visibility IN ('workspace', 'shared')
    AND private.is_open_workspace(workspace_id)
  );

DROP POLICY IF EXISTS pages_insert_open_anon ON public.pages;
CREATE POLICY pages_insert_open_anon ON public.pages
  FOR INSERT TO anon
  WITH CHECK (
    visibility IN ('workspace', 'shared')
    AND private.is_open_workspace(workspace_id)
  );

DROP POLICY IF EXISTS pages_update_open_anon ON public.pages;
CREATE POLICY pages_update_open_anon ON public.pages
  FOR UPDATE TO anon
  USING (
    visibility IN ('workspace', 'shared')
    AND private.is_open_workspace(workspace_id)
  )
  WITH CHECK (
    visibility IN ('workspace', 'shared')
    AND private.is_open_workspace(workspace_id)
  );

DROP POLICY IF EXISTS pages_delete_open_anon ON public.pages;
CREATE POLICY pages_delete_open_anon ON public.pages
  FOR DELETE TO anon
  USING (
    visibility IN ('workspace', 'shared')
    AND private.is_open_workspace(workspace_id)
  );

DROP POLICY IF EXISTS blocks_select_open_anon ON public.blocks;
CREATE POLICY blocks_select_open_anon ON public.blocks
  FOR SELECT TO anon
  USING (private.can_access_open_page(page_id));

DROP POLICY IF EXISTS blocks_insert_open_anon ON public.blocks;
CREATE POLICY blocks_insert_open_anon ON public.blocks
  FOR INSERT TO anon
  WITH CHECK (
    private.can_access_open_page(page_id)
    AND EXISTS (
      SELECT 1 FROM public.pages p
      WHERE p.id = page_id AND p.workspace_id = blocks.workspace_id
    )
  );

DROP POLICY IF EXISTS blocks_update_open_anon ON public.blocks;
CREATE POLICY blocks_update_open_anon ON public.blocks
  FOR UPDATE TO anon
  USING (private.can_access_open_page(page_id))
  WITH CHECK (private.can_access_open_page(page_id));

DROP POLICY IF EXISTS blocks_delete_open_anon ON public.blocks;
CREATE POLICY blocks_delete_open_anon ON public.blocks
  FOR DELETE TO anon
  USING (private.can_access_open_page(page_id));

DROP POLICY IF EXISTS page_media_select_open_anon ON public.page_media;
CREATE POLICY page_media_select_open_anon ON public.page_media
  FOR SELECT TO anon
  USING (private.can_access_open_page(page_id));

DROP POLICY IF EXISTS page_media_insert_open_anon ON public.page_media;
CREATE POLICY page_media_insert_open_anon ON public.page_media
  FOR INSERT TO anon
  WITH CHECK (
    private.can_access_open_page(page_id)
    AND EXISTS (
      SELECT 1 FROM public.pages p
      WHERE p.id = page_id AND p.workspace_id = page_media.workspace_id
    )
  );

DROP POLICY IF EXISTS page_media_delete_open_anon ON public.page_media;
CREATE POLICY page_media_delete_open_anon ON public.page_media
  FOR DELETE TO anon
  USING (private.can_access_open_page(page_id));

-- ============================================================================
-- 4. STORAGE POLICIES FOR OPEN WORKSPACE ASSETS
-- ============================================================================
DROP POLICY IF EXISTS workspace_assets_select_open_anon ON storage.objects;
CREATE POLICY workspace_assets_select_open_anon ON storage.objects
  FOR SELECT TO anon
  USING (
    bucket_id = 'workspace-assets'
    AND (storage.foldername(name))[1] = 'workspaces'
    AND private.is_open_workspace(((storage.foldername(name))[2])::UUID)
    AND private.can_access_open_page(((storage.foldername(name))[4])::UUID)
  );

DROP POLICY IF EXISTS workspace_assets_insert_open_anon ON storage.objects;
CREATE POLICY workspace_assets_insert_open_anon ON storage.objects
  FOR INSERT TO anon
  WITH CHECK (
    bucket_id = 'workspace-assets'
    AND (storage.foldername(name))[1] = 'workspaces'
    AND private.is_open_workspace(((storage.foldername(name))[2])::UUID)
    AND private.can_access_open_page(((storage.foldername(name))[4])::UUID)
  );

DROP POLICY IF EXISTS workspace_assets_delete_open_anon ON storage.objects;
CREATE POLICY workspace_assets_delete_open_anon ON storage.objects
  FOR DELETE TO anon
  USING (
    bucket_id = 'workspace-assets'
    AND (storage.foldername(name))[1] = 'workspaces'
    AND private.is_open_workspace(((storage.foldername(name))[2])::UUID)
    AND private.can_access_open_page(((storage.foldername(name))[4])::UUID)
  );

-- ============================================================================
-- 5. OPEN-WORKSPACE RPCS (CREATE WORKSPACE & SAVE BLOCKS WITHOUT LOGIN)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.create_open_workspace(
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
  v_clean_name TEXT := trim(p_name);
  v_clean_desc TEXT := left(trim(COALESCE(p_description, '')), 500);
  v_base_slug TEXT;
  v_slug TEXT;
  v_workspace public.workspaces%ROWTYPE;
BEGIN
  IF char_length(v_clean_name) < 1 OR char_length(v_clean_name) > 80 THEN
    RAISE EXCEPTION 'Workspace name must be between 1 and 80 characters';
  END IF;

  v_base_slug := regexp_replace(lower(v_clean_name), '[^a-z0-9]+', '-', 'g');
  v_base_slug := trim(both '-' FROM v_base_slug);
  IF v_base_slug = '' THEN
    v_base_slug := 'workspace';
  END IF;

  v_slug := v_base_slug || '-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 6);

  INSERT INTO public.workspaces (
    name,
    description,
    slug,
    icon,
    created_by,
    is_workspace_open
  )
  VALUES (
    v_clean_name,
    v_clean_desc,
    v_slug,
    NULLIF(trim(COALESCE(p_icon, '')), ''),
    NULL,
    true
  )
  RETURNING * INTO v_workspace;

  RETURN v_workspace;
END;
$$;

GRANT EXECUTE ON FUNCTION public.create_open_workspace(TEXT, TEXT, TEXT) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.save_page_blocks(
  p_page_id UUID,
  p_expected_doc_version INTEGER,
  p_upserts JSONB DEFAULT '[]'::jsonb,
  p_delete_ids UUID[] DEFAULT '{}',
  p_force_overwrite BOOLEAN DEFAULT false
)
RETURNS TABLE (
  new_doc_version INTEGER,
  saved_at TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_page public.pages%ROWTYPE;
  v_next_version INTEGER;
  v_now TIMESTAMPTZ := now();
  v_item JSONB;
  v_block_id UUID;
BEGIN
  IF v_user_id IS NOT NULL THEN
    IF NOT private.can_access_page(p_page_id, 'edit') THEN
      RAISE EXCEPTION 'Forbidden: you do not have edit access to this page';
    END IF;
  ELSIF NOT private.can_access_open_page(p_page_id) THEN
    RAISE EXCEPTION 'Forbidden: page is private or unavailable in open-workspace mode';
  END IF;

  SELECT * INTO v_page
  FROM public.pages
  WHERE id = p_page_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Page not found';
  END IF;

  IF NOT p_force_overwrite AND v_page.doc_version <> p_expected_doc_version THEN
    RAISE EXCEPTION 'CONFLICT: Page was modified by another session (expected v%, actual v%)',
      p_expected_doc_version, v_page.doc_version;
  END IF;

  IF array_length(p_delete_ids, 1) IS NOT NULL THEN
    UPDATE public.blocks
    SET is_deleted = true,
        updated_by = v_user_id,
        version = version + 1,
        updated_at = v_now
    WHERE page_id = p_page_id
      AND id = ANY(p_delete_ids);
  END IF;

  FOR v_item IN SELECT * FROM jsonb_array_elements(COALESCE(p_upserts, '[]'::jsonb))
  LOOP
    v_block_id := (v_item->>'id')::UUID;

    INSERT INTO public.blocks (
      id,
      workspace_id,
      page_id,
      parent_block_id,
      type,
      order_key,
      content,
      props,
      plain_text,
      version,
      is_deleted,
      created_by,
      updated_by,
      created_at,
      updated_at
    )
    VALUES (
      v_block_id,
      v_page.workspace_id,
      p_page_id,
      NULLIF(v_item->>'parentBlockId', '')::UUID,
      v_item->>'type',
      v_item->>'orderKey',
      COALESCE(v_item->'content', '{}'::jsonb),
      COALESCE(v_item->'props', '{}'::jsonb),
      COALESCE(v_item->>'plainText', ''),
      1,
      false,
      v_user_id,
      v_user_id,
      v_now,
      v_now
    )
    ON CONFLICT (id) DO UPDATE SET
      parent_block_id = EXCLUDED.parent_block_id,
      type = EXCLUDED.type,
      order_key = EXCLUDED.order_key,
      content = EXCLUDED.content,
      props = EXCLUDED.props,
      plain_text = EXCLUDED.plain_text,
      is_deleted = false,
      version = public.blocks.version + 1,
      updated_by = v_user_id,
      updated_at = v_now
    WHERE public.blocks.page_id = p_page_id;
  END LOOP;

  v_next_version := v_page.doc_version + 1;

  UPDATE public.pages
  SET doc_version = v_next_version,
      last_edited_by = v_user_id,
      updated_at = v_now
  WHERE id = p_page_id;

  RETURN QUERY SELECT v_next_version, v_now;
END;
$$;

GRANT EXECUTE ON FUNCTION public.save_page_blocks(UUID, INTEGER, JSONB, UUID[], BOOLEAN) TO anon, authenticated;

-- Ensure blocks table participates in Realtime publication
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime')
     AND NOT EXISTS (
       SELECT 1
       FROM pg_publication_tables
       WHERE pubname = 'supabase_realtime'
         AND schemaname = 'public'
         AND tablename = 'blocks'
     ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.blocks;
  END IF;
END;
$$;

NOTIFY pgrst, 'reload schema';
