import { create } from 'zustand';

export interface ActiveEditorActions {
  pageId: string;
  insertHeading: () => void;
  insertCodeBlock: () => void;
  insertChecklist: () => void;
  insertTable: () => void;
  openHyperlinkDialog: () => void;
  focusEditor: () => void;
}

interface EditorActionsState {
  activeEditor: ActiveEditorActions | null;
  registerEditorActions: (actions: ActiveEditorActions) => void;
  clearEditorActions: (pageId: string) => void;
}

export const useEditorActionsStore = create<EditorActionsState>()((set) => ({
  activeEditor: null,
  registerEditorActions: (activeEditor) => {
    set({ activeEditor });
  },
  clearEditorActions: (pageId) => {
    set((state) =>
      state.activeEditor?.pageId === pageId ? { activeEditor: null } : state,
    );
  },
}));
