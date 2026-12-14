---
title: External Services
type: integration
status: verified
tags:
  - kreotion
  - integrations
  - external-services
related:
  - "[[System Architecture]]"
  - "[[Local First Architecture]]"
  - "[[Third Party Dependencies]]"
  - "[[AI Architecture]]"
---

# External Services

> **Status:** VERIFIED — KREOTION operates offline/locally with **zero external SaaS/cloud backends**, except optional Google Fonts stylesheet loading in `index.html`.

---

## Verified Runtime Connections

1. **Removed Cloud BaaS / Auth:** All Supabase (`@supabase/supabase-js`) client connections, auth listeners, storage adapters, realtime channels, and SQL migrations were completely removed from active source (`docs/CHANGELOG.md`). Note stale build files remain inside `apps/api/dist/` only (`[[Technical Debt]]`).
2. **Active Local Service Boundary:** `apps/web` calls ONLY `apps/api` (`http://127.0.0.1:4000` via Vite dev proxy or `VITE_API_URL`).
3. **Browser External CDN Assets (`apps/web/index.html`):** Loads `Inter` & `JetBrains Mono` CSS from `https://fonts.googleapis.com` / `https://fonts.gstatic.com`.
4. **User-Entered External Embeds/Bookmarks:** `BookmarkBlockView` and `EmbedBlockView` render links/iframes for `http://`/`https://` URLs entered explicitly by the user inside document blocks (`isSafeLinkUrl` check).

---

## Source Code References

- `apps/web/index.html` — Google Fonts external `<link>` tags.
- `apps/web/src/lib/api-client.ts` — Local vault API HTTP transport.
- `apps/web/src/features/editor/views/BookmarkBlockView.tsx` & `EmbedBlockView.tsx`.

---

## Navigation

- **Hierarchy:** [[Master Index]] → [[Kreotion Home]] → [[Master Index#06 - Integrations|06 - Integrations]]
- **Related Documents:** [[System Architecture]] · [[Local First Architecture]] · [[Third Party Dependencies]] · [[AI Architecture]]
