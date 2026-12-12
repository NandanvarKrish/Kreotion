import {
  NodeViewContent,
  NodeViewWrapper,
  type NodeViewProps,
} from '@tiptap/react';
import type { CalloutTone } from '@/features/editor/extensions/CalloutBlockExtension';
import { cn } from '@/lib/utils';

const CALLOUT_TONES: Record<CalloutTone, string> = {
  neutral: 'border-border bg-surface text-foreground',
  info: 'border-accent/30 bg-accent/5 text-foreground',
  warning: 'border-warning/35 bg-warning/10 text-foreground',
  success: 'border-success/30 bg-success/10 text-foreground',
  danger: 'border-destructive/30 bg-destructive/10 text-foreground',
};

const EMOJI_PRESETS = ['💡', 'ℹ️', '✅', '⚠️', '🔥', '📌'];

export function CalloutBlockView({
  node,
  updateAttributes,
  editor,
}: NodeViewProps) {
  const emoji = String(node.attrs['emoji'] ?? '💡');
  const tone = (node.attrs['tone'] as CalloutTone | undefined) ?? 'neutral';
  const editable = editor.isEditable;

  const cycleEmoji = () => {
    if (!editable) return;
    const idx = EMOJI_PRESETS.indexOf(emoji);
    const next = EMOJI_PRESETS[(idx + 1) % EMOJI_PRESETS.length] ?? '💡';
    updateAttributes({ emoji: next });
  };

  return (
    <NodeViewWrapper
      data-type="callout-block"
      className={cn(
        'my-2 flex items-start gap-3 rounded-lg border px-4 py-3 transition-colors',
        CALLOUT_TONES[tone],
      )}
    >
      <button
        type="button"
        contentEditable={false}
        disabled={!editable}
        onClick={cycleEmoji}
        title={editable ? 'Click to change icon' : undefined}
        className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded hover:bg-surface-hover"
      >
        <span className="text-base leading-none">{emoji}</span>
      </button>

      <div className="min-w-0 flex-1">
        <NodeViewContent className="outline-none" />
      </div>

      {editable && (
        <select
          contentEditable={false}
          aria-label="Callout tone"
          value={tone}
          onChange={(e) => {
            updateAttributes({ tone: e.target.value as CalloutTone });
          }}
          className="h-6 rounded border border-border-subtle bg-background/70 px-1.5 text-[11px] capitalize text-muted-foreground outline-none hover:text-foreground"
        >
          <option value="neutral">Neutral</option>
          <option value="info">Info</option>
          <option value="success">Success</option>
          <option value="warning">Warning</option>
          <option value="danger">Danger</option>
        </select>
      )}
    </NodeViewWrapper>
  );
}
