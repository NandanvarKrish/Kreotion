import type {
  PageNode,
  PageVisibility,
  RecentPageEntry,
  WorkspaceSummary,
} from '@kreotion/shared';
import type { ActiveEditorActions } from '@/stores/editor-actions.store';
import type { TimerMode } from '@/stores/productivity.store';
import type { ShellRoute } from '@/stores/shell.store';

export type CommandCategory =
  | 'Navigation'
  | 'Page'
  | 'Editor'
  | 'Productivity';

export interface CommandContext {
  activeWorkspace: WorkspaceSummary;
  workspaces: WorkspaceSummary[];
  activePages: PageNode[];
  favoritePages: PageNode[];
  recentVisitedPages: RecentPageEntry[];
  activeRoute: ShellRoute;
  lastActivePageId: string | null;
  editorActions: ActiveEditorActions | null;
  navigate: (route: ShellRoute) => void;
  switchWorkspace: (workspaceId: string) => void;
  createPage: (input?: {
    title?: string;
    parentId?: string | null;
    visibility?: PageVisibility;
  }) => Promise<unknown>;
  duplicatePage: (page: PageNode) => Promise<unknown>;
  toggleFavorite: (page: PageNode) => Promise<unknown>;
  openGlobalSearch: () => void;
  openTaskManager: () => void;
  openTimer: (mode: TimerMode) => void;
  openSettings: () => void;
}

export interface PaletteCommand {
  id: string;
  label: string;
  subtitle?: string;
  category: CommandCategory;
  keywords?: string[];
  shortcut?: string[];
  when?: (ctx: CommandContext) => boolean;
  execute: (ctx: CommandContext) => void | Promise<void>;
}

const CATEGORY_ORDER: readonly CommandCategory[] = [
  'Navigation',
  'Page',
  'Editor',
  'Productivity',
];

function resolveCurrentPage(ctx: CommandContext): PageNode | null {
  if (ctx.activeRoute.kind === 'page') {
    const activePageId = ctx.activeRoute.pageId;
    return ctx.activePages.find((p) => p.id === activePageId) ?? null;
  }
  return null;
}

function resolveLastOrCurrentPage(ctx: CommandContext): PageNode | null {
  const current = resolveCurrentPage(ctx);
  if (current) return current;
  if (ctx.lastActivePageId) {
    return ctx.activePages.find((p) => p.id === ctx.lastActivePageId) ?? null;
  }
  return null;
}

/**
 * Centralized command registry generating all available, context-valid
 * Navigation, Page, Editor, and Productivity commands.
 */
