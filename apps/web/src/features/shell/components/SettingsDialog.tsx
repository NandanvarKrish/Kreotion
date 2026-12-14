import {
  Building2,
  Check,
  HardDrive,
  Keyboard,
  Monitor,
  Moon,
  Palette,
  Sun,
} from 'lucide-react';
import type {
  ObsidianImportRequest,
  ObsidianImportResult,
  ThemePreference,
  UpdateWorkspaceInput,
  VaultInfo,
  WorkspaceExportResult,
  WorkspaceSummary,
} from '@kreotion/shared';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog';
import { Kbd } from '@/components/ui/kbd';
import { Separator } from '@/components/ui/separator';
import { KreotionLogo } from '@/components/common/KreotionLogo';
import { VaultSettingsPanel } from '@/features/workspace/components/VaultSettingsPanel';
import { WorkspaceSettingsPanel } from '@/features/workspace/components/WorkspaceSettingsPanel';
import { useShellStore } from '@/stores/shell.store';
import { useThemeStore } from '@/stores/theme.store';
import { cn } from '@/lib/utils';

const THEME_OPTIONS: Array<{
  value: ThemePreference;
  label: string;
  description: string;
  icon: typeof Sun;
}> = [
  {
    value: 'light',
    label: 'Light',
    description: 'Crisp warm paper surface for daylight focus',
    icon: Sun,
  },
  {
    value: 'dark',
    label: 'Dark',
    description: 'Low-glare charcoal slate for late sessions',
    icon: Moon,
  },
  {
    value: 'system',
    label: 'System',
    description: 'Automatically matches your OS appearance',
    icon: Monitor,
  },
];

const SHORTCUTS = [
  { label: 'Command Palette', keys: ['⌘', 'K'] },
  { label: 'Global Search', keys: ['⌘', '⇧', 'F'] },
  { label: 'Insert / Edit Hyperlink', keys: ['⌘', '⇧', 'K'] },
  { label: 'Toggle sidebar', keys: ['⌘', '\\'] },
  { label: 'Navigate palette & search results', keys: ['↑', '↓'] },
  { label: 'Close dialog or menu', keys: ['Esc'] },
];

interface SettingsDialogProps {
  activeWorkspace: WorkspaceSummary;
  vaultInfo?: VaultInfo | null;
  isUpdatingWorkspace?: boolean;
  isDeletingWorkspace?: boolean;
  isSwitchingVault?: boolean;
  isImportingObsidian?: boolean;
  isExportingMarkdown?: boolean;
  onUpdateWorkspace?: (
    workspaceId: string,
    input: UpdateWorkspaceInput,
  ) => Promise<unknown>;
  onDeleteWorkspace?: (workspaceId: string) => Promise<unknown>;
  onSwitchVault?: (vaultPath: string) => Promise<VaultInfo>;
  onImportObsidian?: (input: ObsidianImportRequest) => Promise<ObsidianImportResult>;
  onExportMarkdown?: (
    workspaceId: string,
    targetPath: string,
  ) => Promise<WorkspaceExportResult>;
}

