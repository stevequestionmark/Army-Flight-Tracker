import { useEffect, useState } from 'react';
import { AlertTriangle, BookOpenText, Info } from 'lucide-react';
import { APP_BUILD_DATE, APP_NAME, APP_VERSION } from '../../config/appConfig';
import { loadAppReadme } from '../../config/readmeLoader';
import { formatMilitaryDate } from '../../domain/services/dateUtils';
import { MarkdownRenderer } from '../common/MarkdownRenderer';
import { Modal } from '../common/Modal';
import { ShareAppButton } from './ShareAppSection';

interface AboutSectionProps {
  readmeLoader?: () => Promise<string>;
  productionUrl?: string;
}

type ReadmeState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'loaded'; content: string }
  | { status: 'error'; message: string };

function formatBuildDate(isoDate: string | null): string | null {
  if (!isoDate) return null;
  return /^\d{4}-\d{2}-\d{2}$/.test(isoDate) ? formatMilitaryDate(isoDate) : isoDate;
}

export function AboutSection({
  readmeLoader = loadAppReadme,
  productionUrl,
}: AboutSectionProps) {
  const [isReadmeOpen, setIsReadmeOpen] = useState(false);
  const [readmeState, setReadmeState] = useState<ReadmeState>({ status: 'idle' });

  const formattedBuildDate = formatBuildDate(APP_BUILD_DATE);

  useEffect(() => {
    if (!isReadmeOpen) return undefined;

    let active = true;
    setReadmeState({ status: 'loading' });

    readmeLoader()
      .then((raw) => {
        if (!active) return;
        const trimmed = typeof raw === 'string' ? raw.trim() : '';
        if (!trimmed) {
          setReadmeState({
            status: 'error',
            message: 'The application README is currently unavailable or empty.',
          });
          return;
        }
        setReadmeState({ status: 'loaded', content: raw });
      })
      .catch(() => {
        if (!active) return;
        setReadmeState({
          status: 'error',
          message:
            'Unable to load the application README. Please try again or reload the app.',
        });
      });

    return () => {
      active = false;
    };
  }, [isReadmeOpen, readmeLoader]);

  const handleClose = () => {
    setIsReadmeOpen(false);
  };

  return (
    <section aria-label="About" className="card-surface p-4 space-y-3">
      <div className="flex items-center gap-2">
        <Info className="h-4 w-4 text-[var(--accent-primary)] shrink-0" />
        <h2 className="text-base font-bold">About</h2>
      </div>

      <dl className="divide-y divide-[var(--border-subtle)] text-sm">
        <div className="py-2 first:pt-0 flex items-baseline justify-between gap-3">
          <dt className="text-xs font-semibold text-[var(--text-secondary)]">Application</dt>
          <dd className="font-semibold text-[var(--text-primary)] text-right">{APP_NAME}</dd>
        </div>

        <div className="py-2 flex items-baseline justify-between gap-3">
          <dt className="text-xs font-semibold text-[var(--text-secondary)]">Version</dt>
          <dd
            data-testid="app-version"
            className="font-semibold tabular-nums text-[var(--text-primary)] text-right"
          >
            v{APP_VERSION}
          </dd>
        </div>

        {formattedBuildDate && (
          <div className="py-2 last:pb-0 flex items-baseline justify-between gap-3">
            <dt className="text-xs font-semibold text-[var(--text-secondary)]">Build Date</dt>
            <dd
              data-testid="app-build-date"
              className="font-medium tabular-nums text-[var(--text-secondary)] text-right"
            >
              {formattedBuildDate}
            </dd>
          </div>
        )}
      </dl>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
        <ShareAppButton productionUrl={productionUrl} />

        <button
          type="button"
          onClick={() => setIsReadmeOpen(true)}
          className="btn-secondary w-full"
        >
          <BookOpenText className="h-4 w-4" />
          Read App README
        </button>
      </div>

      <Modal
        isOpen={isReadmeOpen}
        title="App README"
        onClose={handleClose}
        maxWidthClass="max-w-2xl"
        placement="center"
        footer={
          <div className="flex justify-end">
            <button type="button" onClick={handleClose} className="btn-secondary">
              Close
            </button>
          </div>
        }
      >
        {readmeState.status === 'loading' && (
          <div className="py-8 text-center text-sm text-[var(--text-secondary)]">
            Loading README...
          </div>
        )}

        {readmeState.status === 'error' && (
          <div
            role="alert"
            className="rounded-xl bg-[var(--status-yellow-bg)] text-[var(--status-yellow)] p-3.5 text-xs font-semibold flex items-start gap-2"
          >
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{readmeState.message}</span>
          </div>
        )}

        {readmeState.status === 'loaded' && (
          <div data-testid="app-readme-content">
            <MarkdownRenderer content={readmeState.content} />
          </div>
        )}
      </Modal>
    </section>
  );
}
