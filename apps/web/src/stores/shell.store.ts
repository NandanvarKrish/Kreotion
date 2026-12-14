import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type ShellRoute =
  | { kind: 'home' }
  | { kind: 'inbox' }
  | { kind: 'page'; pageId: string };

export type SettingsTab =
  | 'appearance'
  | 'workspace'
  | 'vault'
  | 'shortcuts';

interface ShellState {
  activeWorkspaceId: string | null;
  sidebarCollapsed: boolean;
  mobileSidebarOpen: boolean;
  searchOpen: boolean;
  settingsOpen: boolean;
  settingsTab: SettingsTab;
  trashOpen: boolean;
  importOpen: boolean;
  activeRoute: ShellRoute;
  expandedPageIds: Record<string, boolean>;
  setActiveWorkspaceId: (workspaceId: string | null) => void;
  toggleSidebar: () => void;
  setSidebarCollapsed: (collapsed: boolean) => void;
  setMobileSidebarOpen: (open: boolean) => void;
  setSearchOpen: (open: boolean) => void;
  openSettings: (tab?: SettingsTab) => void;
  setSettingsOpen: (open: boolean) => void;
  setTrashOpen: (open: boolean) => void;
  setImportOpen: (open: boolean) => void;
  navigate: (route: ShellRoute) => void;
  togglePageExpanded: (pageId: string) => void;
  setPageExpanded: (pageId: string, expanded: boolean) => void;
}

export const useShellStore = create<ShellState>()(
  persist(
    (set) => ({
      activeWorkspaceId: null,
      sidebarCollapsed: false,
      mobileSidebarOpen: false,
      searchOpen: false,
      settingsOpen: false,
      settingsTab: 'appearance',
      trashOpen: false,
      importOpen: false,
      activeRoute: { kind: 'home' },
      expandedPageIds: {},
      setActiveWorkspaceId: (activeWorkspaceId) => {
        set({ activeWorkspaceId, activeRoute: { kind: 'home' } });
      },
      toggleSidebar: () => {
        set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed }));
      },
      setSidebarCollapsed: (sidebarCollapsed) => {
        set({ sidebarCollapsed });
      },
      setMobileSidebarOpen: (mobileSidebarOpen) => {
        set({ mobileSidebarOpen });
      },
      setSearchOpen: (searchOpen) => {
        set({ searchOpen });
      },
      openSettings: (tab = 'appearance') => {
        set({ settingsOpen: true, settingsTab: tab });
      },
      setSettingsOpen: (settingsOpen) => {
        set({ settingsOpen });
      },
      setTrashOpen: (trashOpen) => {
        set({ trashOpen });
      },
      setImportOpen: (importOpen) => {
        set({ importOpen });
      },
      navigate: (activeRoute) => {
        set({ activeRoute, mobileSidebarOpen: false });
      },
      togglePageExpanded: (pageId) => {
        set((s) => ({
          expandedPageIds: {
            ...s.expandedPageIds,
            [pageId]: !(s.expandedPageIds[pageId] ?? false),
          },
        }));
      },
      setPageExpanded: (pageId, expanded) => {
        set((s) => ({
          expandedPageIds: {
            ...s.expandedPageIds,
            [pageId]: expanded,
          },
        }));
      },
    }),
    {
      name: 'kreotion-shell-prefs',
      partialize: (state) => ({
        sidebarCollapsed: state.sidebarCollapsed,
      }),
    },
  ),
);
