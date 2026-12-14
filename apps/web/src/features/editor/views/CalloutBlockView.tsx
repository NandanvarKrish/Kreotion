import {
  NodeViewContent,
  NodeViewWrapper,
  type NodeViewProps,
} from '@tiptap/react';
import type { CalloutTone } from '@/features/editor/extensions/CalloutBlockExtension';
import { cn } from '@/lib/utils';

const CALLOUT_TONES: Record<CalloutTone, string> = {
  info: 'border-accent/30 bg-accent/5 text-foreground',
  note: 'border-border bg-surface text-foreground',
  tip: 'border-success/35 bg-success/10 text-foreground',
  warning: 'border-warning/40 bg-warning/10 text-foreground',
  important: 'border-destructive/30 bg-destructive/5 text-foreground',
  neutral: 'border-border bg-surface text-foreground',
  success: 'border-success/30 bg-success/10 text-foreground',
  danger: 'border-destructive/35 bg-destructive/10 text-foreground',
};

const TONE_DEFAULT_EMOJI: Record<CalloutTone, string> = {
  info: 'ℹ️',
  note: '📝',
  tip: '💡',
  warning: '⚠️',
  important: '❗',
  neutral: '📌',
  success: '✅',
  danger: '🔥',
};

const TONE_OPTIONS: Array<{ value: CalloutTone; label: string }> = [
  { value: 'info', label: 'Info' },
  { value: 'note', label: 'Note' },
  { value: 'tip', label: 'Tip' },
  { value: 'warning', label: 'Warning' },
  { value: 'important', label: 'Important' },
  { value: 'success', label: 'Success' },
  { value: 'danger', label: 'Danger' },
  { value: 'neutral', label: 'Neutral' },
];

const EMOJI_PRESETS = ['💡', 'ℹ️', '📝', '⚠️', '❗', '✅', '🔥', '📌'];

export function CalloutBlockView({
  node,
  updateAttributes,
  editor,
}: NodeViewProps) {
  const rawTone = String(node.attrs['tone'] ?? 'info').toLowerCase() as CalloutTone;
  const tone: CalloutTone = rawTone in CALLOUT_TONES ? rawTone : 'note';
  const emoji = String(node.attrs['emoji'] ?? TONE_DEFAULT_EMOJI[tone]);
  const editable = editor.isEditable;

  const cycleEmoji = () => {
    if (!editable) return;
    const idx = EMOJI_PRESETS.indexOf(emoji);
    const next = EMOJI_PRESETS[(idx + 1) % EMOJI_PRESETS.length] ?? '💡';
    updateAttributes({ emoji: next });
  };

  const handleToneChange = (nextTone: CalloutTone) => {
    const isUsingPresetDefault = Object.values(TONE_DEFAULT_EMOJI).includes(emoji);
    updateAttributes({
      tone: nextTone,
      ...(isUsingPresetDefault ? { emoji: TONE_DEFAULT_EMOJI[nextTone] } : {}),
    });
  };

  return (
    <NodeViewWrapper
      data-type="callout-block"
      className={cn(
        'my-2.5 flex items-start gap-3 rounded-lg border px-4 py-3 transition-colors',
        CALLOUT_TONES[tone],
      )}
    >
      <button
        type="button"
        contentEditable={false}
        disabled={!editable}
        onClick={cycleEmoji}
        title={editable ? 'Click to change callout icon' : undefined}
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
          aria-label="Callout type"
          title="Callout type (Markdown Obsidian [!TYPE] compatible)"
          value={tone}
          onChange={(e) => {
            handleToneChange(e.target.value as CalloutTone);
          }}
          className="h-6 rounded border border-border-subtle bg-background/80 px-1.5 text-[11px] font-medium text-muted-foreground outline-none hover:text-foreground"
        >
          {TONE_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      )}
    </NodeViewWrapper>
  );
}
