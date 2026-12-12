-- KREOTION Phase 04: Block-Based Editor, Persistent Block Storage & Media Management
-- Establishes pages.doc_version, public.blocks, public.page_media, atomic
-- save_page_blocks RPC with optimistic conflict detection, RLS, and Storage bucket.

-- ============================================================================
-- 1. ADD OPTIMISTIC DOCUMENT VERSIONING TO PAGES
-- ============================================================================
ALTER TABLE public.pages
  ADD COLUMN IF NOT EXISTS doc_version INTEGER NOT NULL DEFAULT 1;

-- ============================================================================
-- 2. BLOCKS TABLE
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.blocks (
  id UUID PRIMARY KEY,
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  page_id UUID NOT NULL REFERENCES public.pages(id) ON DELETE CASCADE,
  parent_block_id UUID REFERENCES public.blocks(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (char_length(trim(type)) BETWEEN 1 AND 64),
  order_key TEXT NOT NULL CHECK (char_length(order_key) >= 1),
  content JSONB NOT NULL DEFAULT '{}'::jsonb,
  props JSONB NOT NULL DEFAULT '{}'::jsonb,
  plain_text TEXT NOT NULL DEFAULT '',
  search_vector TSVECTOR,
  version INTEGER NOT NULL DEFAULT 1,
  is_deleted BOOLEAN NOT NULL DEFAULT false,
  created_by UUID NOT NULL REFERENCES public.profiles(id),
  updated_by UUID NOT NULL REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_blocks_page_order
  ON public.blocks (page_id, is_deleted, order_key);

CREATE INDEX IF NOT EXISTS idx_blocks_parent
  ON public.blocks (parent_block_id, order_key)
  WHERE parent_block_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_blocks_workspace_page
  ON public.blocks (workspace_id, page_id);

CREATE INDEX IF NOT EXISTS idx_blocks_search_vector
  ON public.blocks USING GIN (search_vector);

CREATE OR REPLACE FUNCTION private.maintain_block_search_vector()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.search_vector := to_tsvector('english', COALESCE(NEW.plain_text, ''));
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_blocks_updated_at ON public.blocks;
CREATE TRIGGER trg_blocks_updated_at
  BEFORE UPDATE ON public.blocks
  FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

DROP TRIGGER IF EXISTS trg_blocks_search_vector ON public.blocks;
CREATE TRIGGER trg_blocks_search_vector
  BEFORE INSERT OR UPDATE OF plain_text ON public.blocks
  FOR EACH ROW EXECUTE FUNCTION private.maintain_block_search_vector();

ALTER TABLE public.blocks ENABLE ROW LEVEL SECURITY;

CREATE POLICY blocks_select_policy ON public.blocks
  FOR SELECT TO authenticated
  USING (private.can_access_page(page_id, 'view'));

CREATE POLICY blocks_insert_policy ON public.blocks
  FOR INSERT TO authenticated
  WITH CHECK (
    created_by = auth.uid()
    AND updated_by = auth.uid()
    AND private.can_access_page(page_id, 'edit')
    AND EXISTS (
      SELECT 1 FROM public.pages p
      WHERE p.id = page_id AND p.workspace_id = blocks.workspace_id
    )
  );

CREATE POLICY blocks_update_policy ON public.blocks
  FOR UPDATE TO authenticated
  USING (private.can_access_page(page_id, 'edit'))
  WITH CHECK (
    updated_by = auth.uid()
    AND private.can_access_page(page_id, 'edit')
  );

CREATE POLICY blocks_delete_policy ON public.blocks
  FOR DELETE TO authenticated
  USING (private.can_access_page(page_id, 'edit'));

-- ============================================================================
-- 3. PAGE MEDIA METADATA TABLE
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.page_media (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  page_id UUID NOT NULL REFERENCES public.pages(id) ON DELETE CASCADE,
  block_id UUID NOT NULL,
  storage_path TEXT NOT NULL UNIQUE,
  file_name TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  size_bytes BIGINT NOT NULL CHECK (size_bytes > 0 AND size_bytes <= 52428800),
  media_kind TEXT NOT NULL CHECK (media_kind IN ('image', 'video', 'audio', 'file')),
  uploaded_by UUID NOT NULL REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_page_media_page ON public.page_media (page_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_page_media_block ON public.page_media (block_id);

ALTER TABLE public.page_media ENABLE ROW LEVEL SECURITY;

CREATE POLICY page_media_select_policy ON public.page_media
  FOR SELECT TO authenticated
  USING (private.can_access_page(page_id, 'view'));

CREATE POLICY page_media_insert_policy ON public.page_media
  FOR INSERT TO authenticated
  WITH CHECK (
    uploaded_by = auth.uid()
    AND private.can_access_page(page_id, 'edit')
    AND EXISTS (
      SELECT 1 FROM public.pages p
      WHERE p.id = page_id AND p.workspace_id = page_media.workspace_id
    )
  );

CREATE POLICY page_media_delete_policy ON public.page_media
  FOR DELETE TO authenticated
  USING (private.can_access_page(page_id, 'edit'));

-- ============================================================================
-- 4. ATOMIC BLOCK SYNC & CONFLICT-DETECTION RPC
-- ============================================================================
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
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF NOT private.can_access_page(p_page_id, 'edit') THEN
    RAISE EXCEPTION 'Forbidden: you do not have edit access to this page';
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

  -- Soft-delete removed blocks belonging to this page
  IF array_length(p_delete_ids, 1) IS NOT NULL THEN
    UPDATE public.blocks
    SET is_deleted = true,
        updated_by = v_user_id,
        version = version + 1,
        updated_at = v_now
    WHERE page_id = p_page_id
      AND id = ANY(p_delete_ids);
  END IF;

  -- Upsert inserted/modified/reordered blocks preserving stable block UUIDs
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

GRANT EXECUTE ON FUNCTION public.save_page_blocks(UUID, INTEGER, JSONB, UUID[], BOOLEAN) TO authenticated;

-- ============================================================================
-- 5. WORKSPACE-ASSETS PRIVATE STORAGE BUCKET & RLS
-- ============================================================================
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'workspace-assets',
  'workspace-assets',
  false,
  52428800,
  ARRAY[
    'image/png',
    'image/jpeg',
    'image/webp',
    'image/gif',
    'image/svg+xml',
    'video/mp4',
    'video/webm',
    'video/quicktime',
    'audio/mpeg',
    'audio/wav',
    'audio/ogg',
    'audio/webm',
    'application/pdf',
    'text/plain',
    'text/markdown',
    'text/csv',
    'application/json',
    'application/zip'
  ]
)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS workspace_assets_select ON storage.objects;
CREATE POLICY workspace_assets_select ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'workspace-assets'
    AND (storage.foldername(name))[1] = 'workspaces'
    AND private.is_workspace_member(((storage.foldername(name))[2])::UUID)
  );

DROP POLICY IF EXISTS workspace_assets_insert ON storage.objects;
CREATE POLICY workspace_assets_insert ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'workspace-assets'
    AND (storage.foldername(name))[1] = 'workspaces'
    AND private.can_access_page(((storage.foldername(name))[4])::UUID, 'edit')
  );

DROP POLICY IF EXISTS workspace_assets_delete ON storage.objects;
CREATE POLICY workspace_assets_delete ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'workspace-assets'
    AND (storage.foldername(name))[1] = 'workspaces'
    AND private.can_access_page(((storage.foldername(name))[4])::UUID, 'edit')
  );

-- ============================================================================
-- 6. REALTIME PUBLICATION
-- ============================================================================
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.blocks;
    ALTER PUBLICATION supabase_realtime ADD TABLE public.page_media;
  END IF;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END;
$$;
