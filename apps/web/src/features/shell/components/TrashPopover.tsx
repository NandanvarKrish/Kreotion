import * as React from 'react';
import { RotateCcw, Search, Trash2 } from 'lucide-react';
import type { PageNode } from '@kreotion/shared';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { NavItem } from '@/components/ui/nav-item';
import { Badge } from '@/components/ui/badge';
import { PageIcon } from '@/features/shell/components/PageIcon';
import { useShellStore } from '@/stores/shell.store';

interface TrashPopoverProps {
  trashedPages: PageNode[];
  onRestorePage: (pageId: string) => Promise<unknown>;
  onPermanentlyDeletePage: (pageId: string) => Promise<unknown>;
}

export function TrashPopover({
  trashedPages,
  onRestorePage,
  onPermanentlyDeletePage,
}: TrashPopoverProps) {
  const trashOpen = useShellStore((s) => s.trashOpen);
  const setTrashOpen = useShellStore((s) => s.setTrashOpen);
  const [query, setQuery] = React.useState('');

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return trashedPages;
    return trashedPages.filter((page) => page.title.toLowerCase().includes(q));
  }, [trashedPages, query]);

  return (
    <Popover open={trashOpen} onOpenChange={setTrashOpen}>
      <PopoverTrigger asChild>
        <NavItem
          icon={<Trash2 className="h-4 w-4" />}
          label="Trash"
          badge={
            trashedPages.length > 0 ? (
              <Badge variant="outline" className="px-1.5 text-[10px]">
                {trashedPages.length}
              </Badge>
            ) : undefined
          }
        />
      </PopoverTrigger>
      <PopoverContent side="right" align="end" className="w-80 p-2">
        <div className="mb-2 flex items-center gap-2 px-1">
          <Search className="h-3.5 w-3.5 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
            }}
            placeholder="Filter deleted pages..."
            className="h-7 border-none bg-transparent px-1 text-xs shadow-none focus-visible:ring-0"
          />
        </div>

        <div className="max-h-64 space-y-1 overflow-y-auto">
          {filtered.length === 0 ? (
            <div className="px-2 py-6 text-center text-xs text-muted-foreground">
              {trashedPages.length === 0
                ? 'Trash is empty.'
                : 'No deleted pages match your filter.'}
            </div>
          ) : (
            filtered.map((page) => (
              <div
                key={page.id}
                className="flex items-center justify-between gap-2 rounded-md px-2 py-1.5 text-[13px] hover:bg-surface-hover"
              >
                <div className="flex min-w-0 items-center gap-2">
                  <PageIcon
                    icon={page.icon}
                    className="h-3.5 w-3.5 text-muted-foreground"
                  />
                  <span className="truncate">{page.title}</span>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <Button
                    variant="ghost"
                    size="icon-xs"
                    onClick={() => {
                      void onRestorePage(page.id);
                    }}
                    title="Restore page"
                    aria-label={`Restore ${page.title}`}
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon-xs"
                    className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                    onClick={() => {
                      void onPermanentlyDeletePage(page.id);
                    }}
                    title="Delete permanently"
                    aria-label={`Delete ${page.title} permanently`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            ))
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
