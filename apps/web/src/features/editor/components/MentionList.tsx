import * as React from 'react';
import { FileText, User } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface MentionCandidate {
  id: string;
  label: string;
  subtitle: string;
  kind: 'user' | 'page';
}

export interface MentionListRef {
  onKeyDown: (event: KeyboardEvent) => boolean;
}

interface MentionListProps {
  items: MentionCandidate[];
  command: (item: { id: string; label: string }) => void;
}

export const MentionList = React.forwardRef<MentionListRef, MentionListProps>(
  ({ items, command }, ref) => {
    const [selectedIndex, setSelectedIndex] = React.useState(0);

    React.useEffect(() => {
      setSelectedIndex(0);
    }, [items]);

    React.useImperativeHandle(ref, () => ({
      onKeyDown: (event: KeyboardEvent) => {
        if (items.length === 0) return false;
        if (event.key === 'ArrowDown') {
          event.preventDefault();
          setSelectedIndex((prev) => (prev + 1) % items.length);
          return true;
        }
        if (event.key === 'ArrowUp') {
          event.preventDefault();
          setSelectedIndex((prev) => (prev - 1 + items.length) % items.length);
          return true;
        }
        if (event.key === 'Enter') {
          event.preventDefault();
          const chosen = items[selectedIndex];
          if (chosen) {
            command({ id: chosen.id, label: chosen.label });
          }
          return true;
        }
        return false;
      },
    }));

    if (items.length === 0) {
      return (
        <div className="w-60 rounded-lg border border-border bg-popover p-2.5 text-xs text-muted-foreground shadow-popover">
          No matching members or pages.
        </div>
      );
    }

    return (
      <div
        role="listbox"
        aria-label="Mentions"
        className="max-h-60 w-64 overflow-y-auto rounded-lg border border-border bg-popover p-1 shadow-popover"
      >
        {items.map((item, idx) => (
          <button
            key={`${item.kind}-${item.id}`}
            type="button"
            onMouseEnter={() => {
              setSelectedIndex(idx);
            }}
            onClick={() => {
              command({ id: item.id, label: item.label });
            }}
            className={cn(
              'flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs transition-colors',
              idx === selectedIndex ? 'bg-surface-hover' : 'hover:bg-surface-hover/60',
            )}
          >
            {item.kind === 'user' ? (
              <User className="h-3.5 w-3.5 shrink-0 text-accent" />
            ) : (
              <FileText className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
            )}
            <div className="min-w-0 flex-1">
              <div className="truncate font-medium text-foreground">{item.label}</div>
              <div className="truncate text-[11px] text-muted-foreground">
                {item.subtitle}
              </div>
            </div>
          </button>
        ))}
      </div>
    );
  },
);
MentionList.displayName = 'MentionList';