export function buildCommandRegistry(ctx: CommandContext): PaletteCommand[] {
  const candidates: PaletteCommand[] = [
    // =========================================================================
    // NAVIGATION COMMANDS
    // =========================================================================
    {
      id: 'nav.open-dashboard',
      label: 'Open dashboard',
      subtitle: `${ctx.activeWorkspace.name} home overview`,
      category: 'Navigation',
      keywords: ['home', 'overview', 'dashboard'],
      execute: (c) => {
        c.navigate({ kind: 'home' });
      },
    },
    {
      id: 'nav.open-inbox',
      label: 'Open inbox',
      subtitle: 'Activity and mentions',
      category: 'Navigation',
      keywords: ['inbox', 'notifications'],
      execute: (c) => {
        c.navigate({ kind: 'inbox' });
      },
    },
    {
      id: 'nav.open-settings',
      label: 'Open settings',
      subtitle: 'Appearance, workspace, vault, and shortcuts',
      category: 'Navigation',
      keywords: ['preferences', 'theme', 'vault'],
      execute: (c) => {
        c.openSettings();
      },
    },
    {
      id: 'nav.open-recent',
      label: 'Open recent pages',
      subtitle:
        ctx.recentVisitedPages[0] !== undefined
          ? `Jump to latest: ${ctx.recentVisitedPages[0].title}`
          : 'No recent visits yet',
      category: 'Navigation',
      keywords: ['recent', 'history', 'visited'],
      when: (c) => c.recentVisitedPages.length > 0,
      execute: (c) => {
        const latest = c.recentVisitedPages[0];
        if (latest) {
          c.navigate({ kind: 'page', pageId: latest.pageId });
        }
      },
    },
    {
      id: 'nav.open-favorites',
      label: 'Open favorites',
      subtitle:
        ctx.favoritePages[0] !== undefined
          ? `Jump to favorite: ${ctx.favoritePages[0].title}`
          : 'Starred pages',
      category: 'Navigation',
      keywords: ['favorites', 'starred', 'bookmarks'],
      when: (c) => c.favoritePages.length > 0,
      execute: (c) => {
        const firstFav = c.favoritePages[0];
        if (firstFav) {
          c.navigate({ kind: 'page', pageId: firstFav.id });
        }
      },
    },

    // =========================================================================
    // PAGE ACTIONS
    // =========================================================================
    {
      id: 'page.create',
      label: 'Create a new page',
      subtitle: `Add page to ${ctx.activeWorkspace.name}`,
      category: 'Page',
      keywords: ['new', 'add', 'document', 'note'],
      execute: async (c) => {
        await c.createPage({ visibility: 'workspace' });
      },
    },
    {
      id: 'page.create-folder',
      label: 'Create a new folder',
      subtitle: 'Create nested sub-page folder under the current page',
      category: 'Page',
      keywords: ['subpage', 'folder', 'nested', 'child'],
      when: (c) => resolveCurrentPage(c) !== null,
      execute: async (c) => {
        const current = resolveCurrentPage(c);
        if (!current) return;
        await c.createPage({
          parentId: current.id,
          visibility: current.visibility,
        });
      },
    },
    {
      id: 'page.open-current',
      label: 'Open the current page',
      subtitle:
        resolveLastOrCurrentPage(ctx) !== null
          ? `Focus ${resolveLastOrCurrentPage(ctx)?.title ?? ''}`
          : 'Active document',
      category: 'Page',
      keywords: ['current', 'focus', 'resume', 'active'],
      when: (c) => resolveLastOrCurrentPage(c) !== null,
      execute: (c) => {
        const target = resolveLastOrCurrentPage(c);
        if (!target) return;
        if (c.activeRoute.kind === 'page' && c.activeRoute.pageId === target.id) {
          c.editorActions?.focusEditor();
        } else {
          c.navigate({ kind: 'page', pageId: target.id });
        }
      },
    },
    {
      id: 'page.return-dashboard',
      label: 'Return to dashboard',
      subtitle: 'Exit current view to workspace Home',
      category: 'Page',
      keywords: ['home', 'back', 'dashboard'],
      when: (c) => c.activeRoute.kind !== 'home',
      execute: (c) => {
        c.navigate({ kind: 'home' });
      },
    },
    {
      id: 'page.toggle-favorite',
      label:
        resolveCurrentPage(ctx)?.isFavorite === true
          ? 'Remove current page from favorites'
          : 'Add current page to favorites',
      subtitle: resolveCurrentPage(ctx)?.title ?? '',
      category: 'Page',
      keywords: ['star', 'favorite'],
      when: (c) => resolveCurrentPage(c) !== null,
      execute: async (c) => {
        const current = resolveCurrentPage(c);
        if (current) await c.toggleFavorite(current);
      },
    },
    {
      id: 'page.duplicate',
      label: 'Duplicate current page',
      subtitle: resolveCurrentPage(ctx)?.title ?? '',
      category: 'Page',
      keywords: ['copy', 'clone'],
      when: (c) => resolveCurrentPage(c) !== null,
      execute: async (c) => {
        const current = resolveCurrentPage(c);
        if (current) await c.duplicatePage(current);
      },
    },

    // =========================================================================
    // EDITOR ACTIONS (ONLY WHEN EDITOR CONTEXT IS MOUNTED & EDITABLE)
    // =========================================================================
    {
      id: 'editor.insert-heading',
      label: 'Insert heading',
      subtitle: 'Convert block or insert section heading',
      category: 'Editor',
      keywords: ['h1', 'h2', 'title', 'section'],
      when: (c) => c.editorActions !== null,
      execute: (c) => {
        c.editorActions?.insertHeading();
      },
    },
    {
      id: 'editor.insert-code-block',
      label: 'Insert code block',
      subtitle: 'Syntax-highlighted fenced code block',
      category: 'Editor',
      keywords: ['code', 'snippet', 'fenced', 'syntax'],
      when: (c) => c.editorActions !== null,
      execute: (c) => {
        c.editorActions?.insertCodeBlock();
      },
    },
    {
      id: 'editor.insert-checklist',
      label: 'Insert checklist',
      subtitle: 'Interactive task list with checkboxes',
      category: 'Editor',
      keywords: ['todo', 'task', 'checkbox', 'list'],
      when: (c) => c.editorActions !== null,
      execute: (c) => {
        c.editorActions?.insertChecklist();
      },
    },
    {
      id: 'editor.insert-table',
      label: 'Insert table',
      subtitle: 'Structured 3x3 Markdown table',
      category: 'Editor',
      keywords: ['grid', 'columns', 'rows', 'table'],
      when: (c) => c.editorActions !== null,
      execute: (c) => {
        c.editorActions?.insertTable();
      },
    },
    {
      id: 'editor.insert-hyperlink',
      label: 'Insert hyperlink',
      subtitle: 'Link selected text or insert external URL',
      category: 'Editor',
      keywords: ['link', 'url', 'anchor', 'href'],
      shortcut: ['⌘', '⇧', 'K'],
      when: (c) => c.editorActions !== null,
      execute: (c) => {
        c.editorActions?.openHyperlinkDialog();
      },
    },

    // =========================================================================
    // PRODUCTIVITY COMMANDS
    // =========================================================================
    {
      id: 'productivity.global-search',
      label: 'Open Global Search',
      subtitle: 'Search filenames, Markdown content, code blocks, and tags',
      category: 'Productivity',
      keywords: ['find', 'search', 'fts', 'content'],
      shortcut: ['⌘', '⇧', 'F'],
      execute: (c) => {
        c.openGlobalSearch();
      },
    },
    {
      id: 'productivity.task-manager',
      label: 'Open task manager',
      subtitle: 'View, add, and check off Markdown checklist tasks',
      category: 'Productivity',
      keywords: ['tasks', 'todo', 'checklist', 'project'],
      execute: (c) => {
        c.openTaskManager();
      },
    },
    {
      id: 'productivity.focus-timer',
      label: 'Open Focus Timer',
      subtitle: 'Configurable deep-work countdown timer',
      category: 'Productivity',
      keywords: ['focus', 'timer', 'countdown', 'deep work'],
      execute: (c) => {
        c.openTimer('focus');
      },
    },
    {
      id: 'productivity.pomodoro-timer',
      label: 'Open Pomodoro Timer',
      subtitle: '25m work / 5m break cycle timer',
      category: 'Productivity',
      keywords: ['pomodoro', 'intervals', 'break', 'cycles'],
      execute: (c) => {
        c.openTimer('pomodoro');
      },
    },
  ];

  // Dynamic Navigation: workspaces
  for (const ws of ctx.workspaces) {
    candidates.push({
      id: `nav.open-workspace.${ws.id}`,
      label: `Open workspace: ${ws.name}`,
      subtitle:
        ws.id === ctx.activeWorkspace.id ? 'Current active workspace' : ws.description || 'Switch workspace',
      category: 'Navigation',
      keywords: ['workspace', 'switch', ws.name.toLowerCase()],
      when: (c) => ws.id !== c.activeWorkspace.id,
      execute: (c) => {
        c.switchWorkspace(ws.id);
      },
    });
  }

  // Dynamic Navigation: workspace pages (up to 150 active pages cleanly ordered)
  for (const page of ctx.activePages.slice(0, 150)) {
    const labelParts = [page.visibility === 'shared' ? 'Shared' : 'Workspace'];
    if (page.isFavorite) labelParts.push('Favorite');
    candidates.push({
      id: `nav.open-page.${page.id}`,
      label: `Open page: ${page.title}`,
      subtitle: labelParts.join(' · '),
      category: 'Navigation',
      keywords: ['page', 'note', page.title.toLowerCase(), ...(page.tags ?? [])],
      execute: (c) => {
        c.navigate({ kind: 'page', pageId: page.id });
      },
    });
  }

  return candidates.filter((cmd) => (cmd.when ? cmd.when(ctx) : true));
}

