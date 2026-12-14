import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type ShellRoute =
  | { kind: 'home' }
  | { kind: 'inbox' }
  | { kind: 'tasks' }
  | { kind: 'page'; pageId: string };

export type TasksTab = 'all' | 'today' | 'upcoming' | 'completed';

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
  commandPaletteOpen: boolean;
  tasksTab: TasksTab;
  settingsOpen: boolean;
  settingsTab: SettingsTab;
  trashOpen: boolean;
  importOpen: boolean;
  activeRoute: ShellRoute;
  lastActivePageId: string | null;
  expandedPageIds: Record<string, boolean>;
  selectedTags: string[];
  setActiveWorkspaceId: (workspaceId: string | null) => void;
  openPageInWorkspace: (workspaceId: string, pageId: string) => void;
  toggleSidebar: () => void;
  setSidebarCollapsed: (collapsed: boolean) => void;
  setMobileSidebarOpen: (open: boolean) => void;
  setSearchOpen: (open: boolean) => void;
  setCommandPaletteOpen: (open: boolean) => void;
  setTasksTab: (tab: TasksTab) => void;
  openTasksView: (tab?: TasksTab) => void;
  openSettings: (tab?: SettingsTab) => void;
  setSettingsOpen: (open: boolean) => void;
  setTrashOpen: (open: boolean) => void;
  setImportOpen: (open: boolean) => void;
  navigate: (route: ShellRoute) => void;
  togglePageExpanded: (pageId: string) => void;
  setPageExpanded: (pageId: string, expanded: boolean) => void;
  toggleSelectedTag: (tag: string) => void;
  setSelectedTags: (tags: string[]) => void;
  clearSelectedTags: () => void;
}

export const useShellStore = create<ShellState>()(
  persist(
    (set) => ({
      activeWorkspaceId: null,
      sidebarCollapsed: false,
      mobileSidebarOpen: false,
      searchOpen: false,
      commandPaletteOpen: false,
      tasksTab: 'all',
      settingsOpen: false,
      settingsTab: 'appearance',
      trashOpen: false,
      importOpen: false,
      activeRoute: { kind: 'home' },
      lastActivePageId: null,
      expandedPageIds: {},
      selectedTags: [],
      setActiveWorkspaceId: (activeWorkspaceId) => {
        set({
          activeWorkspaceId,
          activeRoute: { kind: 'home' },
          lastActivePageId: null,
          selectedTags: [],
        });
      },
      openPageInWorkspace: (workspaceId, pageId) => {
        set((s) => ({
          activeWorkspaceId: workspaceId,
          activeRoute: { kind: 'page', pageId },
          lastActivePageId: pageId,
          mobileSidebarOpen: false,
          ...(s.activeWorkspaceId !== workspaceId ? { selectedTags: [] } : {}),
        }));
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
      setCommandPaletteOpen: (commandPaletteOpen) => {
        set({ commandPaletteOpen });
      },
      setTasksTab: (tasksTab) => {
        set({ tasksTab });
      },
      openTasksView: (tab) => {
        set((s) => ({
          activeRoute: { kind: 'tasks' },
          tasksTab: tab ?? s.tasksTab,
          mobileSidebarOpen: false,
        }));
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
        set((s) => ({
          activeRoute,
          lastActivePageId:
            activeRoute.kind === 'page' ? activeRoute.pageId : s.lastActivePageId,
          mobileSidebarOpen: false,
        }));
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
      toggleSelectedTag: (tag) => {
        set((s) => ({
          selectedTags: s.selectedTags.includes(tag)
            ? s.selectedTags.filter((t) => t !== tag)
            : [...s.selectedTags, tag],
        }));
      },
      setSelectedTags: (selectedTags) => {
        set({ selectedTags });
      },
      clearSelectedTags: () => {
        set({ selectedTags: [] });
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
