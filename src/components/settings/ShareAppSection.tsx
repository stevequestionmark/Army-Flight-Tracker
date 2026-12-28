import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Check, Copy, QrCode } from 'lucide-react';
import QRCode from 'qrcode';
import { PRODUCTION_APP_URL, resolveProductionAppUrl } from '../../config/appConfig';
import { Modal } from '../common/Modal';

interface ShareAppSectionProps {
  productionUrl?: string;
}

export function ShareAppSection({ productionUrl = PRODUCTION_APP_URL }: ShareAppSectionProps) {
  const resolved = resolveProductionAppUrl(productionUrl);
  const [isOpen, setIsOpen] = useState(false);
  const [qrSvg, setQrSvg] = useState<string>('');
  const [qrError, setQrError] = useState<string | null>(null);
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'failed'>('idle');
  const urlInputRef = useRef<HTMLInputElement | null>(null);

  const validUrl = resolved.ok ? resolved.url : null;

  useEffect(() => {
    let active = true;
    if (!isOpen || !validUrl) {
      setQrSvg('');
      setQrError(null);
      return () => {
        active = false;
      };
    }

    QRCode.toString(validUrl, {
      type: 'svg',
      errorCorrectionLevel: 'M',
      margin: 4, // Standard 4-module quiet zone for reliable phone scanning
      width: 220,
      color: {
        dark: '#000000',
        light: '#FFFFFF',
      },
    })
      .then((svg) => {
        if (active) {
          setQrSvg(svg);
          setQrError(null);
        }
      })
      .catch(() => {
        if (active) {
          setQrSvg('');
          setQrError('Unable to generate QR code locally.');
        }
      });

    return () => {
      active = false;
    };
  }, [isOpen, validUrl]);

  useEffect(() => {
    if (copyStatus !== 'copied') return undefined;
    const timer = window.setTimeout(() => setCopyStatus('idle'), 3500);
    return () => window.clearTimeout(timer);
  }, [copyStatus]);

  const handleClose = () => {
    setIsOpen(false);
    setCopyStatus('idle');
  };

  const handleCopy = async () => {
    if (!validUrl) return;
    setCopyStatus('idle');

    try {
      if (typeof navigator === 'undefined' || !navigator.clipboard?.writeText) {
        throw new Error('Clipboard API unavailable');
      }
      await navigator.clipboard.writeText(validUrl);
      setCopyStatus('copied');
    } catch {
      setCopyStatus('failed');
      // Select the visible URL input so the user can immediately copy manually
      if (urlInputRef.current) {
        urlInputRef.current.focus();
        urlInputRef.current.select();
      }
    }
  };

  return (
    <section aria-label="Share App" className="card-surface p-4">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <QrCode className="h-4 w-4 text-[var(--accent-primary)] shrink-0" />
            <h2 className="text-base font-bold">Share App</h2>
          </div>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5">
            Open QR code and copyable link to install on another device.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setCopyStatus('idle');
            setIsOpen(true);
          }}
          className="btn-primary text-xs px-3 py-2 shrink-0"
        >
          <QrCode className="h-4 w-4" />
          Share App
        </button>
      </div>

      <Modal
        isOpen={isOpen}
        title="Share App"
        onClose={handleClose}
        maxWidthClass="max-w-sm"
        placement="center"
        footer={
          <div className="flex justify-end">
            <button type="button" onClick={handleClose} className="btn-secondary">
              Close
            </button>
          </div>
        }
      >
        {!resolved.ok ? (
          <div
            role="alert"
            className="rounded-xl bg-[var(--status-yellow-bg)] text-[var(--status-yellow)] p-3 text-xs font-semibold flex items-start gap-2"
          >
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{resolved.reason}</span>
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              Scan this QR code with another phone&apos;s camera to open the Army Aviation Flight Tracker in a browser and install it.
            </p>

            {/* Local offline high-contrast QR code with quiet zone */}
            <div className="flex justify-center">
              {qrError ? (
                <div
                  role="alert"
                  className="rounded-xl bg-[var(--status-red-bg)] text-[var(--status-red)] p-3 text-xs font-semibold"
                >
                  {qrError}
                </div>
              ) : qrSvg ? (
                <div
                  role="img"
                  aria-label={`QR code for ${resolved.url}`}
                  data-testid="share-app-qr"
                  className="rounded-2xl bg-white p-2.5 sm:p-3 shadow-sm border border-[var(--border-subtle)] inline-block max-w-full [&>svg]:block [&>svg]:max-w-full [&>svg]:h-auto"
                  dangerouslySetInnerHTML={{ __html: qrSvg }}
                />
              ) : (
                <div className="h-[244px] w-[244px] rounded-2xl bg-[var(--bg-card-subtle)] flex items-center justify-center text-xs text-[var(--text-secondary)]">
                  Generating QR code...
                </div>
              )}
            </div>

            {/* Readable, manually selectable website address */}
            <div>
              <label
                htmlFor="share-app-url"
                className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1"
              >
                Website Address
              </label>
              <input
                ref={urlInputRef}
                id="share-app-url"
                type="text"
                readOnly
                value={resolved.url}
                onFocus={(e) => e.currentTarget.select()}
                className="input-field font-mono text-xs select-all"
              />
            </div>

            <button
              type="button"
              onClick={handleCopy}
              className="btn-primary w-full"
            >
              {copyStatus === 'copied' ? (
                <>
                  <Check className="h-4 w-4" />
                  Copied Website Address
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" />
                  Copy Website Address
                </>
              )}
            </button>

            {copyStatus === 'copied' && (
              <p
                role="status"
                className="text-xs font-semibold text-[var(--status-green)] text-center"
              >
                Website address copied to clipboard.
              </p>
            )}

            {copyStatus === 'failed' && (
              <p
                role="alert"
                className="text-xs font-semibold text-[var(--status-yellow)]"
              >
                Clipboard access was blocked. Select the website address above to copy it manually.
              </p>
            )}
          </div>
        )}
      </Modal>
    </section>
  );
}