export function filterPaletteCommands(
  commands: readonly PaletteCommand[],
  rawQuery: string,
): PaletteCommand[] {
  const query = rawQuery.trim().toLowerCase();
  if (!query) {
    return [...commands];
  }

  const terms = query.split(/\s+/).filter(Boolean);
  const scored: Array<{ cmd: PaletteCommand; rank: number }> = [];

  for (const cmd of commands) {
    const labelLower = cmd.label.toLowerCase();
    const haystack = [
      labelLower,
      cmd.category.toLowerCase(),
      cmd.subtitle?.toLowerCase() ?? '',
      ...(cmd.keywords ?? []).map((k) => k.toLowerCase()),
    ].join(' ');

    if (!terms.every((t) => haystack.includes(t))) {
      continue;
    }

    let rank = 3;
    if (labelLower.startsWith(query)) rank = 0;
    else if (labelLower.includes(query)) rank = 1;
    else if (terms.every((t) => labelLower.includes(t))) rank = 2;

    scored.push({ cmd, rank });
  }

  scored.sort((a, b) => a.rank - b.rank);
  return scored.map((s) => s.cmd);
}

export function groupCommandsByCategory(
  commands: readonly PaletteCommand[],
): Array<{ category: CommandCategory; commands: PaletteCommand[] }> {
  const byCategory = new Map<CommandCategory, PaletteCommand[]>();
  for (const cat of CATEGORY_ORDER) {
    byCategory.set(cat, []);
  }
  for (const cmd of commands) {
    byCategory.get(cmd.category)?.push(cmd);
  }
  return CATEGORY_ORDER.map((category) => ({
    category,
    commands: byCategory.get(category) ?? [],
  })).filter((g) => g.commands.length > 0);
}

export async function executeCommandById(
  commands: readonly PaletteCommand[],
  commandId: string,
  ctx: CommandContext,
): Promise<boolean> {
  const target = commands.find((cmd) => cmd.id === commandId);
  if (!target) return false;
  if (target.when && !target.when(ctx)) return false;
  await target.execute(ctx);
  return true;
}
