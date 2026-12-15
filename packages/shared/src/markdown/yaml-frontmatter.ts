export interface ParsedFrontmatter {
  data: Record<string, unknown>;
  body: string;
  hasFrontmatter: boolean;
  error?: string;
}

function unquoteYamlString(raw: string): string {
  const trimmed = raw.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    if (trimmed.startsWith('"')) {
      try {
        return JSON.parse(trimmed) as string;
      } catch {
        return trimmed.slice(1, -1);
      }
    }
    return trimmed.slice(1, -1).replace(/''/g, "'");
  }
  return trimmed;
}

function splitYamlInlineList(inner: string): string[] {
  const parts: string[] = [];
  let current = '';
  let quote: '"' | "'" | null = null;
  for (let i = 0; i < inner.length; i += 1) {
    const ch = inner[i] ?? '';
    if (quote) {
      if (ch === '\\' && quote === '"' && i + 1 < inner.length) {
        current += ch + (inner[i + 1] ?? '');
        i += 1;
        continue;
      }
      if (ch === quote) {
        quote = null;
      }
      current += ch;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      current += ch;
      continue;
    }
    if (ch === ',') {
      parts.push(current);
      current = '';
      continue;
    }
    current += ch;
  }
  parts.push(current);
  return parts;
}

function parseYamlScalar(raw: string): unknown {
  const trimmed = raw.trim();
  if (trimmed === '' || trimmed === 'null' || trimmed === '~') return null;
  if (trimmed === 'true') return true;
  if (trimmed === 'false') return false;
  if (/^-?\d+(\.\d+)?$/.test(trimmed)) return Number(trimmed);
  if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
    const inner = trimmed.slice(1, -1).trim();
    if (!inner) return [];
    return splitYamlInlineList(inner).map((item) => parseYamlScalar(item));
  }
  return unquoteYamlString(trimmed);
}

/**
 * Parses YAML frontmatter delimited by `---` at the start of a Markdown document.
 * Tolerates corrupted lines cleanly and returns the Markdown body intact.
 */
export function parseYamlFrontmatter(markdown: string): ParsedFrontmatter {
  const normalized = markdown.replace(/\r\n/g, '\n');
  if (!normalized.startsWith('---\n') && normalized !== '---') {
    return { data: {}, body: normalized, hasFrontmatter: false };
  }

  const lines = normalized.split('\n');
  let closingIndex = -1;
  for (let i = 1; i < lines.length; i += 1) {
    if (lines[i]?.trim() === '---') {
      closingIndex = i;
      break;
    }
  }

  if (closingIndex === -1) {
    return {
      data: {},
      body: normalized,
      hasFrontmatter: false,
      error: 'Unterminated YAML frontmatter delimiter',
    };
  }

  const frontmatterLines = lines.slice(1, closingIndex);
  const body = lines
    .slice(closingIndex + 1)
    .join('\n')
    .replace(/^\n/, '');

  const data: Record<string, unknown> = {};
  let currentBlockKey: string | null = null;

  for (const rawLine of frontmatterLines) {
    const line = rawLine.trimEnd();
    if (!line.trim() || line.trim().startsWith('#')) {
      continue;
    }

    const listMatch = line.match(/^\s*-\s+(.*)$/);
    if (listMatch && currentBlockKey) {
      const existing = data[currentBlockKey];
      const arr = Array.isArray(existing) ? existing : [];
      arr.push(parseYamlScalar(listMatch[1] ?? ''));
      data[currentBlockKey] = arr;
      continue;
    }

    // Preserve indented child properties under an empty parent key as a nested object
    if (/^\s+/.test(line) && currentBlockKey) {
      const colonIdx = line.indexOf(':');
      if (colonIdx > 0) {
        const nestedKey = line.slice(0, colonIdx).trim();
        const nestedRest = line.slice(colonIdx + 1).trim();
        if (nestedKey) {
          const existingParent = data[currentBlockKey];
          const nestedObj =
            existingParent &&
            typeof existingParent === 'object' &&
            !Array.isArray(existingParent)
              ? (existingParent as Record<string, unknown>)
              : {};
          nestedObj[nestedKey] = nestedRest === '' ? null : parseYamlScalar(nestedRest);
          data[currentBlockKey] = nestedObj;
          continue;
        }
      }
    }

    currentBlockKey = null;
    const colonIdx = line.indexOf(':');
    if (colonIdx <= 0) {
      continue;
    }

    const key = line.slice(0, colonIdx).trim();
    const rest = line.slice(colonIdx + 1).trim();
    if (!key) continue;

    if (rest === '') {
      data[key] = [];
      currentBlockKey = key;
    } else {
      data[key] = parseYamlScalar(rest);
    }
  }

  return { data, body, hasFrontmatter: true };
}

function serializeYamlValue(value: unknown): string {
  if (value === null || value === undefined) return 'null';
  if (typeof value === 'boolean' || typeof value === 'number') return String(value);
  if (typeof value === 'string') {
    if (
      value === '' ||
      /^[-!#&*|>%@`]|[:\n\r"'{}[\],]|^\s|\s$|^(true|false|null|~|-?\d+(\.\d+)?)$/i.test(
        value,
      )
    ) {
      return JSON.stringify(value);
    }
    return value;
  }
  return JSON.stringify(value);
}

/**
 * Serializes metadata and Markdown body into a standard YAML-frontmatter Markdown document.
 */
export function stringifyYamlFrontmatter(
  data: Record<string, unknown>,
  body: string,
): string {
  const lines: string[] = ['---'];
  for (const [key, value] of Object.entries(data)) {
    if (value === undefined) continue;
    if (Array.isArray(value)) {
      if (value.length === 0) {
        lines.push(`${key}: []`);
      } else {
        lines.push(`${key}:`);
        for (const item of value) {
          lines.push(`  - ${serializeYamlValue(item)}`);
        }
      }
      continue;
    }
    lines.push(`${key}: ${serializeYamlValue(value)}`);
  }
  lines.push('---', '');

  const cleanBody = body.replace(/\r\n/g, '\n');
  return `${lines.join('\n')}${cleanBody}`;
}
