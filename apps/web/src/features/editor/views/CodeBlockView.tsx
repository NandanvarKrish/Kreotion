import * as React from 'react';
import { Check, Code2, Copy } from 'lucide-react';
import {
  NodeViewContent,
  NodeViewWrapper,
  type NodeViewProps,
} from '@tiptap/react';
import {
  CODE_BLOCK_LANGUAGES,
  resolveCodeLanguageValue,
} from '@/features/editor/utils/code-languages';

export function CodeBlockView({
  node,
  updateAttributes,
  editor,
}: NodeViewProps) {
  const { selectValue, isFallback } = resolveCodeLanguageValue(
    node.attrs['language'],
  );
  const [copied, setCopied] = React.useState(false);
  const copyTimerRef = React.useRef<number | null>(null);

  React.useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(node.textContent);
      setCopied(true);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopied(false);
      }, 1800);
    } catch {
      // Clipboard unavailable in restricted browser contexts
    }
  };

  return (
    <NodeViewWrapper
      data-type="code-block"
      className="my-3 overflow-hidden rounded-lg border border-border bg-surface"
    >
      <div
        contentEditable={false}
        className="flex items-center justify-between gap-2 border-b border-border-subtle bg-surface-hover/60 px-3 py-1.5"
      >
        <div className="flex items-center gap-2">
          <Code2 className="h-3.5 w-3.5 text-muted-foreground" />
          <select
            aria-label="Code language"
            title="Select programming language"
            disabled={!editor.isEditable}
            value={selectValue}
            onChange={(e) => {
              updateAttributes({ language: e.target.value });
            }}
            className="rounded bg-transparent py-0.5 pr-1 text-xs font-medium text-foreground outline-none hover:bg-surface-active/60 disabled:cursor-default disabled:opacity-90"
          >
            {isFallback && (
              <option value={selectValue}>{selectValue} (Fallback)</option>
            )}
            {CODE_BLOCK_LANGUAGES.map((lang) => (
              <option key={lang.value} value={lang.value}>
                {lang.label}
              </option>
            ))}
          </select>
          {isFallback && (
            <span
              title="Unsupported language syntax uses auto/plain fallback while preserving the language tag in Markdown"
              className="rounded border border-border-subtle bg-background px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground"
            >
              Fallback
            </span>
          )}
        </div>

        <button
          type="button"
          title="Copy code to clipboard"
          onClick={() => {
            void handleCopy();
          }}
          className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-surface-active hover:text-foreground"
          aria-label="Copy code"
        >
          {copied ? (
            <>
              <Check className="h-3 w-3 text-success" />
              Copied
            </>
          ) : (
            <>
              <Copy className="h-3 w-3" />
              Copy
            </>
          )}
        </button>
      </div>

      <pre className="overflow-x-auto whitespace-pre p-4 font-mono text-[13px] leading-relaxed [tab-size:4]">
        <code className={`language-${selectValue}`}>
          <NodeViewContent />
        </code>
      </pre>
    </NodeViewWrapper>
  );
}
