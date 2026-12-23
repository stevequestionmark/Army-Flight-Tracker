import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../../App';
import { db } from '../../db/database';
import { resetDatabase } from '../../db/seed';

describe('Army Aviation Flight Tracker PWA UI Flows', () => {
  beforeEach(async () => {
    await resetDatabase(db);
    document.documentElement.classList.remove('dark');
  });

  it('navigates all 4 destinations, logs a flight, updates Dashboard, checks Academics, and switches theme', async () => {
    const user = userEvent.setup();
    render(<App />);

    // 1. Wait for Dashboard to load
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Dashboard' })).toBeInTheDocument();
    });
    expect(screen.getByText('Semiannual Requirements')).toBeInTheDocument();
    expect(screen.getByText('Flight Currencies')).toBeInTheDocument();
    expect(screen.getByText('Flight Hours Summary')).toBeInTheDocument();

    // 2. Navigate to Flight Log and log a new 2.5h flight
    await user.click(screen.getAllByRole('button', { name: 'Flight Log' })[0]);
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Flight Log' })).toBeInTheDocument();
    });

    await user.click(screen.getAllByRole('button', { name: 'Add Flight' })[0]);
    expect(screen.getByRole('heading', { name: 'New Flight Record' })).toBeInTheDocument();

    await user.type(screen.getByLabelText(/Tail Number/i), '20-99100');
    await user.type(screen.getByLabelText(/Total Flight Time/i), '2.5');
    await user.type(screen.getByLabelText(/^Day/i), '1.5');
    await user.type(screen.getByLabelText(/^NVG/i), '1.0');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => {
      expect(screen.getByText(/20-99100/)).toBeInTheDocument();
    });
    expect(screen.getByText('2.5 hrs')).toBeInTheDocument();

    // Verify search & filter panel works
    await user.click(screen.getByRole('button', { name: 'Toggle filters' }));
    expect(screen.getByLabelText('Aircraft / Simulator')).toBeInTheDocument();
    expect(screen.getByLabelText('Duty Position')).toBeInTheDocument();
    expect(screen.getByLabelText('Record Type')).toBeInTheDocument();
    expect(screen.getByLabelText('Extension Status')).toBeInTheDocument();

    await user.type(screen.getByLabelText('Search flights'), 'NO-MATCH');
    expect(screen.getByText('No flight records found.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Clear search' }));
    expect(screen.getByText(/20-99100/)).toBeInTheDocument();

    // 3. Return to Dashboard and verify totals & Overall Flight / NVG currencies updated
    await user.click(screen.getAllByRole('button', { name: 'Dashboard' })[0]);
    await waitFor(() => {
      expect(screen.getByText('2.5 / 48.0 hrs')).toBeInTheDocument();
    });
    expect(screen.getByText('1.0 / 9.0 hrs')).toBeInTheDocument();

    // 4. Navigate to Academics and verify all 4 tabs + CBAT-O collapsible checklist
    await user.click(screen.getAllByRole('button', { name: 'Academics' })[0]);
    await waitFor(() => {
      expect(screen.getByRole('tab', { name: 'APART' })).toBeInTheDocument();
    });
    expect(screen.getByText('Flight Evaluations')).toBeInTheDocument();
    expect(screen.getByText('Academic Evaluations')).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Annual' }));
    expect(screen.getByText('CBRN Flight')).toBeInTheDocument();
    expect(screen.getByText('CBAT-O Checklist')).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'OAATS Checklist' }));
    expect(screen.getByText('OCTOBER')).toBeInTheDocument();
    expect(screen.getByText('SEPTEMBER')).toBeInTheDocument();

    // 5. Navigate to Settings and switch Theme to Dark
    await user.click(screen.getAllByRole('button', { name: 'Settings' })[0]);
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Settings' })).toBeInTheDocument();
    });

    await user.selectOptions(screen.getByLabelText('Theme'), 'DARK');
    await waitFor(() => {
      expect(document.documentElement.classList.contains('dark')).toBe(true);
    });
  });
});
