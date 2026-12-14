import * as React from 'react';
import { Check, Copy, ExternalLink, Link2, Pencil, Unlink } from 'lucide-react';
import type { Editor } from '@tiptap/core';
import { isSafeLinkUrl } from '@kreotion/shared';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import {
  applyHyperlinkToEditor,
  openExternalLinkSafely,
  removeHyperlinkFromEditor,
  validateLinkDestination,
  type HyperlinkTarget,
} from '@/features/editor/utils/hyperlink';

interface HyperlinkDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editor: Editor;
  target: HyperlinkTarget | null;
}

export function HyperlinkDialog({
  open,
  onOpenChange,
  editor,
  target,
}: HyperlinkDialogProps) {
  const [linkText, setLinkText] = React.useState('');
  const [linkUrl, setLinkUrl] = React.useState('');
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (open && target) {
      setLinkText(target.initialText);
      setLinkUrl(target.initialUrl);
      setErrorMsg(null);
    }
  }, [open, target]);

  const handleSubmit = (e: React.SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!target) return;

    const trimmedUrl = linkUrl.trim();
    if (!trimmedUrl) {
      if (target.isExistingLink) {
        removeHyperlinkFromEditor(editor, target);
        onOpenChange(false);
        return;
      }
      setErrorMsg('Enter an external URL (e.g. https://openai.com).');
      return;
    }

    const validated = validateLinkDestination(trimmedUrl, target.initialUrl);
    if (!validated) {
      setErrorMsg(
        'Enter a valid http://, https://, or mailto: URL. Dangerous schemes like javascript: are blocked.',
      );
      return;
    }

    applyHyperlinkToEditor(editor, target, linkText, validated);
    onOpenChange(false);
  };

  const handleRemove = () => {
    if (!target) return;
    removeHyperlinkFromEditor(editor, target);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[420px]">
        <form onSubmit={handleSubmit}>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base">
              <Link2 className="h-4 w-4 text-accent" />
              {target?.isExistingLink ? 'Edit hyperlink' : 'Insert hyperlink'}
            </DialogTitle>
            <DialogDescription>
              Add a safe external link (`https://`, `http://`, or `mailto:`).
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-4">
            <div className="space-y-1.5">
              <label
                htmlFor="hyperlink-text-input"
                className="block text-xs font-medium text-foreground"
              >
                Link text
              </label>
              <Input
                id="hyperlink-text-input"
                value={linkText}
                onChange={(e) => {
                  setLinkText(e.target.value);
                }}
                placeholder="OpenAI"
                className="h-8 text-xs"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="hyperlink-url-input"
                className="block text-xs font-medium text-foreground"
              >
                URL
              </label>
              <Input
                id="hyperlink-url-input"
                value={linkUrl}
                onChange={(e) => {
                  setLinkUrl(e.target.value);
                  if (errorMsg) setErrorMsg(null);
                }}
                placeholder="https://openai.com"
                autoFocus
                className="h-8 text-xs"
              />
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="rounded-md border border-destructive/30 bg-destructive/10 px-2.5 py-2 text-xs text-destructive"
              >
                {errorMsg}
              </div>
            )}
          </div>

          <DialogFooter className="flex-wrap justify-between gap-2 sm:justify-between">
            <div>
              {target?.isExistingLink && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                  onClick={handleRemove}
                >
                  <Unlink className="h-3.5 w-3.5" />
                  Remove link
                </Button>
              )}
            </div>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  onOpenChange(false);
                }}
              >
                Cancel
              </Button>
              <Button type="submit" size="sm">
                Apply
              </Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export interface ActiveLinkPopoverState {
  href: string;
  top: number;
  left: number;
  pos: number;
}

interface LinkActionPopoverProps {
  linkState: ActiveLinkPopoverState | null;
  editable: boolean;
  onEdit: () => void;
  onRemove: () => void;
  onClose: () => void;
}

export function LinkActionPopover({
  linkState,
  editable,
  onEdit,
  onRemove,
  onClose,
}: LinkActionPopoverProps) {
  const [copied, setCopied] = React.useState(false);
  const copyTimerRef = React.useRef<number | null>(null);

  React.useEffect(() => {
    setCopied(false);
  }, [linkState?.href]);

  React.useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  if (!linkState) return null;

  const isSafeExternal = isSafeLinkUrl(linkState.href);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(linkState.href);
      setCopied(true);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopied(false);
      }, 1600);
    } catch {
      // Clipboard unavailable
    }
  };

  return (
    <div
      role="dialog"
      aria-label="Hyperlink actions"
      style={{ top: linkState.top, left: linkState.left }}
      className="fixed z-50 flex max-w-[380px] items-center gap-1 rounded-lg border border-border bg-popover px-2 py-1 text-xs text-popover-foreground shadow-popover"
    >
      <a
        href={isSafeExternal ? linkState.href : undefined}
        target="_blank"
        rel="noopener noreferrer"
        onClick={(e) => {
          if (!isSafeExternal) {
            e.preventDefault();
            return;
          }
          onClose();
        }}
        title={linkState.href}
        className="max-w-[180px] truncate rounded px-1.5 py-0.5 font-medium text-accent hover:underline"
      >
        {linkState.href}
      </a>

      <Button
        type="button"
        variant="ghost"
        size="icon-xs"
        title="Open link in browser"
        aria-label="Open link"
        disabled={!isSafeExternal}
        onClick={() => {
          if (openExternalLinkSafely(linkState.href)) {
            onClose();
          }
        }}
      >
        <ExternalLink className="h-3.5 w-3.5" />
      </Button>

      <Button
        type="button"
        variant="ghost"
        size="icon-xs"
        title="Copy URL"
        aria-label="Copy link URL"
        onClick={() => {
          void handleCopy();
        }}
      >
        {copied ? (
          <Check className="h-3.5 w-3.5 text-success" />
        ) : (
          <Copy className="h-3.5 w-3.5" />
        )}
      </Button>

      {editable && (
        <>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            title="Edit link"
            aria-label="Edit link"
            onClick={onEdit}
          >
            <Pencil className="h-3.5 w-3.5" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            title="Remove link"
            aria-label="Remove link"
            className="text-destructive hover:bg-destructive/10 hover:text-destructive"
            onClick={onRemove}
          >
            <Unlink className="h-3.5 w-3.5" />
          </Button>
        </>
      )}
    </div>
  );
}
