import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import * as XLSX from 'xlsx';
import { App } from '../../App';
import { db } from '../../db/database';
import { resetDatabase } from '../../db/seed';
import { addDays, formatShortMilitaryDate, todayIsoDate } from '../../domain/services/dateUtils';
import { createJsonBackup } from '../../importexport/jsonBackupService';

describe('Army Aviation Flight Tracker PWA UI Flows', () => {
  beforeEach(async () => {
    await resetDatabase(db);
    document.documentElement.classList.remove('dark');
    document.documentElement.removeAttribute('data-theme');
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

    // 2. Verify Flight Log uses custom Black Hawk outline icon (currentColor) and navigate to Flight Log
    const flightLogNavButtons = screen.getAllByRole('button', { name: 'Flight Log' });
    const blackHawkIcons = screen.getAllByTestId('black-hawk-icon');
    expect(blackHawkIcons.length).toBe(flightLogNavButtons.length);
    for (const icon of blackHawkIcons) {
      expect(icon.getAttribute('fill')).toBe('none');
      expect(icon.getAttribute('stroke')).toBe('currentColor');
    }

    await user.click(flightLogNavButtons[0]);
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Flight Log' })).toBeInTheDocument();
    });

    await user.click(screen.getAllByRole('button', { name: 'Add Flight' })[0]);
    expect(screen.getByRole('heading', { name: 'New Flight Record' })).toBeInTheDocument();

    await user.type(screen.getByLabelText(/Tail Number/i), '20-99100');
    // Total Flight Time is auto-calculated (no editable total input)
    expect(screen.queryByLabelText(/Total Flight Time \(Hours/i)).not.toBeInTheDocument();
    await user.type(screen.getByLabelText(/^Day/i), '1.5');
    await user.type(screen.getByLabelText(/^NVG/i), '1.0');
    expect(screen.getByTestId('calculated-total-time')).toHaveTextContent('2.5 hrs');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => {
      expect(screen.getByText(/20-99100/)).toBeInTheDocument();
    });
    expect(screen.getByText('2.5 hrs')).toBeInTheDocument();
    expect(screen.getByTestId('flight-log-summary')).toHaveTextContent('1 Record | 2.5 Hours');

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

    // 3. Return to Dashboard and verify totals, compact subtext, Annual labels, series label, & currencies updated
    await user.click(screen.getAllByRole('button', { name: 'Dashboard' })[0]);
    await waitFor(() => {
      expect(screen.getByText('2.5 / 48.0 hrs')).toBeInTheDocument();
    });
    expect(screen.queryByText(/Active Semiannual:/i)).not.toBeInTheDocument();
    expect(screen.getByText('Flight: 2.5 + Sim: 0.0')).toBeInTheDocument();
    expect(screen.getByText('H/Wx Hours')).toBeInTheDocument();
    expect(screen.queryByText(/H:\s*0\.0\s*\|\s*Wx:\s*0\.0/)).not.toBeInTheDocument();
    expect(screen.getByText('1.0 / 9.0 hrs')).toBeInTheDocument();
    expect(screen.getByText('Night Hours')).toBeInTheDocument();
    expect(screen.getByText('Total Simulator Time')).toBeInTheDocument();
    expect(screen.queryByText('Night Hours (Annual)')).not.toBeInTheDocument();
    expect(screen.queryByText('Total Simulator Time (Annual)')).not.toBeInTheDocument();
    expect(screen.getByText('UH-60M/V')).toBeInTheDocument();

    // Verify currency cards replace lookback rules with calculated expiration date ("Expires: DD MMM", no year)
    const expectedShortExp = formatShortMilitaryDate(addDays(todayIsoDate(), 60));
    const currenciesSection = screen.getByRole('region', { name: 'Flight Currencies' });
    expect(within(currenciesSection).getAllByText(new RegExp(`Expires: ${expectedShortExp}$`))).toHaveLength(2);
    expect(within(currenciesSection).queryByText(/lookback/i)).not.toBeInTheDocument();
    expect(within(currenciesSection).queryByText(/in \d+d/i)).not.toBeInTheDocument();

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

    await user.click(screen.getByRole('tab', { name: 'OAATS' }));
    expect(screen.getByRole('heading', { name: 'OAATS Checklist' })).toBeInTheDocument();
    expect(screen.getByText('Fiscal Year')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Import$/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reset All' })).toBeInTheDocument();
    expect(screen.getByText('OCTOBER')).toBeInTheDocument();
    expect(screen.getByText('SEPTEMBER')).toBeInTheDocument();

    // 5. Navigate to Settings and switch Theme across Dark, Olive & Brass, and Light
    await user.click(screen.getAllByRole('button', { name: 'Settings' })[0]);
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Settings' })).toBeInTheDocument();
    });

    const themeSelect = screen.getByLabelText('Theme');
    await user.selectOptions(themeSelect, 'DARK');
    await waitFor(() => {
      expect(document.documentElement.classList.contains('dark')).toBe(true);
      expect(document.documentElement.getAttribute('data-theme')).toBeNull();
    });

    await user.selectOptions(themeSelect, 'OLIVE_BRASS');
    await waitFor(() => {
      expect(document.documentElement.getAttribute('data-theme')).toBe('olive-brass');
      expect(document.documentElement.classList.contains('dark')).toBe(false);
    });

    await user.selectOptions(themeSelect, 'LIGHT');
    await waitFor(() => {
      expect(document.documentElement.getAttribute('data-theme')).toBeNull();
      expect(document.documentElement.classList.contains('dark')).toBe(false);
    });
  });

  it('edits and deletes a flight record with confirmation, preserves UH-60M across simulator toggle, and persists Dashboard summary tab', async () => {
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

    // Go to Flight Log, create a flight, toggle Simulator -> Aircraft and ensure UH-60M stays selected
    await user.click(screen.getAllByRole('button', { name: 'Flight Log' })[0]);
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Flight Log' })).toBeInTheDocument();
    });

    await user.click(screen.getAllByRole('button', { name: 'Add Flight' })[0]);
    await user.click(screen.getByRole('radio', { name: 'Simulator' }));
    expect(screen.getByLabelText('Simulator Variant')).toHaveValue('2B60M');
    await user.click(screen.getByRole('radio', { name: 'Aircraft' }));
    expect(screen.getByRole('combobox', { name: 'Aircraft' })).toHaveValue('UH-60M');

    await user.type(screen.getByLabelText(/Tail Number/i), '20-77777');
    await user.type(screen.getByLabelText(/^Day/i), '2.0');
    expect(screen.getByTestId('calculated-total-time')).toHaveTextContent('2.0 hrs');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => {
      expect(screen.getByText(/20-77777/)).toBeInTheDocument();
    });

    // Return to Dashboard and verify Duty / Mission tab stayed selected & shows two-letter PI code (no full title)
    await user.click(screen.getAllByRole('button', { name: 'Dashboard' })[0]);
    await waitFor(() => {
      expect(screen.getByRole('tab', { name: 'Duty / Mission' })).toHaveAttribute('aria-selected', 'true');
    });
    const summarySection = screen.getByRole('region', { name: 'Flight Hours Summary' });
    expect(within(summarySection).getByText('PI')).toBeInTheDocument();
    expect(within(summarySection).queryByText('PI - Pilot')).not.toBeInTheDocument();

    // Go back to Flight Log, edit the record, update Day hours to 3.0, and verify total auto-recalculates on save
    await user.click(screen.getAllByRole('button', { name: 'Flight Log' })[0]);
    await waitFor(() => {
      expect(screen.getByText(/20-77777/)).toBeInTheDocument();
    });
    await user.click(screen.getByRole('button', { name: /Edit UH-60M aircraft entry/i }));
    expect(screen.getByRole('heading', { name: 'Edit Flight Record' })).toBeInTheDocument();

    const dayInput = screen.getByLabelText(/^Day/i);
    await user.clear(dayInput);
    await user.type(dayInput, '3.0');
    expect(screen.getByTestId('calculated-total-time')).toHaveTextContent('3.0 hrs');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => {
      expect(screen.getByText('3.0 hrs')).toBeInTheDocument();
    });

    // Re-open edit modal and permanently delete with confirmation
    await user.click(screen.getByRole('button', { name: /Edit UH-60M aircraft entry/i }));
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
    await user.type(screen.getByLabelText(/^Day/i), '0.5');
    await user.type(screen.getByLabelText(/^NVS/i), '1.5');
    expect(screen.getByTestId('calculated-total-time')).toHaveTextContent('2.0 hrs');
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
    await user.click(screen.getByRole('tab', { name: 'OAATS' }));
    await user.click(screen.getByText('OCTOBER'));
    expect(screen.getByText('Safety-29 CFR & 1910')).toBeInTheDocument();
    expect(screen.queryByText('(Safety-29 CFR & 1910)')).not.toBeInTheDocument();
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

  it('hides disabled iteration counters in Flight Entry, confirms custom currency deletion, and clears stale custom simulator names', async () => {
    const user = userEvent.setup();
    render(<App />);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Dashboard' })).toBeInTheDocument();
    });

    // 1. Go to Settings, disable Hoist iteration counter, and add/delete a custom currency with confirmation
    await user.click(screen.getAllByRole('button', { name: 'Settings' })[0]);
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Settings' })).toBeInTheDocument();
    });

    await user.click(screen.getByRole('switch', { name: 'Enable Hoist counter' }));
    await waitFor(async () => {
      const counters = await db.iterationCounterDefinitions.toArray();
      expect(counters.every((c) => !c.isEnabled)).toBe(true);
    });

    await user.click(screen.getByRole('button', { name: /Add Currency/i }));
    await user.type(screen.getByLabelText(/Currency Name/i), 'Hood Currency');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => {
      expect(screen.getByText('Hood Currency')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: 'Delete Hood Currency' }));
    expect(screen.getByRole('heading', { name: 'Delete Currency Card' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.getByText('Hood Currency')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Delete Hood Currency' }));
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    await waitFor(() => {
      expect(screen.queryByText('Hood Currency')).not.toBeInTheDocument();
    });

    // 2. Open New Flight Record: verify Iteration Counters section is hidden when all counters are disabled
    await user.click(screen.getAllByRole('button', { name: 'Flight Log' })[0]);
    await user.click(screen.getAllByRole('button', { name: 'Add Flight' })[0]);
    expect(screen.queryByText('Iteration Counters')).not.toBeInTheDocument();

    // 3. Enter a custom simulator name for UH-72B, switch to standard 2B60L, save, and verify customSimulatorName is cleared
    await user.click(screen.getByRole('radio', { name: 'Simulator' }));
    await user.selectOptions(screen.getByLabelText('Simulator Variant'), 'UH-72B');
    await user.type(screen.getByLabelText(/Simulator Model \/ Name/i), 'Lakota FTD');
    await user.selectOptions(screen.getByLabelText(/Associated Aircraft \/ Known Simulator Variant/i), '2B60L');
    await user.type(screen.getByLabelText(/^Day/i), '1.5');
    expect(screen.getByTestId('calculated-total-time')).toHaveTextContent('1.5 hrs');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(async () => {
      const flights = await db.flightEntries.toArray();
      expect(flights).toHaveLength(1);
      expect(flights[0].aircraftType).toBe('2B60L');
      expect(flights[0].customSimulatorName).toBe('');
      expect(flights[0].totalTenths).toBe(15);
    });
  });

  it('supports HH-60L/HH-60M/MV-75, custom aircraft entry, filtered Flight Log total hours, legacy total preservation/recalculation, and Share App section', async () => {
    const user = userEvent.setup();

    // Seed a legacy record whose stored total (2.5h) differs from its condition sum (1.5h)
    await db.flightEntries.add({
      date: '2026-10-10',
      recordType: 'AIRCRAFT',
      aircraftType: 'HH-60L',
      customSimulatorName: '',
      tailNumber: '20-11111',
      dutyPosition: 'PC',
      missionSymbol: 'T',
      totalTenths: 25,
      dayTenths: 15,
      nightTenths: 0,
      nvgTenths: 0,
      wxTenths: 0,
      hoodTenths: 0,
      nvsTenths: 0,
      seatPosition: 'NONE',
      isExtension: false,
      iterations: {},
      departure: '',
      destination: '',
      remarks: 'Legacy discrepancy record',
    });

    render(<App />);
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Dashboard' })).toBeInTheDocument();
    });

    // 0. On initial load with no custom aircraft, Settings hides the Custom Aircraft card section
    // while keeping "Custom Aircraft..." in the Default Aircraft dropdown
    await user.click(screen.getAllByRole('button', { name: 'Settings' })[0]);
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Settings' })).toBeInTheDocument();
    });
    expect(screen.queryByRole('heading', { name: 'Custom Aircraft' })).not.toBeInTheDocument();
    expect(
      Array.from(screen.getByLabelText('Default Aircraft').querySelectorAll('option')).map(
        (o) => o.textContent
      )
    ).toContain('Custom Aircraft...');

    // 1. Flight Log displays untouched legacy total (2.5 Hours) and allows adding a custom aircraft flight
    await user.click(screen.getAllByRole('button', { name: 'Flight Log' })[0]);
    await waitFor(() => {
      expect(screen.getByTestId('flight-log-summary')).toHaveTextContent('1 Record | 2.5 Hours');
    });

    await user.click(screen.getAllByRole('button', { name: 'Add Flight' })[0]);
    const acftSelect = screen.getByRole('combobox', { name: 'Aircraft' });
    expect(Array.from(acftSelect.querySelectorAll('option')).map((o) => o.textContent)).toEqual(
      expect.arrayContaining(['HH-60L', 'HH-60M', 'MV-75', 'Custom Aircraft...'])
    );

    // Choose Custom Aircraft..., enter "  Bell 407  ", add, log Day + Night + Wx + Hood
    await user.selectOptions(acftSelect, '__CUSTOM_AIRCRAFT__');
    await user.type(screen.getByLabelText(/Enter Custom Aircraft Designation/i), '  Bell 407  ');
    await user.click(screen.getByRole('button', { name: /^Add$/i }));
    await waitFor(() => {
      expect(screen.getByRole('combobox', { name: 'Aircraft' })).toHaveValue('Bell 407');
    });

    await user.type(screen.getByLabelText(/^Day/i), '1.1');
    await user.type(screen.getByLabelText(/^Night/i), '0.4');
    await user.type(screen.getByLabelText(/^Wx/i), '0.3');
    await user.type(screen.getByLabelText(/^Hood/i), '0.2');
    expect(screen.getByTestId('calculated-total-time')).toHaveTextContent('2.0 hrs');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => {
      expect(screen.getByTestId('flight-log-summary')).toHaveTextContent('2 Records | 4.5 Hours');
    });

    // 2. Verify Flight Log filters dynamically update both record count and total hours
    await user.click(screen.getByRole('button', { name: 'Toggle filters' }));
    await user.selectOptions(screen.getByLabelText('Aircraft / Simulator'), 'Bell 407');
    expect(screen.getByTestId('flight-log-summary')).toHaveTextContent('1 Record | 2.0 Hours');

    await user.selectOptions(screen.getByLabelText('Aircraft / Simulator'), 'HH-60L');
    expect(screen.getByTestId('flight-log-summary')).toHaveTextContent('1 Record | 2.5 Hours');

    await user.click(screen.getByRole('button', { name: 'Reset Filters' }));
    expect(screen.getByTestId('flight-log-summary')).toHaveTextContent('2 Records | 4.5 Hours');

    // 3. Edit the legacy record and save -> recalculates total from condition fields (1.5h)
    await user.click(screen.getByRole('button', { name: /Edit HH-60L aircraft entry/i }));
    expect(screen.getByText(/Previously stored total was 2\.5 hrs/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => {
      expect(screen.getByTestId('flight-log-summary')).toHaveTextContent('2 Records | 3.5 Hours');
    });

    // 4. Settings: verify Custom Aircraft list now appears on card (since Bell 407 was added),
    // HH-60L/HH-60M/MV-75 + Bell 407 appear in Default Aircraft, unconfigured Dashboard state, and Share App pop-up
    await user.click(screen.getAllByRole('button', { name: 'Settings' })[0]);
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Settings' })).toBeInTheDocument();
    });
    expect(screen.getByRole('heading', { name: 'Custom Aircraft' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Remove Bell 407' })).toBeInTheDocument();

    const defaultAcftSelect = screen.getByLabelText('Default Aircraft');
    expect(Array.from(defaultAcftSelect.querySelectorAll('option')).map((o) => o.textContent)).toEqual(
      expect.arrayContaining(['HH-60L', 'HH-60M', 'MV-75', 'Bell 407', 'Custom Aircraft...'])
    );

    // Switch default aircraft to MV-75 and apply airframe defaults -> graceful unconfigured Dashboard card
    await user.selectOptions(defaultAcftSelect, 'MV-75');
    await user.click(screen.getByRole('button', { name: 'Apply Airframe Defaults' }));

    // Verify Share App button lives inside the About card (no standalone Share App card) alongside version + README viewer
    expect(screen.queryByRole('region', { name: 'Share App' })).not.toBeInTheDocument();
    const aboutSection = screen.getByRole('region', { name: 'About' });
    expect(screen.getByTestId('app-version')).toHaveTextContent(/^v\d+\.\d+\.\d+/);
    expect(within(aboutSection).getByRole('button', { name: /Share App/i })).toBeInTheDocument();
    expect(within(aboutSection).getByRole('button', { name: 'README' })).toBeInTheDocument();
    expect(within(aboutSection).queryByRole('button', { name: /Read App README/i })).not.toBeInTheDocument();

    await user.click(within(aboutSection).getByRole('button', { name: 'README' }));
    expect(await screen.findByTestId('app-readme-content')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog', { name: 'App README' })).not.toBeInTheDocument();

    // Verify Share App QR code is hidden until clicking Share App inside the About card
    expect(screen.queryByTestId('share-app-qr')).not.toBeInTheDocument();
    await user.click(within(aboutSection).getByRole('button', { name: /Share App/i }));
    expect(await screen.findByTestId('share-app-qr')).toBeInTheDocument();
    expect(screen.getByLabelText('Website Address')).toHaveValue(
      'https://army-flight-tracker.stevequestionmark.workers.dev'
    );
    await user.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByTestId('share-app-qr')).not.toBeInTheDocument();

    await user.click(screen.getAllByRole('button', { name: 'Dashboard' })[0]);
    await waitFor(() => {
      expect(screen.getByText('NOT CONFIGURED')).toBeInTheDocument();
    });
    expect(screen.getByText(/No semiannual requirements are configured for MV-75/i)).toBeInTheDocument();
  });

  it('tracks CP flight time only in total time and excludes it from Dashboard minimums and currencies', async () => {
    const user = userEvent.setup();
    await db.flightEntries.add({
      date: todayIsoDate(),
      recordType: 'AIRCRAFT',
      aircraftType: 'UH-60M',
      customSimulatorName: '',
      tailNumber: '20-55555',
      dutyPosition: 'CP',
      missionSymbol: 'T',
      totalTenths: 30,
      dayTenths: 10,
      nightTenths: 10,
      nvgTenths: 10,
      wxTenths: 0,
      hoodTenths: 0,
      nvsTenths: 0,
      seatPosition: 'NONE',
      isExtension: false,
      iterations: { Hoist: 2 },
      departure: '',
      destination: '',
      remarks: 'Co-pilot flight',
    });

    render(<App />);
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Dashboard' })).toBeInTheDocument();
    });

    // Minimums stay at 0.0 hrs (CP excluded)
    const semiSection = screen.getByRole('region', { name: 'Semiannual Requirements' });
    expect(within(semiSection).getByText('0.0 / 48.0 hrs')).toBeInTheDocument();
    expect(within(semiSection).getByText('0.0 / 9.0 hrs')).toBeInTheDocument();

    const annualSection = screen.getByRole('region', { name: 'Annual Requirements' });
    expect(within(annualSection).getByText('0.0 / 2.0 hrs')).toBeInTheDocument();

    // All currencies remain EXPIRED with no qualifying activity (CP excluded)
    const currenciesSection = screen.getByRole('region', { name: 'Flight Currencies' });
    expect(within(currenciesSection).getAllByText('EXPIRED')).toHaveLength(3);
    expect(within(currenciesSection).getAllByText('No qualifying activity')).toHaveLength(3);

    // Total Time and Duty / Mission DO include CP (showing two-letter "CP" identifier)
    const summarySection = screen.getByRole('region', { name: 'Flight Hours Summary' });
    expect(within(summarySection).getAllByText('3.0 hrs').length).toBeGreaterThanOrEqual(2);

    await user.click(screen.getByRole('tab', { name: 'Duty / Mission' }));
    await waitFor(() => {
      expect(within(summarySection).getByText('CP')).toBeInTheDocument();
    });
    expect(within(summarySection).queryByText('CP - Co-Pilot')).not.toBeInTheDocument();
    expect(within(summarySection).getAllByText('3.0 hrs').length).toBeGreaterThanOrEqual(2);
  });

  it('updates flight currencies and annual academic expirations when Warning (Days) changes, and supports adding/deleting CBAT-O entries', async () => {
    const user = userEvent.setup();
    const today = todayIsoDate();

    // Seed a flight 40 days ago (20 days remaining on 60-day Overall Flight & NVG lookback)
    await db.flightEntries.add({
      date: addDays(today, -40),
      recordType: 'AIRCRAFT',
      aircraftType: 'UH-60M',
      customSimulatorName: '',
      tailNumber: '20-40404',
      dutyPosition: 'PI',
      missionSymbol: 'T',
      totalTenths: 20,
      dayTenths: 10,
      nightTenths: 0,
      nvgTenths: 10,
      wxTenths: 0,
      hoodTenths: 0,
      nvsTenths: 0,
      seatPosition: 'NONE',
      isExtension: false,
      iterations: {},
      departure: '',
      destination: '',
      remarks: 'Currency warning test',
    });

    // Seed Annual Academics:
    // - CBRN Flight completed today -> COMPLETE
    // - ACT-E completed 345 days ago (~20 days until 1-year expiration) -> COMPLETE at 15d warning, WARNING at 25d warning
    // - HIRTA completed 400 days ago -> EXPIRED
    await db.academicItems.put({
      id: 'ANNUAL_CBRN_FLIGHT',
      category: 'ANNUAL_ACADEMICS',
      title: 'CBRN Flight',
      completionDate: today,
      remarks: '',
    });
    await db.academicItems.put({
      id: 'ANNUAL_ACT_E',
      category: 'ANNUAL_ACADEMICS',
      title: 'ACT-E',
      completionDate: addDays(today, -345),
      remarks: '',
    });
    await db.academicItems.put({
      id: 'ANNUAL_HIRTA',
      category: 'ANNUAL_ACADEMICS',
      title: 'HIRTA',
      completionDate: addDays(today, -400),
      remarks: '',
    });

    render(<App />);
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Dashboard' })).toBeInTheDocument();
    });

    // At default 15d warning, 20d remaining -> Overall Flight & NVG are CURRENT (green)
    const currenciesSection = screen.getByRole('region', { name: 'Flight Currencies' });
    expect(within(currenciesSection).getAllByText('CURRENT')).toHaveLength(2);
    expect(within(currenciesSection).queryByText('WARNING')).not.toBeInTheDocument();

    // Check Annual Academics at 15d warning: CBRN Flight & ACT-E are COMPLETE, HIRTA is EXPIRED
    await user.click(screen.getAllByRole('button', { name: 'Academics' })[0]);
    await user.click(await screen.findByRole('tab', { name: 'Annual' }));
    expect(screen.getAllByText('COMPLETE')).toHaveLength(2);
    expect(screen.getByText('EXPIRED')).toBeInTheDocument();
    expect(screen.queryByText('WARNING')).not.toBeInTheDocument();

    // Edit CBAT-O entries: add a custom item and remove an existing one
    await user.click(screen.getByText('CBAT-O Checklist'));
    await user.click(screen.getByRole('button', { name: /Edit Entries/i }));
    expect(screen.getByRole('heading', { name: 'Edit CBAT-O Entries' })).toBeInTheDocument();

    await user.type(screen.getByPlaceholderText('Checklist item title...'), 'CIRCM Systems');
    await user.click(screen.getByRole('button', { name: 'Add CBAT-O item' }));
    await user.click(screen.getByRole('button', { name: 'Remove AVR-2B' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => {
      expect(screen.getByText('CIRCM Systems')).toBeInTheDocument();
    });
    expect(screen.queryByText('AVR-2B')).not.toBeInTheDocument();

    // Raise Settings Warning (Days) from 15 to 25 and apply changes
    await user.click(screen.getAllByRole('button', { name: 'Settings' })[0]);
    const warnField = await screen.findByLabelText('Warning (Days)');
    await user.clear(warnField);
    await user.type(warnField, '25');
    await user.click(screen.getByRole('button', { name: 'Apply Changes' }));

    await waitFor(async () => {
      const currencies = await db.currencyDefinitions.toArray();
      expect(currencies.every((c) => c.warningThresholdDays === 25)).toBe(true);
    });

    // Dashboard currencies (20d remaining <= 25d warning) immediately switch to WARNING
    await user.click(screen.getAllByRole('button', { name: 'Dashboard' })[0]);
    await waitFor(() => {
      const updatedCurrencies = screen.getByRole('region', { name: 'Flight Currencies' });
      expect(within(updatedCurrencies).getAllByText('WARNING')).toHaveLength(2);
    });

    // Annual Academics (ACT-E ~20d remaining <= 25d warning) immediately switches to WARNING
    await user.click(screen.getAllByRole('button', { name: 'Academics' })[0]);
    await user.click(await screen.findByRole('tab', { name: 'Annual' }));
    expect(screen.getByText('WARNING')).toBeInTheDocument();
    expect(screen.getAllByText('COMPLETE')).toHaveLength(1);
    expect(screen.getByText('EXPIRED')).toBeInTheDocument();

    // Verify Flight Log search input carries pl-10 clearance for the magnifying glass icon
    await user.click(screen.getAllByRole('button', { name: 'Flight Log' })[0]);
    const searchInput = await screen.findByLabelText('Search flights');
    expect(searchInput.className).toContain('pl-10');
  });
});
