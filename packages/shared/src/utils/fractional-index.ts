/**
 * Deterministic ASCII code-unit fractional indexing for block & page ordering.
 * Uses base-62 digits so keys sort identically under SQL `ORDER BY order_key ASC`
 * and JS code-unit comparison (`a < b`). Do NOT use `localeCompare` on order keys.
 */

const DIGITS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
const BASE = DIGITS.length;
const MID_INDEX = Math.floor(BASE / 2);

function charIndex(ch: string | undefined): number {
  if (!ch) return 0;
  if (ch === '-') return -1;
  const idx = DIGITS.indexOf(ch);
  return idx === -1 ? 0 : idx;
}

/**
 * Generates an order key strictly between `prev` and `next` (`prev < key < next`).
 * Passing `null` for `prev` inserts before `next`; passing `null` for `next` appends.
 */
export function generateOrderKeyBetween(
  prev: string | null,
  next: string | null,
): string {
  const a = prev ?? '';
  const b = next ?? '';

  if (prev !== null && next !== null && a >= b) {
    throw new Error(`Invalid order key bounds: "${a}" >= "${b}"`);
  }

  let result = '';

  for (let i = 0; i <= 64; i += 1) {
    const lo = i < a.length ? charIndex(a[i]) : 0;
    const hi = next === null ? BASE : i < b.length ? charIndex(b[i]) : BASE;

    if (lo + 1 < hi) {
      const mid = Math.floor((lo + hi) / 2);
      result += DIGITS[mid] ?? 'V';
      return result;
    }

    // Need to dig deeper at position i
    if (i < a.length) {
      result += a[i] ?? '0';
    } else if (next === null) {
      result += DIGITS[MID_INDEX] ?? 'V';
      return result;
    } else if (hi <= 0) {
      // b[i] is at or below '0' (e.g. '0' or '-') — step below it with '-' (ASCII 45 < '0')
      if (hi === -1) {
        result += '-';
      } else {
        result += `-${DIGITS[MID_INDEX] ?? 'V'}`;
        return result;
      }
    } else {
      result += DIGITS[0] ?? '0';
    }
  }

  return `${a}${DIGITS[MID_INDEX] ?? 'V'}`;
}

export function compareOrderKeys(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function generateSequentialOrderKeys(count: number): string[] {
  const keys: string[] = [];
  let prev: string | null = null;
  for (let i = 0; i < count; i += 1) {
    const key = generateOrderKeyBetween(prev, null);
    keys.push(key);
    prev = key;
  }
  return keys;
}
