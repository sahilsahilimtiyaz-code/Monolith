import { useEffect, useState } from 'react';
import { Download, Share2, X } from 'lucide-react';
import type { FocusSession } from '../types/monolith';
import type { ThemePalette } from '../utils/themes';
import { generateFocusReceiptPng, type GeneratedReceipt } from '../utils/receiptGenerator';
import { soundEngine } from '../audio/soundEngine';

interface ReceiptModalProps {
  session: FocusSession | null;
  focusScore: number;
  theme: ThemePalette;
  soundFxEnabled: boolean;
  onClose: () => void;
}

export function ReceiptModal({
  session,
  focusScore,
  theme,
  soundFxEnabled,
  onClose,
}: ReceiptModalProps) {
  const [receipt, setReceipt] = useState<GeneratedReceipt | null>(null);
  const [shareNote, setShareNote] = useState<string | null>(null);

  useEffect(() => {
    if (!session) {
      setReceipt(null);
      return;
    }
    let cancelled = false;
    setShareNote(null);
    void generateFocusReceiptPng(session, focusScore, theme).then((res) => {
      if (!cancelled) setReceipt(res);
    });
    return () => {
      cancelled = true;
    };
  }, [session, focusScore, theme]);

  useEffect(() => {
    if (!session) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [session, onClose]);

  if (!session) return null;

  const handleDownload = () => {
    if (!receipt) return;
    soundEngine.playUiSound('tap', soundFxEnabled);
    const a = document.createElement('a');
    a.href = receipt.dataUrl;
    a.download = receipt.filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setShareNote('Saved 9:16 PNG to your device.');
  };

  const handleShare = async () => {
    if (!receipt) return;
    soundEngine.playUiSound('tap', soundFxEnabled);
    if (receipt.blob && typeof navigator !== 'undefined' && navigator.share) {
      try {
        const file = new File([receipt.blob], receipt.filename, { type: 'image/png' });
        if (!navigator.canShare || navigator.canShare({ files: [file] })) {
          await navigator.share({
            title: 'MONOLITH Focus Receipt',
            text: `${session.goal} · ${session.status}`,
            files: [file],
          });
          return;
        }
      } catch {
        // User cancelled or file share unsupported; fallback to download
      }
    }
    handleDownload();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="receipt-modal-title"
      className="monolith-modal-backdrop fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
    >
      <div className="monolith-modal-panel glass-card relative flex max-h-[92vh] w-full max-w-md flex-col rounded-3xl p-5 sm:p-6">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 id="receipt-modal-title" className="text-base font-semibold text-[var(--m-text)]">
              Focus Receipt (9:16)
            </h2>
            <p className="text-xs text-[var(--m-text-secondary)]">Ready for Stories & X</p>
          </div>
          <button
            type="button"
            onClick={() => {
              soundEngine.playUiSound('tap', soundFxEnabled);
              onClose();
            }}
            aria-label="Close receipt preview"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-[var(--m-text-secondary)] transition-colors hover:bg-[var(--m-elevated-hover)] hover:text-[var(--m-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--m-accent)]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex flex-1 items-center justify-center overflow-hidden rounded-2xl border border-[var(--m-border)] bg-[var(--m-inset)] p-2">
          {receipt ? (
            <img
              src={receipt.dataUrl}
              alt={`MONOLITH 9:16 Focus Receipt for ${session.goal}`}
              className="max-h-[54vh] w-auto rounded-xl object-contain"
            />
          ) : (
            <div className="flex h-[320px] w-full items-center justify-center text-xs text-[var(--m-text-muted)]">
              Rendering 1080×1920 PNG...
            </div>
          )}
        </div>

        {shareNote && (
          <p className="mt-3 text-center text-xs text-[var(--m-success-text)]">{shareNote}</p>
        )}

        <div className="mt-4 grid grid-cols-2 gap-2.5">
          <button
            type="button"
            disabled={!receipt}
            onClick={handleDownload}
            className="flex min-h-[48px] items-center justify-center gap-2 rounded-2xl bg-[var(--m-accent)] px-4 py-3 text-xs font-semibold text-[var(--m-accent-contrast)] transition-colors hover:bg-[var(--m-accent-hover)] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--m-accent)]"
          >
            <Download className="h-4 w-4" />
            <span>Download PNG</span>
          </button>
          <button
            type="button"
            disabled={!receipt}
            onClick={handleShare}
            className="flex min-h-[48px] items-center justify-center gap-2 rounded-2xl border border-[var(--m-border)] bg-[var(--m-elevated)] px-4 py-3 text-xs font-semibold text-[var(--m-text)] transition-colors hover:bg-[var(--m-elevated-hover)] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--m-accent)]"
          >
            <Share2 className="h-4 w-4" />
            <span>Share</span>
          </button>
        </div>
      </div>
    </div>
  );
}
