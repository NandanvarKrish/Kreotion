import * as React from 'react';
import type { SlashCommandItem } from '@/features/editor/extensions/slash-commands';
import { cn } from '@/lib/utils';

export interface SlashCommandMenuRef {
  onKeyDown: (event: KeyboardEvent) => boolean;
}

interface SlashCommandMenuProps {
  items: SlashCommandItem[];
  command: (item: SlashCommandItem) => void;
}

export const SlashCommandMenu = React.forwardRef<
  SlashCommandMenuRef,
  SlashCommandMenuProps
>(({ items, command }, ref) => {
  const [selectedIndex, setSelectedIndex] = React.useState(0);

  const itemRefs = React.useRef<Array<HTMLButtonElement | null>>([]);

  React.useEffect(() => {
    setSelectedIndex(0);
  }, [items]);

  React.useEffect(() => {
    const el = itemRefs.current[selectedIndex];
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ block: 'nearest' });
    }
  }, [selectedIndex]);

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
        if (chosen) command(chosen);
        return true;
      }
      return false;
    },
  }));

  if (items.length === 0) {
    return (
      <div className="w-72 rounded-lg border border-border bg-popover p-3 text-center text-xs text-muted-foreground shadow-popover">
        No matching block commands.
      </div>
    );
  }

  let lastCategory = '';

  return (
    <div
      role="listbox"
      aria-label="Slash commands"
      className="max-h-80 w-72 overflow-y-auto rounded-lg border border-border bg-popover p-1.5 text-popover-foreground shadow-popover"
    >
      {items.map((item, idx) => {
        const showCategory = item.category !== lastCategory;
        lastCategory = item.category;
        const Icon = item.icon;
        const isSelected = idx === selectedIndex;

        return (
          <React.Fragment key={item.id}>
            {showCategory && (
              <div className="px-2 pt-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground first:pt-1">
                {item.category}
              </div>
            )}
            <button
              ref={(el) => {
                itemRefs.current[idx] = el;
              }}
              type="button"
              role="option"
              aria-selected={isSelected}
              onMouseEnter={() => {
                setSelectedIndex(idx);
              }}
              onClick={() => {
                command(item);
              }}
              className={cn(
                'flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left transition-colors',
                isSelected ? 'bg-surface-hover' : 'hover:bg-surface-hover/60',
              )}
            >
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded border border-border-subtle bg-background text-muted-foreground">
                <Icon className="h-3.5 w-3.5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="truncate text-[13px] font-medium text-foreground">
                  {item.title}
                </div>
                <div className="truncate text-[11px] text-muted-foreground">
                  {item.description}
                </div>
              </div>
            </button>
          </React.Fragment>
        );
      })}
    </div>
  );
});
SlashCommandMenu.displayName = 'SlashCommandMenu';
