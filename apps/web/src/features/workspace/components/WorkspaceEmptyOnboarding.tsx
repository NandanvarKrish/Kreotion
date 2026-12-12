import * as React from 'react';
import { Building2, Loader2 } from 'lucide-react';
import type { CreateWorkspaceInput } from '@kreotion/shared';
import { KreotionLogo } from '@/components/common/KreotionLogo';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

const WORKSPACE_ICONS = ['K', '⚡', '🚀', '🧭', '📚', '🛠️'];

interface WorkspaceEmptyOnboardingProps {
  isCreating: boolean;
  onCreateWorkspace: (input: CreateWorkspaceInput) => Promise<unknown>;
}

export function WorkspaceEmptyOnboarding({
  isCreating,
  onCreateWorkspace,
}: WorkspaceEmptyOnboardingProps) {
  const [name, setName] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [icon, setIcon] = React.useState<string>('K');
  const [error, setError] = React.useState<string | null>(null);

  const handleSubmit = async (e: React.SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!name.trim()) return;
    setError(null);
    try {
      await onCreateWorkspace({
        name: name.trim(),
        description: description.trim(),
        icon,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create workspace');
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-6">
      <Card className="w-full max-w-md">
        <CardHeader className="space-y-2">
          <div className="flex items-center gap-2">
            <KreotionLogo />
            <span className="text-sm font-semibold tracking-tight">KREOTION</span>
          </div>
          <CardTitle className="flex items-center gap-2 text-lg">
            <Building2 className="h-4 w-4 text-accent" />
            Create your first workspace
          </CardTitle>
          <CardDescription>
            Initialize a workspace persisted in Supabase PostgreSQL to organize your pages
            and blocks.
          </CardDescription>
        </CardHeader>

        <CardContent>
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            <div>
              <span className="mb-1.5 block text-xs font-medium text-foreground">
                Workspace icon
              </span>
              <div className="flex flex-wrap gap-1.5">
                {WORKSPACE_ICONS.map((choice) => (
                  <button
                    key={choice}
                    type="button"
                    onClick={() => {
                      setIcon(choice);
                    }}
                    className={cn(
                      'flex h-8 w-8 items-center justify-center rounded-md border text-sm font-semibold transition-colors',
                      icon === choice
                        ? 'border-accent bg-accent/10 text-foreground ring-1 ring-accent'
                        : 'border-border bg-surface text-muted-foreground hover:text-foreground',
                    )}
                  >
                    {choice}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label
                htmlFor="first-workspace-name"
                className="mb-1.5 block text-xs font-medium text-foreground"
              >
                Workspace name
              </label>
              <Input
                id="first-workspace-name"
                placeholder="e.g. Acme Product"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                }}
                required
                autoFocus
              />
            </div>

            <div>
              <label
                htmlFor="first-workspace-description"
                className="mb-1.5 block text-xs font-medium text-foreground"
              >
                Description <span className="text-muted-foreground">(optional)</span>
              </label>
              <Input
                id="first-workspace-description"
                placeholder="Team knowledge base, specs, and project tracker"
                value={description}
                onChange={(e) => {
                  setDescription(e.target.value);
                }}
                maxLength={500}
              />
            </div>

            {error && <p className="text-xs text-destructive">{error}</p>}

            <Button type="submit" className="w-full" disabled={isCreating || !name.trim()}>
              {isCreating && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Create workspace
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
