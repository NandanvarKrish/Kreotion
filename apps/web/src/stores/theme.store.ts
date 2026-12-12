import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { ThemePreference } from '@kreotion/shared';

interface ThemeState {
  preference: ThemePreference;
  resolvedTheme: 'light' | 'dark';
  setPreference: (preference: ThemePreference) => void;
  syncResolvedTheme: () => void;
}

function resolveTheme(preference: ThemePreference): 'light' | 'dark' {
  if (preference === 'system') {
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }
    return 'light';
  }
  return preference;
}

function applyThemeClass(resolved: 'light' | 'dark'): void {
  if (typeof document !== 'undefined') {
    document.documentElement.classList.toggle('dark', resolved === 'dark');
  }
}

export const useThemeStore = create<ThemeState>()(
  persist(
    (set, get) => ({
      preference: 'system',
      resolvedTheme: resolveTheme('system'),
      setPreference: (preference) => {
        const resolved = resolveTheme(preference);
        applyThemeClass(resolved);
        set({ preference, resolvedTheme: resolved });
      },
      syncResolvedTheme: () => {
        const resolved = resolveTheme(get().preference);
        applyThemeClass(resolved);
        set({ resolvedTheme: resolved });
      },
    }),
    {
      name: 'kreotion-theme',
      partialize: (state) => ({ preference: state.preference }),
      onRehydrateStorage: () => (state) => {
        if (state) {
          const resolved = resolveTheme(state.preference);
          applyThemeClass(resolved);
          state.resolvedTheme = resolved;
        }
      },
    },
  ),
);
