import * as React from 'react';
import type { PageNode, WorkspaceMember } from '@kreotion/shared';

export interface EditorRuntimeContextValue {
  workspaceId: string;
  pageId: string;
  editable: boolean;
  members: WorkspaceMember[];
  pages: PageNode[];
  ancestors: PageNode[];
  onNavigatePage: (pageId: string) => void;
}

export const EditorRuntimeContext =
  React.createContext<EditorRuntimeContextValue | null>(null);

export function useEditorRuntime(): EditorRuntimeContextValue {
  const ctx = React.useContext(EditorRuntimeContext);
  if (!ctx) {
    throw new Error('useEditorRuntime must be used within EditorRuntimeContext');
  }
  return ctx;
}
