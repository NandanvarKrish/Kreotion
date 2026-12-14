---
title: Error Handling
type: engineering
status: verified
tags:
  - kreotion
  - error-handling
  - resilience
related:
  - "[[System Architecture]]"
  - "[[Data Integrity]]"
  - "[[Autosave Conflict and Draft Recovery]]"
---

# Error Handling

Structured error propagation across backend HTTP boundaries, filesystem/SQLite layers, and React UI.

---

## Backend Error Mapping (`apps/api`)
- Domain exceptions in `vault-service.ts`: `VaultNotFoundError`, `VaultValidationError`, `VaultConflictError`.
- `mapVaultError(err)` in `server.ts` maps:
  - `ApiHttpError` -> preserved HTTP status & code
  - `ZodError` -> `400 VALIDATION_ERROR` with `.flatten()` details
  - `VaultNotFoundError` -> `404 NOT_FOUND`
  - `VaultValidationError` -> `400 VALIDATION_ERROR`
  - `VaultConflictError` -> `409 CONFLICT`
  - Path traversal `Error` (`Invalid path`) -> `400 VALIDATION_ERROR`
  - Fallback -> `500 INTERNAL_ERROR` inside `ApiErrorEnvelope` with `requestId`.

## Frontend Error Handling (`apps/web`)
- `apiRequest()` (`lib/api-client.ts`) catches network failures with actionable `"Unable to reach the local KREOTION vault server (apps/api)"` message and parses API envelopes into `ApiRequestError`.
- `savePageBlocks` maps `409 / CONFLICT` to `SaveConflictError` so `usePageBlocks` avoids overwriting remote edits.
- `<ErrorBoundary>` wraps `<main>` inside `AppShell`; `HomeDashboard`, `InboxView`, `BlockEditor`, `VaultSettingsPanel`, and `ImportMarkdownDialog` render localized error banners/empty states with Retry controls.

## Source Code References

- `apps/api/src/http/response.ts` — `ApiHttpError`, `sendError`.
- `apps/api/src/server.ts` — `mapVaultError`.
- `apps/web/src/lib/api-client.ts` & `apps/web/src/components/common/ErrorBoundary.tsx`.

---

## Navigation

- **Hierarchy:** [[Master Index]] → [[Kreotion Home]] → [[Master Index#04 - Engineering|04 - Engineering]]
- **Related Documents:** [[System Architecture]] · [[Data Integrity]] · [[Autosave Conflict and Draft Recovery]]
