import type * as React from 'react';
import { cn } from '@/lib/utils';

export function Kbd({ className, children, ...props }: React.HTMLAttributes<HTMLElement>) {
  return (
    <kbd
      className={cn(
        'inline-flex h-5 min-w-5 items-center justify-center rounded border border-border bg-surface px-1.5 font-mono text-[10px] font-medium text-muted-foreground shadow-subtle',
        className,
      )}
      {...props}
    >
      {children}
    </kbd>
  );
}