export function SettingsDialog({
  activeWorkspace,
  vaultInfo = null,
  isUpdatingWorkspace = false,
  isDeletingWorkspace = false,
  isSwitchingVault = false,
  isImportingObsidian = false,
  isExportingMarkdown = false,
  onUpdateWorkspace = async () => Promise.resolve(),
  onDeleteWorkspace = async () => Promise.resolve(),
  onSwitchVault = async (vaultPath) =>
    Promise.resolve({
      vaultRoot: vaultPath,
      configPath: '',
      indexDbPath: '',
      activeWorkspaceId: null,
      workspaceCount: 0,
      warnings: [],
    }),
  onImportObsidian = async () =>
    Promise.reject(new Error('Vault service unavailable')),
  onExportMarkdown = async () =>
    Promise.reject(new Error('Vault service unavailable')),
}: SettingsDialogProps) {
  const settingsOpen = useShellStore((s) => s.settingsOpen);
  const settingsTab = useShellStore((s) => s.settingsTab);
  const setSettingsOpen = useShellStore((s) => s.setSettingsOpen);
  const openSettings = useShellStore((s) => s.openSettings);
  const preference = useThemeStore((s) => s.preference);
  const setPreference = useThemeStore((s) => s.setPreference);

  const navItems: Array<{
    id: typeof settingsTab;
    label: string;
    icon: typeof Palette;
  }> = [
    { id: 'appearance', label: 'Appearance', icon: Palette },
    { id: 'workspace', label: 'Workspace', icon: Building2 },
    { id: 'vault', label: 'Local Vault', icon: HardDrive },
    { id: 'shortcuts', label: 'Shortcuts', icon: Keyboard },
  ];

  return (
    <Dialog open={settingsOpen} onOpenChange={setSettingsOpen}>
      <DialogContent className="max-w-3xl overflow-hidden p-0">
        <DialogTitle className="sr-only">Workspace Settings</DialogTitle>
        <DialogDescription className="sr-only">
          Manage appearance, workspace settings, and shortcuts
        </DialogDescription>

        <div className="flex max-h-[82vh] min-h-[460px] flex-col sm:flex-row">
          {/* Left Settings Nav */}
          <nav
            aria-label="Settings sections"
            className="flex shrink-0 flex-row gap-1 overflow-x-auto border-b border-border bg-sidebar p-3 sm:w-48 sm:flex-col sm:border-r sm:border-b-0"
          >
            <div className="hidden items-center gap-2 px-2 pb-2 text-[11px] font-semibold uppercase tracking-wider text-sidebar-muted sm:flex">
              <KreotionLogo size="sm" />
              <span>KREOTION</span>
            </div>
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = settingsTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    openSettings(item.id);
                  }}
                  className={cn(
                    'flex shrink-0 items-center gap-2 rounded-md px-2.5 py-1.5 text-[13px] font-medium transition-colors',
                    isActive
                      ? 'bg-sidebar-active text-foreground'
                      : 'text-sidebar-foreground hover:bg-sidebar-hover hover:text-foreground',
                  )}
                >
                  <Icon className="h-3.5 w-3.5 text-sidebar-muted" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Settings Content */}
          <div className="flex-1 overflow-y-auto p-6">
            {settingsTab === 'appearance' && (
              <div className="space-y-5">
                <div>
                  <h3 className="text-base font-semibold text-foreground">Appearance</h3>
                  <p className="mt-1 text-[13px] text-muted-foreground">
                    Choose how KREOTION looks across your workspace. Preferences persist
                    automatically.
                  </p>
                </div>
                <Separator />
                <div className="grid gap-3 sm:grid-cols-3">
                  {THEME_OPTIONS.map((opt) => {
                    const Icon = opt.icon;
                    const active = preference === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => {
                          setPreference(opt.value);
                        }}
                        className={cn(
                          'flex flex-col items-start rounded-lg border p-3.5 text-left transition-all',
                          active
                            ? 'border-accent bg-accent/5 ring-1 ring-accent'
                            : 'border-border bg-card hover:bg-surface-hover',
                        )}
                      >
                        <div className="flex w-full items-center justify-between">
                          <Icon
                            className={cn(
                              'h-4 w-4',
                              active ? 'text-accent' : 'text-muted-foreground',
                            )}
                          />
                          {active && <Check className="h-3.5 w-3.5 text-accent" />}
                        </div>
                        <span className="mt-3 text-[13px] font-semibold text-foreground">
                          {opt.label}
                        </span>
                        <span className="mt-1 text-[11px] leading-snug text-muted-foreground">
                          {opt.description}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {settingsTab === 'workspace' && (
              <WorkspaceSettingsPanel
                workspace={activeWorkspace}
                isUpdating={isUpdatingWorkspace}
                isDeleting={isDeletingWorkspace}
                onUpdateWorkspace={onUpdateWorkspace}
                onDeleteWorkspace={onDeleteWorkspace}
                onWorkspaceDeleted={() => {
                  setSettingsOpen(false);
                }}
              />
            )}

            {settingsTab === 'vault' && (
              <VaultSettingsPanel
                vaultInfo={vaultInfo}
                activeWorkspace={activeWorkspace}
                isSwitchingVault={isSwitchingVault}
                isImportingObsidian={isImportingObsidian}
                isExportingMarkdown={isExportingMarkdown}
                onSwitchVault={onSwitchVault}
                onImportObsidian={onImportObsidian}
                onExportMarkdown={onExportMarkdown}
              />
            )}

            {settingsTab === 'shortcuts' && (
              <div className="space-y-5">
                <div>
                  <h3 className="text-base font-semibold text-foreground">
                    Keyboard shortcuts
                  </h3>
                  <p className="mt-1 text-[13px] text-muted-foreground">
                    Navigate KREOTION without leaving your keyboard.
                  </p>
                </div>
                <Separator />
                <div className="space-y-2.5">
                  {SHORTCUTS.map((shortcut) => (
                    <div
                      key={shortcut.label}
                      className="flex items-center justify-between rounded-md border border-border-subtle bg-surface px-3 py-2 text-[13px]"
                    >
                      <span className="text-foreground">{shortcut.label}</span>
                      <div className="flex items-center gap-1">
                        {shortcut.keys.map((key) => (
                          <Kbd key={key}>{key}</Kbd>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
