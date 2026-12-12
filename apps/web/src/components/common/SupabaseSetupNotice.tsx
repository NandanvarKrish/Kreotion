import { Database } from 'lucide-react';
import { KreotionLogo } from '@/components/common/KreotionLogo';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';

export function SupabaseSetupNotice() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-6">
      <Card className="w-full max-w-md">
        <CardHeader>
          <div className="mb-2 flex items-center gap-2.5">
            <KreotionLogo />
            <span className="text-sm font-semibold tracking-tight">KREOTION</span>
          </div>
          <CardTitle className="flex items-center gap-2 text-base">
            <Database className="h-4 w-4 text-accent" />
            Supabase configuration required
          </CardTitle>
          <CardDescription>
            KREOTION requires an active Supabase connection. No mock or hardcoded data is
            used.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 text-xs text-muted-foreground">
          <p>
            Configure{' '}
            <code className="rounded bg-surface px-1 py-0.5 font-mono">
              VITE_SUPABASE_URL
            </code>{' '}
            and{' '}
            <code className="rounded bg-surface px-1 py-0.5 font-mono">
              VITE_SUPABASE_PUBLISHABLE_KEY
            </code>{' '}
            in{' '}
            <code className="rounded bg-surface px-1 py-0.5 font-mono">apps/web/.env</code>{' '}
            and apply the migrations in{' '}
            <code className="rounded bg-surface px-1 py-0.5 font-mono">
              supabase/migrations/
            </code>
            .
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
