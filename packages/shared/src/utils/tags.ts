const MAX_TAG_LENGTH = 64;

/**
 * Normalize a single tag label into a clean canonical slug.
 * Strips leading `#`, collapses internal whitespace into `-`, lowercases,
 * and rejects empty or excessively long inputs.
 */
export function normalizeTagName(raw: string): string | null {
  const withoutHashes = raw.trim().replace(/^#+/, '').trim();
  if (!withoutHashes) {
    return null;
  }

  const normalized = withoutHashes.replace(/\s+/g, '-').toLowerCase();
  if (!normalized || normalized.length > MAX_TAG_LENGTH) {
    return null;
  }

  return normalized;
}

/**
 * Normalize and deduplicate a list of tag candidates case-insensitively
 * while preserving insertion order.
 */
export function normalizeTagList(inputs: readonly unknown[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];

  for (const item of inputs) {
    if (typeof item !== 'string' && typeof item !== 'number') {
      continue;
    }

    const normalized = normalizeTagName(String(item));
    if (!normalized || seen.has(normalized)) {
      continue;
    }

    seen.add(normalized);
    result.push(normalized);
  }

  return result;
}

function splitTagString(raw: string): string[] {
  if (raw.includes(',')) {
    return raw.split(',');
  }
  const trimmed = raw.trim();
  if (trimmed.includes(' ') && trimmed.includes('#')) {
    return trimmed.split(/\s+/);
  }
  return [trimmed];
}

/**
 * Extract normalized, deduplicated tags from parsed YAML frontmatter.
 * Supports arrays (`tags: [a, b]` or block `- a`), comma-delimited strings,
 * single string values, and legacy `tag` aliases while maintaining compatibility
 * with Obsidian Markdown frontmatter.
 */
export function extractTagsFromFrontmatter(frontmatter: Record<string, unknown>): string[] {
  const candidates: string[] = [];

  for (const key of ['tags', 'tag'] as const) {
    const value = frontmatter[key];
    if (Array.isArray(value)) {
      for (const entry of value) {
        if (typeof entry === 'string' || typeof entry === 'number') {
          candidates.push(String(entry));
        }
      }
    } else if (typeof value === 'string') {
      candidates.push(...splitTagString(value));
    }
  }

  return normalizeTagList(candidates);
}

/**
 * Return a shallow copy of `frontmatter` with `tags` set to normalized values,
 * or remove `tags`/`tag` cleanly when empty while preserving all unrelated fields.
 */
export function setTagsInFrontmatter(
  frontmatter: Record<string, unknown>,
  tags: readonly string[],
): Record<string, unknown> {
  const next: Record<string, unknown> = { ...frontmatter };
  delete next['tag'];

  const normalized = normalizeTagList(tags);
  if (normalized.length > 0) {
    next['tags'] = normalized;
  } else {
    delete next['tags'];
  }

  return next;
}
