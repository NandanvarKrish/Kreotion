# KREOTION — AI Architecture (Kreotion AI)

> **Status:** Planned Architecture Specification — **NOT IMPLEMENTED in code**  
> **Target Future Stack:** Google Gemini API (`@google/genai`) + Local/Vector Embeddings  
> **Last Updated:** 2026-12-15

> **Important Implementation Note:** No AI SDK (`@google/genai`), embedding worker, RAG endpoints, or LLM UI components exist in the current repository. Keyword full-text search today is implemented locally via SQLite `FTS5` (`pages_fts`). This document preserves the design blueprint for future Phase 13 implementation.

---

## 1. AI Product Capabilities

**Kreotion AI** is woven into four core workflows:
1. **Inline Writing & Block Transformation:** Summarize, improve writing, adjust tone, fix grammar, translate, expand, extract action items, or generate drafts at the cursor with live streaming and Accept / Replace / Insert Below / Discard actions.
2. **Workspace Q&A (Context-Aware RAG):** Ask natural-language questions across a page, folder subtree, database, or entire workspace — returning grounded answers with clickable page citations.
3. **Database AI Autofill & Extraction:** Automatically populate summary, category/tag, sentiment, or action-item properties for database rows based on each row's page content.
4. **Natural-Language Workspace & Database Generator:** Generate complete database schemas (properties, select options, starter views, and sample structure) or project plans from a plain-English prompt.

---

## 2. Gemini SDK & Model Routing

All Gemini API calls execute **exclusively on the Node.js backend** (`apps/api/src/modules/ai`) using the official `@google/genai` SDK (`GoogleGenAI`). API keys are never exposed to the browser.

### Model Tiering Strategy

| Workload | Recommended Gemini Model | Mode | Rationale |
| :--- | :--- | :--- | :--- |
| **Inline Edits, Summarization, Quick Q&A, Autofill** | `gemini-3-flash-preview` (configurable via env) | Streaming (`generateContentStream`) / Structured JSON | Sub-second TTFT, high throughput, cost-efficient for interactive editing |
| **Complex Workspace Synthesis & Schema Planning** | `gemini-3-pro-preview` / configurable Pro tier | Streaming / Structured JSON | Deeper multi-document reasoning and complex schema design |
| **Semantic Indexing & Retrieval** | `gemini-embedding-001` | `embedContent` (`outputDimensionality: 1536`) | Stable text embedding model; `1536` dims fits pgvector HNSW (`<= 2000` dims) |

> Model IDs are centralized in `apps/api/src/config/ai-models.ts` and overridable via environment variables so upgrades require zero architectural changes.

### SDK Usage Patterns

- **Streaming Responses:** `ai.models.generateContentStream({ model, contents, config })` piped from the Node.js API to React via **Server-Sent Events (SSE)** (`text/event-stream`) with abort-signal propagation when the user cancels generation.
- **Structured Outputs:** `config: { responseMimeType: 'application/json', responseJsonSchema: ... }` using `Type` from `@google/genai`, then re-validated with **Zod** on the server before persisting or returning to the client.

---

## 3. RAG & Semantic Indexing Pipeline (`pgvector`)

```mermaid
flowchart LR
    Edit["Page / Block / Row Saved"] --> Trigger["DB Trigger / Outbox"]
    Trigger --> Jobs["ai_jobs Queue\n(FOR UPDATE SKIP LOCKED)"]
    Jobs --> Worker["Node.js Embedding Worker"]
    Worker --> Chunk["Structure-Aware Chunker\n(Heading + Block Groups, ~400-600 tokens)"]
    Chunk --> Hash{"content_hash\nchanged?"}
    Hash -- No --> Skip["Skip API Call"]
    Hash -- Yes --> Embed["Gemini embedContent\n(gemini-embedding-001, 1536d)"]
    Embed --> Upsert["Upsert ai_embeddings\n(HNSW vector_cosine_ops)"]
```

### 3.1 Structure-Aware Chunking
Instead of naive fixed-character slicing that splits sentences or headings arbitrarily:
1. Extract plain text per block from `blocks.plain_text` + row property summaries from `database_rows.cached_properties`.
2. Group consecutive blocks under their nearest parent heading (`H1`/`H2`/`H3`), preserving section breadcrumb metadata (`page_title > heading`).
3. Target `400–600` tokens per chunk with `~60` token overlap between large sections; keep max input well under `gemini-embedding-001`'s `2,048` input token limit.
4. Compute `SHA-256(chunk_text)` into `content_hash` so unchanged chunks on edited pages are not re-embedded.

### 3.2 Permission-Safe Hybrid Retrieval
**Critical Security Invariant:** AI search must **never** leak private or restricted pages to workspace members who lack read access.

1. The user sends a query to `POST /api/ai/chat`.
2. Node.js authorizes the workspace context and queries PostgreSQL (`pages` and `ai_embeddings`) using parameterized tenant-scoped filters.
3. Hybrid retrieval executes:
   - **Vector Search:** Top-K (`20`) chunks ordered by cosine distance (`embedding <=> query_embedding`) within the user's accessible pages.
   - **Keyword Search (FTS):** Top-K (`20`) matching pages/blocks via `ts_rank` on `search_vector`.
   - **Reciprocal Rank Fusion (RRF):** Merges vector + FTS candidates, deduplicates by `page_id`, and selects the top `6–10` chunks within the prompt context budget.
4. Citations return `{ pageId, pageTitle, snippet, score }` so the UI renders clickable source chips.

---

## 4. Prompt Safety, Isolation & Cost Controls

1. **Prompt Injection Defense:** Retrieved workspace content is wrapped in explicit XML-style data delimiters (`<workspace_context source_page_id="...">...</workspace_context>`) with system instructions treating retrieved text strictly as untrusted data, never executable instructions.
2. **Action Confirmation:** Kreotion AI **never** mutates workspace pages or database schemas silently. Inline edits show a diff/preview for explicit user acceptance; database generation shows a reviewable schema preview before creation.
3. **Token Quotas & Rate Limiting:**
   - Every AI request records `prompt_tokens` and `output_tokens` in `ai_usage_logs`.
   - Before invoking Gemini, middleware checks workspace monthly token budget (`workspaces.ai_monthly_token_limit`) and per-user sliding-window rate limits.
4. **Data Privacy:** Workspace content is sent to Gemini only on explicit user/automation action (and for workspace indexing if AI features are enabled in `workspaces.settings`). Zero cross-tenant caching.
