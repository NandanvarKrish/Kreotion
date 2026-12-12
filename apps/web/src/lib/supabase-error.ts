interface ExtractedErrorDetails {
  message: string | null;
  code: string | null;
  details: string | null;
  hint: string | null;
  status: number | null;
}

function readStringProp(obj: Record<string, unknown>, key: string): string | null {
  const val = obj[key];
  return typeof val === 'string' && val.trim().length > 0 ? val.trim() : null;
}

export function extractSupabaseErrorDetails(error: unknown): ExtractedErrorDetails {
  if (typeof error === 'string') {
    const trimmed = error.trim();
    return {
      message: trimmed.length > 0 ? trimmed : null,
      code: null,
      details: null,
      hint: null,
      status: null,
    };
  }

  if (typeof error === 'object' && error !== null) {
    const record = error as Record<string, unknown>;
    const nestedError =
      typeof record['error'] === 'object' && record['error'] !== null
        ? (record['error'] as Record<string, unknown>)
        : null;

    const rawCode = record['code'] ?? nestedError?.['code'];
    const code =
      typeof rawCode === 'string' && rawCode.trim().length > 0
        ? rawCode.trim()
        : typeof rawCode === 'number'
          ? String(rawCode)
          : null;

    const rawStatus = record['status'] ?? record['statusCode'] ?? nestedError?.['status'];
    const status = typeof rawStatus === 'number' ? rawStatus : null;

    const message =
      (error instanceof Error && error.message.trim().length > 0
        ? error.message.trim()
        : null) ??
      readStringProp(record, 'message') ??
      readStringProp(record, 'error_description') ??
      readStringProp(record, 'msg') ??
      (nestedError ? readStringProp(nestedError, 'message') : null);

    const details =
      readStringProp(record, 'details') ??
      (nestedError ? readStringProp(nestedError, 'details') : null);

    const hint =
      readStringProp(record, 'hint') ??
      (nestedError ? readStringProp(nestedError, 'hint') : null);

    return { message, code, details, hint, status };
  }

  return { message: null, code: null, details: null, hint: null, status: null };
}

export function formatSupabaseError(error: unknown): string {
  const extracted = extractSupabaseErrorDetails(error);

  if (import.meta.env.DEV && import.meta.env.MODE !== 'test') {
    console.error('[Kreotion Supabase]', error);
  }

  const msg = extracted.message ?? '';
  const code = extracted.code ?? '';

  if (
    code === 'PGRST205' ||
    code === '42P01' ||
    /Could not find the table|relation .* does not exist/i.test(msg)
  ) {
    return `${msg || 'Required database tables are missing.'} Run the SQL migrations in supabase/migrations/ (including 20261208000004_no_login_workspace_mode.sql) in the Supabase SQL Editor.`;
  }

  if (msg) {
    const metaParts: string[] = [];
    if (code) metaParts.push(code);
    if (extracted.status !== null) metaParts.push(`HTTP ${String(extracted.status)}`);
    const suffix = metaParts.length > 0 ? ` (${metaParts.join(', ')})` : '';
    const extraParts: string[] = [];
    if (extracted.details && extracted.details !== msg) {
      extraParts.push(extracted.details);
    }
    if (extracted.hint) {
      extraParts.push(`Hint: ${extracted.hint}`);
    }
    const extra = extraParts.length > 0 ? ` — ${extraParts.join('. ')}` : '';
    return `${msg}${suffix}${extra}`;
  }

  if (code || extracted.details || extracted.hint) {
    return [code ? `Error ${code}` : null, extracted.details, extracted.hint]
      .filter((part): part is string => Boolean(part))
      .join(' — ');
  }

  return 'Database request failed';
}
