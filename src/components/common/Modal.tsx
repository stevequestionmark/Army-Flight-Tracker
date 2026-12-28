import { useEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

interface ModalProps {
  isOpen: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  maxWidthClass?: string;
  /**
   * 'responsive' (default): bottom sheet on small screens, centered dialog on sm+.
   * 'center': vertically and horizontally centered within safe viewport bounds on all screens.
   */
  placement?: 'responsive' | 'center';
}

let activeModalCount = 0;
let savedBodyOverflow = '';

export function Modal({
  isOpen,
  title,
  onClose,
  children,
  footer,
  maxWidthClass = 'max-w-lg',
  placement = 'responsive',
}: ModalProps) {
  useEffect(() => {
    if (!isOpen) return undefined;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isOpen || typeof document === 'undefined') return undefined;

    if (activeModalCount === 0) {
      savedBodyOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
    }
    activeModalCount += 1;

    return () => {
      activeModalCount = Math.max(0, activeModalCount - 1);
      if (activeModalCount === 0) {
        document.body.style.overflow = savedBodyOverflow;
      }
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const isCentered = placement === 'center';

  const modalContent = (
    <div
      className={
        isCentered
          ? 'fixed inset-0 z-50 flex items-center justify-center modal-overlay-center overflow-hidden overscroll-contain backdrop-blur-[1px]'
          : 'fixed inset-0 z-50 flex items-end sm:items-center justify-center modal-overlay-sheet sm:p-4 overflow-hidden overscroll-contain backdrop-blur-[1px]'
      }
      style={{ backgroundColor: 'var(--modal-backdrop)' }}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        data-testid="modal-panel"
        className={`w-full ${maxWidthClass} ${
          isCentered
            ? 'max-h-full rounded-2xl'
            : 'max-h-full sm:max-h-[92dvh] rounded-t-2xl sm:rounded-2xl'
        } flex flex-col bg-[var(--bg-card)] border border-[var(--card-border)] shadow-2xl overflow-hidden`}
      >
        <div className="flex items-center justify-between gap-3 px-4 py-3.5 border-b border-[var(--border-subtle)] bg-[var(--bg-card)] shrink-0">
          <h2 className="text-base font-bold text-[var(--text-primary)] truncate">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-card-subtle)] cursor-pointer shrink-0"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 space-y-3.5">
          {children}
        </div>

        {footer && (
          <div
            className={`px-4 py-3 border-t border-[var(--border-subtle)] bg-[var(--bg-card-subtle)]/50 shrink-0 ${
              isCentered ? '' : 'pb-safe'
            }`}
          >
            {footer}
          </div>
        )}
      </div>
    </div>
  );

  if (typeof document !== 'undefined') {
    return createPortal(modalContent, document.body);
  }

  return modalContent;
}
