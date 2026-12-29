import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { APP_NAME, APP_VERSION } from '../../../config/appConfig';
import { MarkdownRenderer } from '../../common/MarkdownRenderer';
import { AboutSection } from '../AboutSection';

const projectRoot = path.resolve(__dirname, '../../../..');
const packageJson = JSON.parse(
  fs.readFileSync(path.join(projectRoot, 'package.json'), 'utf8')
) as { version: string };
const sourceReadme = fs.readFileSync(path.join(projectRoot, 'README.md'), 'utf8');

describe('AboutSection, Centralized Version, and README Viewer', () => {
  it('reads application version from package.json via centralized appConfig', () => {
    expect(APP_NAME).toBe('Army Aviation Flight Tracker');
    expect(APP_VERSION).toBe(packageJson.version);

    render(<AboutSection />);

    expect(screen.getByRole('heading', { name: 'About' })).toBeInTheDocument();
    expect(screen.getByText('Army Aviation Flight Tracker')).toBeInTheDocument();
    expect(screen.getByTestId('app-version')).toHaveTextContent(`v${packageJson.version}`);
    expect(screen.getByTestId('app-build-date')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Share App/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'README' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Read App README/i })).not.toBeInTheDocument();
  });

  it('opens the README popup with actual README.md content rendered as formatted Markdown and supports standard dismissal', async () => {
    const user = userEvent.setup();
    render(<AboutSection />);

    // Open popup
    await user.click(screen.getByRole('button', { name: 'README' }));
    const dialog = screen.getByRole('dialog', { name: 'App README' });
    expect(dialog).toBeInTheDocument();
    expect(document.body.style.overflow).toBe('hidden');

    // Wait for actual project README.md to load and render
    const content = await screen.findByTestId('app-readme-content');

    // Verify real headings from README.md are rendered as semantic headings (not raw ## syntax)
    expect(sourceReadme).toContain('## Features at a Glance');
    expect(screen.getByRole('heading', { level: 1, name: 'Army Aviation Flight Tracker' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Features at a Glance' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'How to Install' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 3, name: 'iPhone / iPad (Safari)' })).toBeInTheDocument();

    // Ensure raw Markdown tokens are not exposed in rendered text
    expect(content.textContent).not.toContain('## Features at a Glance');
    expect(content.textContent).not.toContain('**Works completely offline**');

    // External links open safely in a new tab without navigating away from the app
    const links = content.querySelectorAll('a');
    expect(links.length).toBeGreaterThan(0);
    for (const link of links) {
      expect(link).toHaveAttribute('target', '_blank');
      expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    }

    // Dismiss with Escape key
    await user.keyboard('{Escape}');
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'App README' })).not.toBeInTheDocument();
    });
    expect(document.body.style.overflow).toBe('');

    // Reopen and dismiss by clicking the backdrop outside the modal panel
    await user.click(screen.getByRole('button', { name: 'README' }));
    const reopenedDialog = await screen.findByRole('dialog', { name: 'App README' });
    await user.click(reopenedDialog);
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'App README' })).not.toBeInTheDocument();
    });

    // Reopen and dismiss via Close button
    await user.click(screen.getByRole('button', { name: 'README' }));
    await screen.findByTestId('app-readme-content');
    await user.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog', { name: 'App README' })).not.toBeInTheDocument();
  });

  it('handles missing or failed README loads gracefully with a clear user message', async () => {
    const user = userEvent.setup();
    const failingLoader = vi.fn().mockRejectedValue(new Error('File missing'));

    const { rerender } = render(<AboutSection readmeLoader={failingLoader} />);
    await user.click(screen.getByRole('button', { name: 'README' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/Unable to load the application README/i);
    expect(screen.queryByTestId('app-readme-content')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Close dialog' }));

    // Empty README fallback
    const emptyLoader = vi.fn().mockResolvedValue('   \n  ');
    rerender(<AboutSection readmeLoader={emptyLoader} />);
    await user.click(screen.getByRole('button', { name: 'README' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/unavailable or empty/i);
  });

  it('renders tables, code blocks, lists, blockquotes, and safely neutralizes raw HTML and unsafe links', () => {
    const sampleMarkdown = [
      '# Sample Doc',
      '',
      'A paragraph with **bold**, *italic*, `inlineCode`, and [Safe Link](https://example.com/docs).',
      '',
      '[Unsafe JS](javascript:alert(1)) and <script>window.__xss=true</script><img src="x" onerror="alert(1)">',
      '',
      '> Important aviation note.',
      '',
      '| Column A | Column B |',
      '| --- | ---: |',
      '| UH-60M | 48.0 |',
      '',
      '```bash',
      'npm run build',
      '```',
      '',
      '1. First step',
      '2. Second step',
    ].join('\n');

    const { container } = render(<MarkdownRenderer content={sampleMarkdown} />);

    // Semantic blocks
    expect(screen.getByRole('heading', { level: 1, name: 'Sample Doc' })).toBeInTheDocument();
    expect(container.querySelector('table')).not.toBeNull();
    expect(screen.getByText('UH-60M')).toBeInTheDocument();
    expect(screen.getByText('48.0')).toBeInTheDocument();
    expect(container.querySelector('pre code')?.textContent).toBe('npm run build');
    expect(container.querySelector('blockquote')?.textContent).toContain('Important aviation note.');
    expect(container.querySelectorAll('ol li')).toHaveLength(2);

    // Safe external link
    const safeLink = screen.getByRole('link', { name: 'Safe Link' });
    expect(safeLink).toHaveAttribute('href', 'https://example.com/docs');
    expect(safeLink).toHaveAttribute('target', '_blank');
    expect(safeLink).toHaveAttribute('rel', 'noopener noreferrer');

    // Unsafe protocol link is rendered as text, NOT an anchor
    expect(screen.queryByRole('link', { name: 'Unsafe JS' })).not.toBeInTheDocument();
    expect(screen.getByText(/Unsafe JS/)).toBeInTheDocument();

    // Raw HTML is never injected as live DOM elements
    expect(container.querySelector('script')).toBeNull();
    expect(container.querySelector('img')).toBeNull();
  });
});
