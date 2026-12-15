import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

export function getGreeting(date: Date = new Date()): string {
  const hour = date.getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export function formatRelativeTime(isoDate: string): string {
  const parsed = new Date(isoDate);
  const ts = parsed.getTime();
  if (Number.isNaN(ts)) return '';
  const diffMs = Date.now() - ts;
  const diffMins = Math.max(0, Math.floor(diffMs / 60_000));
  if (diffMins < 1) return 'Just now';
  if (diffMins < 60) return `${String(diffMins)}m ago`;
  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return `${String(diffHours)}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 7) return `${String(diffDays)}d ago`;
  return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' }).format(
    parsed,
  );
}

/**
 * Format workspace + nested folder location context from a vault-relative file path.
 * E.g. `Pages/Engineering/Spec.md` in workspace `Core` -> `Core / Engineering`.
 */
export function formatPageLocation(filePath: string, workspaceName: string): string {
  const clean = filePath.replace(/^Pages\/?/, '');
  const parts = clean.split('/').filter(Boolean);
  if (parts.length <= 1) {
    return workspaceName;
  }
  const folderTrail = parts.slice(0, -1).join(' / ');
  return `${workspaceName} / ${folderTrail}`;
}
