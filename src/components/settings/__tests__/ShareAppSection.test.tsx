import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import QRCode from 'qrcode';
import {
  PRODUCTION_APP_URL,
  resolveProductionAppUrl,
} from '../../../config/appConfig';
import { ShareAppSection } from '../ShareAppSection';

describe('ShareAppSection & Production URL Configuration', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('validates the centralized production URL and rejects blank, non-HTTPS, and localhost URLs', () => {
    expect(PRODUCTION_APP_URL).toBe('https://army-flight-tracker.stevequestionmark.workers.dev');

    const ok = resolveProductionAppUrl(PRODUCTION_APP_URL);
    expect(ok).toEqual({
      ok: true,
      url: 'https://army-flight-tracker.stevequestionmark.workers.dev',
    });

    expect(resolveProductionAppUrl('').ok).toBe(false);
    expect(resolveProductionAppUrl('   ').ok).toBe(false);
    expect(resolveProductionAppUrl('http://army-flight-tracker.stevequestionmark.workers.dev').ok).toBe(false);
    expect(resolveProductionAppUrl('https://localhost:4173').ok).toBe(false);
    expect(resolveProductionAppUrl('https://127.0.0.1:5173').ok).toBe(false);
    expect(resolveProductionAppUrl('not-a-url').ok).toBe(false);
  });

  it('hides QR code behind a compact button and opens a pop-up dialog with offline SVG QR and clipboard copy', async () => {
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue(undefined);

    // Precompute expected SVG for the exact production URL before rendering
    const expectedSvg = await QRCode.toString(
      'https://army-flight-tracker.stevequestionmark.workers.dev',
      {
        type: 'svg',
        errorCorrectionLevel: 'M',
        margin: 4,
        width: 220,
        color: { dark: '#000000', light: '#FFFFFF' },
      }
    );
    const expectedHost = document.createElement('div');
    expectedHost.innerHTML = expectedSvg;
    const expectedPaths = Array.from(expectedHost.querySelectorAll('path')).map((p) =>
      p.getAttribute('d')
    );

    render(<ShareAppSection />);

    // Initially collapsed: QR code and URL field are not visible inline
    expect(screen.queryByTestId('share-app-qr')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Website Address')).not.toBeInTheDocument();

    // Clicking the compact Share App button opens the pop-up dialog
    await user.click(screen.getByRole('button', { name: /Share App/i }));
    expect(screen.getByRole('dialog', { name: 'Share App' })).toBeInTheDocument();

    const qrContainer = await screen.findByTestId('share-app-qr');
    const renderedSvg = qrContainer.querySelector('svg');
    expect(renderedSvg).not.toBeNull();
    expect(renderedSvg?.getAttribute('width')).toBe('220');
    expect(renderedSvg?.getAttribute('height')).toBe('220');
    expect(renderedSvg?.getAttribute('viewBox')).toBe(
      expectedHost.querySelector('svg')?.getAttribute('viewBox')
    );
    const renderedPaths = Array.from(qrContainer.querySelectorAll('path')).map((p) =>
      p.getAttribute('d')
    );
    expect(renderedPaths).toEqual(expectedPaths);
    expect(qrContainer).toHaveAttribute(
      'aria-label',
      'QR code for https://army-flight-tracker.stevequestionmark.workers.dev'
    );

    // Readable URL input matches exact production URL
    const urlInput = screen.getByLabelText('Website Address');
    expect(urlInput).toHaveValue('https://army-flight-tracker.stevequestionmark.workers.dev');
    expect(urlInput).toHaveAttribute('readonly');

    // Copy button copies exact URL and displays confirmation
    await user.click(screen.getByRole('button', { name: /Copy Website Address/i }));
    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith(
        'https://army-flight-tracker.stevequestionmark.workers.dev'
      );
    });
    expect(screen.getByText('Website address copied to clipboard.')).toBeInTheDocument();

    // Closing the modal hides the QR code again
    await user.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog', { name: 'Share App' })).not.toBeInTheDocument();
    expect(screen.queryByTestId('share-app-qr')).not.toBeInTheDocument();
  });

  it('centers the QR popup within safe viewport bounds, locks body scroll, and supports Escape and backdrop dismissal', async () => {
    const user = userEvent.setup();
    render(<ShareAppSection />);

    await user.click(screen.getByRole('button', { name: /Share App/i }));
    const dialog = screen.getByRole('dialog', { name: 'Share App' });
    const panel = screen.getByTestId('modal-panel');

    // Centered overlay with safe-area padding and viewport height constraint
    expect(dialog.className).toContain('items-center');
    expect(dialog.className).toContain('modal-overlay-center');
    expect(panel.className).toContain('max-h-full');
    expect(document.body.style.overflow).toBe('hidden');

    // Close via Escape
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: 'Share App' })).not.toBeInTheDocument();
    expect(document.body.style.overflow).toBe('');

    // Reopen and close via backdrop click
    await user.click(screen.getByRole('button', { name: /Share App/i }));
    const reopened = screen.getByRole('dialog', { name: 'Share App' });
    await user.click(reopened);
    expect(screen.queryByRole('dialog', { name: 'Share App' })).not.toBeInTheDocument();
    expect(document.body.style.overflow).toBe('');
  });

  it('handles clipboard failure gracefully without showing a success message', async () => {
    const user = userEvent.setup();
    vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(new Error('Permission denied'));

    render(<ShareAppSection />);

    await user.click(screen.getByRole('button', { name: /Share App/i }));
    await screen.findByTestId('share-app-qr');
    await user.click(screen.getByRole('button', { name: /Copy Website Address/i }));

    await waitFor(() => {
      expect(
        screen.getByText(/Clipboard access was blocked/i)
      ).toBeInTheDocument();
    });
    expect(screen.queryByText('Website address copied to clipboard.')).not.toBeInTheDocument();
  });

  it('displays a clear configuration warning and no QR code in the dialog when production URL is missing or localhost', async () => {
    const user = userEvent.setup();
    const { rerender } = render(<ShareAppSection productionUrl="" />);

    await user.click(screen.getByRole('button', { name: /Share App/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(/not configured/i);
    expect(screen.queryByTestId('share-app-qr')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Copy Website Address/i })).not.toBeInTheDocument();

    rerender(<ShareAppSection productionUrl="https://localhost:4173" />);
    expect(screen.getByRole('alert')).toHaveTextContent(/localhost/i);
    expect(screen.queryByTestId('share-app-qr')).not.toBeInTheDocument();
  });
});
