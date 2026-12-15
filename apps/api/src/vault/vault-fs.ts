import { createHash, randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';

export async function ensureDir(dirPath: string): Promise<void> {
  await fs.mkdir(dirPath, { recursive: true });
}

export async function pathExists(targetPath: string): Promise<boolean> {
  try {
    await fs.access(targetPath);
    return true;
  } catch {
    return false;
  }
}

/**
 * Resolves a relative path inside `rootDir` and throws if it escapes `rootDir`.
 */
export function safeResolveInside(rootDir: string, ...segments: string[]): string {
  const resolvedRoot = path.resolve(rootDir);
  const resolvedTarget = path.resolve(resolvedRoot, ...segments);
  const relative = path.relative(resolvedRoot, resolvedTarget);
  if (relative.startsWith('..') || path.isAbsolute(relative)) {
    throw new Error('Invalid path: target escapes base directory');
  }
  return resolvedTarget;
}

/**
 * Atomic file write via temp sibling + rename so existing user files are never left half-written.
 */
export async function atomicWriteFile(
  targetPath: string,
  content: string | Uint8Array,
): Promise<void> {
  const parentDir = path.dirname(targetPath);
  await ensureDir(parentDir);
  const tempPath = path.join(
    parentDir,
    `.tmp-${path.basename(targetPath)}-${randomUUID()}`,
  );
  try {
    await fs.writeFile(tempPath, content);
    await fs.rename(tempPath, targetPath);
  } catch (err) {
    await fs.rm(tempPath, { force: true }).catch(() => undefined);
    throw err;
  }
}

export function sanitizeFsName(name: string, fallback = 'untitled'): string {
  const withoutControlChars = Array.from(name)
    .filter((ch) => ch.charCodeAt(0) >= 32)
    .join('');
  const cleaned = withoutControlChars
    .replace(/[<>:"/\\|?*]/g, '-')
    .replace(/\s+/g, ' ')
    .replace(/^\.+/, '')
    .trim()
    .slice(0, 80);
  return cleaned.length > 0 ? cleaned : fallback;
}

export async function allocateUniqueEntryName(
  parentDir: string,
  baseName: string,
  extension = '',
): Promise<string> {
  const safeBase = sanitizeFsName(baseName, 'untitled');
  let candidate = `${safeBase}${extension}`;
  let counter = 2;
  while (await pathExists(path.join(parentDir, candidate))) {
    candidate = `${safeBase}-${String(counter)}${extension}`;
    counter += 1;
  }
  return candidate;
}

export function sha256Hex(content: string | Uint8Array): string {
  return createHash('sha256').update(content).digest('hex');
}

export function slugifyText(input: string, fallback = 'item'): string {
  const slug = input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return slug || fallback;
}

export async function walkDirectoryFiles(
  rootDir: string,
  currentDir = rootDir,
): Promise<string[]> {
  if (!(await pathExists(currentDir))) return [];
  const entries = await fs.readdir(currentDir, { withFileTypes: true });
  const results: string[] = [];

  for (const entry of entries) {
    if (entry.name.startsWith('.')) {
      continue;
    }
    const fullPath = path.join(currentDir, entry.name);
    if (entry.isDirectory()) {
      const nested = await walkDirectoryFiles(rootDir, fullPath);
      results.push(...nested);
    } else if (entry.isFile()) {
      results.push(fullPath);
    }
  }
  return results;
}
