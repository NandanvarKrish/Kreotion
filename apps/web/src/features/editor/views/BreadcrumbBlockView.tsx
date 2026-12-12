import * as React from 'react';
import { ChevronRight } from 'lucide-react';
import { NodeViewWrapper, type NodeViewProps } from '@tiptap/react';
import { useEditorRuntime } from '@/features/editor/context/EditorContext';
import { PageIcon } from '@/features/shell/components/PageIcon';
import { cn } from '@/lib/utils';

export function BreadcrumbBlockView(_props: NodeViewProps) {
  const { ancestors, onNavigatePage } = useEditorRuntime();

  return (
    <NodeViewWrapper
      data-type="breadcrumb-block"
      contentEditable={false}
      className="my-2 flex flex-wrap items-center gap-1 rounded-md border border-border-subtle bg-surface/40 px-3 py-1.5 text-xs"
    >
      {ancestors.length === 0 ? (
        <span className="text-muted-foreground">Workspace root</span>
      ) : (
        ancestors.map((crumb, index) => {
          const isLast = index === ancestors.length - 1;
          return (
            <React.Fragment key={crumb.id}>
              {index > 0 && (
                <ChevronRight className="h-3 w-3 shrink-0 text-muted-foreground" />
              )}
              <button
                type="button"
                onClick={() => {
                  onNavigatePage(crumb.id);
                }}
                className={cn(
                  'inline-flex items-center gap-1 rounded px-1.5 py-0.5 transition-colors hover:bg-surface-hover',
                  isLast ? 'font-medium text-foreground' : 'text-muted-foreground',
                )}
              >
                <PageIcon icon={crumb.icon} className="h-3 w-3" />
                <span>{crumb.title}</span>
              </button>
            </React.Fragment>
          );
        })
      )}
    </NodeViewWrapper>
  );
}
