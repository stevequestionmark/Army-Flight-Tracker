import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import * as XLSX from 'xlsx';
import { App } from '../../App';
import { db } from '../../db/database';
import { resetDatabase } from '../../db/seed';
import { createJsonBackup } from '../../importexport/jsonBackupService';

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

  it('edits and deletes a flight record with confirmation, preserves UH-60L across simulator toggle, and persists Dashboard summary tab', async () => {
    const user = userEvent.setup();
    render(<App />);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Dashboard' })).toBeInTheDocument();
    });

    // Switch Dashboard summary tab to Duty / Mission and verify persistence after navigating away & back
    await user.click(screen.getByRole('tab', { name: 'Duty / Mission' }));
    await waitFor(() => {
      expect(screen.getByRole('tab', { name: 'Duty / Mission' })).toHaveAttribute('aria-selected', 'true');
    });

    // Go to Flight Log, create a flight, toggle Simulator -> Aircraft and ensure UH-60L stays selected
    await user.click(screen.getAllByRole('button', { name: 'Flight Log' })[0]);
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Flight Log' })).toBeInTheDocument();
    });

    await user.click(screen.getAllByRole('button', { name: 'Add Flight' })[0]);
    await user.click(screen.getByRole('radio', { name: 'Simulator' }));
    expect(screen.getByLabelText('Simulator Variant')).toHaveValue('2B60L');
    await user.click(screen.getByRole('radio', { name: 'Aircraft' }));
    expect(screen.getByRole('combobox', { name: 'Aircraft' })).toHaveValue('UH-60L');

    await user.type(screen.getByLabelText(/Tail Number/i), '20-77777');
    await user.type(screen.getByLabelText(/Total Flight Time/i), '2.0');
    await user.type(screen.getByLabelText(/^Day/i), '2.0');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => {
      expect(screen.getByText(/20-77777/)).toBeInTheDocument();
    });

    // Return to Dashboard and verify Duty / Mission tab stayed selected & shows PI hours
    await user.click(screen.getAllByRole('button', { name: 'Dashboard' })[0]);
    await waitFor(() => {
      expect(screen.getByRole('tab', { name: 'Duty / Mission' })).toHaveAttribute('aria-selected', 'true');
    });
    expect(screen.getByText('PI - Pilot')).toBeInTheDocument();

    // Go back to Flight Log, edit the record, update total hours to 3.0, and save
    await user.click(screen.getAllByRole('button', { name: 'Flight Log' })[0]);
    await waitFor(() => {
      expect(screen.getByText(/20-77777/)).toBeInTheDocument();
    });
    await user.click(screen.getByRole('button', { name: /Edit UH-60L aircraft entry/i }));
    expect(screen.getByRole('heading', { name: 'Edit Flight Record' })).toBeInTheDocument();

    const totalInput = screen.getByLabelText(/Total Flight Time/i);
    const dayInput = screen.getByLabelText(/^Day/i);
    await user.clear(totalInput);
    await user.type(totalInput, '3.0');
    await user.clear(dayInput);
    await user.type(dayInput, '3.0');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => {
      expect(screen.getByText('3.0 hrs')).toBeInTheDocument();
    });

    // Re-open edit modal and permanently delete with confirmation
    await user.click(screen.getByRole('button', { name: /Edit UH-60L aircraft entry/i }));
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    expect(screen.getByRole('heading', { name: 'Delete Flight Record' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Delete' }));

    await waitFor(() => {
      expect(screen.getByText('No flight records found.')).toBeInTheDocument();
    });
  });

  it('switches default aircraft to AH-64E, displays Seat/NVS UI, and preserves historical data on switch back', async () => {
    const user = userEvent.setup();
    render(<App />);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Dashboard' })).toBeInTheDocument();
    });

    // Switch to AH-64E in Settings and apply airframe defaults
    await user.click(screen.getAllByRole('button', { name: 'Settings' })[0]);
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Settings' })).toBeInTheDocument();
    });
    await user.selectOptions(screen.getByLabelText('Default Aircraft'), 'AH-64E');
    expect(screen.getByRole('heading', { name: /Change Default Aircraft to AH-64E/i })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Apply Airframe Defaults' }));

    await waitFor(() => {
      expect(screen.getByLabelText('Front Seat Flight Min')).toBeInTheDocument();
    });

    // Log an AH-64E flight with Back Seat and NVS hours
    await user.click(screen.getAllByRole('button', { name: 'Flight Log' })[0]);
    await user.click(screen.getAllByRole('button', { name: 'Add Flight' })[0]);
    expect(screen.getByLabelText(/AH-64 Seat Position/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/^NVS/i)).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText(/AH-64 Seat Position/i), 'BACK_SEAT');
    await user.type(screen.getByLabelText(/Total Flight Time/i), '2.0');
    await user.type(screen.getByLabelText(/^NVS/i), '1.5');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => {
      expect(screen.getByText('Seat: Back Seat')).toBeInTheDocument();
    });
    expect(screen.getByText('NS: 1.5')).toBeInTheDocument();

    // Verify Dashboard displays AH-64 Semiannual Simulator card and Back Seat progress
    await user.click(screen.getAllByRole('button', { name: 'Dashboard' })[0]);
    await waitFor(() => {
      expect(screen.getByText('AH-64 Semiannual Simulator')).toBeInTheDocument();
    });
    expect(screen.getByText('AH-64 Back Seat Flight')).toBeInTheDocument();
    expect(screen.getByText('2.0 / 15.0 hrs')).toBeInTheDocument();

    // Switch back to UH-60L and confirm historical seat & NVS fields are preserved in IndexedDB
    await user.click(screen.getAllByRole('button', { name: 'Settings' })[0]);
    await user.selectOptions(screen.getByLabelText('Default Aircraft'), 'UH-60L');
    await user.click(screen.getByRole('button', { name: 'Apply Airframe Defaults' }));

    await waitFor(async () => {
      const stored = await db.flightEntries.toArray();
      expect(stored).toHaveLength(1);
      expect(stored[0].seatPosition).toBe('BACK_SEAT');
      expect(stored[0].nvsTenths).toBe(15);
    });
  });

  it('supports Admin custom requirement CRUD (including 0-day warning) and OAATS month editing', async () => {
    const user = userEvent.setup();
    render(<App />);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Dashboard' })).toBeInTheDocument();
    });

    await user.click(screen.getAllByRole('button', { name: 'Academics' })[0]);
    await user.click(await screen.findByRole('tab', { name: 'Admin' }));

    // Add custom admin requirement with 0-day warning threshold
    await user.click(screen.getByRole('button', { name: /Add Custom/i }));
    await user.type(screen.getByLabelText(/^Name/i), 'Security Clearance');
    await user.type(screen.getByLabelText(/^Description/i), 'Periodic reinvestigation');
    const warnInput = screen.getByLabelText(/Warning Threshold/i);
    await user.clear(warnInput);
    await user.type(warnInput, '0');
    await user.click(screen.getByRole('button', { name: 'Add' }));

    await waitFor(() => {
      expect(screen.getByText('Security Clearance')).toBeInTheDocument();
    });
    expect(screen.getByText('Warning: 0d')).toBeInTheDocument();

    // Delete custom admin requirement with confirmation
    await user.click(screen.getByRole('button', { name: 'Delete Security Clearance' }));
    expect(screen.getByRole('heading', { name: 'Delete Admin Requirement' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    await waitFor(() => {
      expect(screen.queryByText('Security Clearance')).not.toBeInTheDocument();
    });

    // Switch to OAATS tab, expand OCTOBER, and add a new class via Edit Entries modal
    await user.click(screen.getByRole('tab', { name: 'OAATS Checklist' }));
    await user.click(screen.getByText('OCTOBER'));
    await user.click(screen.getByRole('button', { name: /Edit Entries/i }));
    expect(screen.getByRole('heading', { name: 'Edit OCTOBER Entries' })).toBeInTheDocument();

    await user.type(screen.getByPlaceholderText('Class title...'), 'Night Ops Safety Brief');
    await user.click(screen.getByRole('button', { name: 'Add OAATS item' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => {
      expect(screen.getByText('Night Ops Safety Brief')).toBeInTheDocument();
    });
  });

  it('supports 0-day warning setting, lazy-loaded Excel import verification, and JSON backup restore modal', async () => {
    const user = userEvent.setup();
    render(<App />);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Dashboard' })).toBeInTheDocument();
    });

    await user.click(screen.getAllByRole('button', { name: 'Settings' })[0]);
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Settings' })).toBeInTheDocument();
    });

    // 1. Verify warningThresholdDays = 0 persists instead of reverting to 15
    const warnField = screen.getByLabelText('Warning (Days)');
    await user.clear(warnField);
    await user.type(warnField, '0');
    await user.click(screen.getByRole('button', { name: 'Apply Changes' }));

    await waitFor(async () => {
      const reqs = await db.requirementSettings.get(1);
      expect(reqs?.warningThresholdDays).toBe(0);
    });

    // 2. Test lazy-loaded Excel flight import verification & commit
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet([
      ['ACFT', 'DATE FLOWN', 'DUTY', 'CONDITION', 'MISSION', 'TIME FLOWN', 'TOTAL'],
      ['UH-60L', '2026-10-12', 'PI', 'D', 'T', 1.5, 99.9],
      ['UH-60L', '2026-10-12', 'PI', 'NG', 'T', 1.0, 99.9],
    ]);
    XLSX.utils.book_append_sheet(wb, ws, 'Flights');
    const xlsxBytes = new Uint8Array(XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as number[]);
    const xlsxFile = new File([xlsxBytes], 'flights.xlsx', {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    if (typeof xlsxFile.arrayBuffer !== 'function') {
      Object.defineProperty(xlsxFile, 'arrayBuffer', {
        value: async () => xlsxBytes.buffer,
      });
    }

    const flightFileInput = document.querySelector<HTMLInputElement>('input[accept=".pdf,.xlsx,.xlsm,.xls"]');
    expect(flightFileInput).not.toBeNull();
    fireEvent.change(flightFileInput!, { target: { files: [xlsxFile] } });

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Flight Import Verification' })).toBeInTheDocument();
    });
    expect(screen.getByText(/1 flight record\(s\) to create · 2\.5 total hrs/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Confirm & Import' }));

    await waitFor(() => {
      expect(screen.getByText(/Verified import: 1 record\(s\) committed/)).toBeInTheDocument();
    });

    // 3. Test JSON backup restore confirmation modal
    const backupObj = await createJsonBackup(db);
    await db.flightEntries.clear();
    expect(await db.flightEntries.count()).toBe(0);

    const backupJson = JSON.stringify(backupObj);
    const backupFile = new File([backupJson], 'backup.json', {
      type: 'application/json',
    });
    if (typeof backupFile.text !== 'function') {
      Object.defineProperty(backupFile, 'text', {
        value: async () => backupJson,
      });
    }
    const backupFileInput = document.querySelector<HTMLInputElement>('input[accept=".json,application/json"]');
    expect(backupFileInput).not.toBeNull();
    fireEvent.change(backupFileInput!, { target: { files: [backupFile] } });

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Confirm Backup Restore' })).toBeInTheDocument();
    });
    await user.click(screen.getByRole('button', { name: /Replace Local Data & Restore/i }));

    await waitFor(() => {
      expect(screen.getByText(/Restored PWA v2 backup: verified 1 flight record\(s\)/)).toBeInTheDocument();
    });
    expect(await db.flightEntries.count()).toBe(1);
  });
});
