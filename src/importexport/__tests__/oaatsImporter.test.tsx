import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { FlightTrackerDatabase } from '../../db/database';
import { seedDatabase } from '../../db/seed';
import { replaceAllOAATSDefinitions } from '../../repositories/oaatsRepository';
import { OaatsImportReviewModal } from '../../components/settings/ImportAndBackupModals';
import {
  cleanOaatsClassLabel,
  parseOaatsMonthToken,
  parseOaatsPositionedPages,
  parseOaatsTextLines,
} from '../oaatsImporter';
import type { PositionedPage, PositionedSpan } from '../oaatsPdfExtractor';

function makeLineSpans(
  words: Array<{ text: string; x0: number; x1: number }>,
  y0: number,
  y1: number
): PositionedSpan[] {
  return words.map((w) => ({ text: w.text, x0: w.x0, x1: w.x1, y0, y1 }));
}

function makePhraseSpans(
  text: string,
  startX: number,
  y0: number,
  y1: number,
  charWidth = 8,
  wordGap = 6
): PositionedSpan[] {
  const parts = text.split(/\s+/).filter(Boolean);
  let x = startX;
  return parts.map((word) => {
    const w = Math.max(8, word.length * charWidth);
    const span: PositionedSpan = { text: word, x0: x, x1: x + w, y0, y1 };
    x += w + wordGap;
    return span;
  });
}

describe('OAATS Flexible PDF Importer', () => {
  it('removes numerical parentheticals while preserving meaningful non-numeric course text', () => {
    expect(cleanOaatsClassLabel('Class one (2.0)')).toBe('Class one');
    expect(cleanOaatsClassLabel('Class two (1.5)')).toBe('Class two');
    expect(cleanOaatsClassLabel('Aviation Safety (3.0)')).toBe('Aviation Safety');
    expect(cleanOaatsClassLabel('Leadership Course (4.0)')).toBe('Leadership Course');
    expect(cleanOaatsClassLabel('Fort Pickett LAO (.5)')).toBe('Fort Pickett LAO');
    expect(cleanOaatsClassLabel('Hazard Communications (1.0 hrs)')).toBe('Hazard Communications');
    expect(cleanOaatsClassLabel('Mountain Operations (2 hours)')).toBe('Mountain Operations');
    expect(cleanOaatsClassLabel('FAA Line up and Wait (20)')).toBe('FAA Line up and Wait');

    // Clipped/OCR-truncated trailing hour tags from narrow columns
    expect(cleanOaatsClassLabel('Hazard Communications (1.C')).toBe('Hazard Communications');
    expect(cleanOaatsClassLabel('Hazard Communications (1c')).toBe('Hazard Communications');
    expect(cleanOaatsClassLabel('Motor Veh and Traf. Safety (-')).toBe('Motor Veh and Traf. Safety');
    expect(cleanOaatsClassLabel('“Air Mission Commander “1.0')).toBe('Air Mission Commander');
    expect(cleanOaatsClassLabel('| [Overwater Opns (1.0)')).toBe('Overwater Opns');

    // Meaningful non-numeric parentheticals must be preserved
    expect(cleanOaatsClassLabel('APR-39 (V)1/4 (1.0)')).toBe('APR-39 (V)1/4');
    expect(cleanOaatsClassLabel('Aviation Safety (Initial) (2.0)')).toBe('Aviation Safety (Initial)');
    expect(cleanOaatsClassLabel('CBRN (Mask & Suit)')).toBe('CBRN (Mask & Suit)');
  });

  it('recognizes month names with abbreviations, border artifacts, and minor typos without false positives', () => {
    expect(parseOaatsMonthToken('October')).toBe(10);
    expect(parseOaatsMonthToken('Sept.')).toBe(9);
    expect(parseOaatsMonthToken('Feburary')).toBe(2);
    expect(parseOaatsMonthToken('Febuary')).toBe(2);
    expect(parseOaatsMonthToken('[July')).toBe(7);
    expect(parseOaatsMonthToken('‘May')).toBe(5);
    expect(parseOaatsMonthToken('Sepember')).toBe(9);

    // Must not match numbers or unrelated words
    expect(parseOaatsMonthToken('10')).toBeNull();
    expect(parseOaatsMonthToken('1.0')).toBeNull();
    expect(parseOaatsMonthToken('Safety')).toBeNull();
    expect(parseOaatsMonthToken('Annual')).toBeNull();
    expect(parseOaatsMonthToken('Aeromedical')).toBeNull();
  });

  it('parses multi-column left-aligned calendar grids with NO Tab descriptions (Calendar 1 layout)', () => {
    const spans: PositionedSpan[] = [
      // Band 1 headers (left-aligned)
      ...makeLineSpans(
        [
          { text: 'October', x0: 130, x1: 215 },
          { text: 'November', x0: 420, x1: 525 },
          { text: 'December', x0: 710, x1: 815 },
        ],
        140,
        165
      ),
      // Row 1
      ...makePhraseSpans('Bloodborne Pathogens (1.0)', 132, 180, 200),
      ...makePhraseSpans('Hazard Communications (1.C', 420, 180, 200),
      ...makePhraseSpans('Personal Pro Equip (1.0)', 710, 180, 200),
      // Row 2
      ...makePhraseSpans('Defensive Driving', 132, 215, 235),
      ...makePhraseSpans('Cold Weather Opns (2.5)', 420, 215, 235),
      // Row 3 (only October has a 3rd class)
      ...makePhraseSpans('Altitude Physiology (1.5)', 132, 250, 270),
    ];

    const page: PositionedPage = {
      pageNumber: 1,
      width: 1200,
      height: 800,
      spans,
      rotationApplied: 90,
    };

    const preview = parseOaatsPositionedPages([page], {
      sourceFormat: 'PDF_OCR',
      usedOcr: true,
    });

    expect(preview.detectedLayout).toBe('CALENDAR_GRID');
    expect(preview.appliedRotations).toEqual([90]);
    expect(preview.items).toHaveLength(6);
    expect(preview.monthsCovered).toEqual([10, 11, 12]);
    expect(preview.missingTabCount).toBe(6);
    expect(preview.flaggedItems).toHaveLength(0);

    const oct = preview.items.filter((i) => i.monthValue === 10);
    expect(oct.map((i) => i.label)).toEqual([
      'Bloodborne Pathogens',
      'Defensive Driving',
      'Altitude Physiology',
    ]);
    expect(oct.every((i) => i.tabDescription === '')).toBe(true);

    const nov = preview.items.filter((i) => i.monthValue === 11);
    expect(nov.map((i) => i.label)).toEqual(['Hazard Communications', 'Cold Weather Opns']);
  });

  it('parses centered multi-column calendar grids with Class/Tab margin rows, typos, partial Tabs, and footers (Calendar 2 layout)', () => {
    const spans: PositionedSpan[] = [
      // Banner title above table
      ...makePhraseSpans('VAARNG AASF FY 27 OAATS CALENDAR', 400, 60, 95),
      // Centered month headers (including "Feburary" typo)
      ...makeLineSpans(
        [
          { text: 'October', x0: 220, x1: 320 },
          { text: 'Feburary', x0: 520, x1: 635 },
          { text: 'March', x0: 855, x1: 930 },
        ],
        200,
        230
      ),
      // Monthly hours subheader
      ...makeLineSpans(
        [
          { text: '4.0', x0: 230, x1: 255 },
          { text: 'hours', x0: 262, x1: 310 },
          { text: '4.5', x0: 540, x1: 565 },
          { text: 'hours', x0: 572, x1: 620 },
          { text: '4.5', x0: 855, x1: 880 },
          { text: 'hours', x0: 888, x1: 935 },
        ],
        240,
        258
      ),
      // Row 1: Class + Tab (March has NO Tab description!)
      ...makeLineSpans([{ text: 'Class', x0: 20, x1: 75 }], 280, 302),
      ...makePhraseSpans('Fort Pickett LAO (.5)', 120, 280, 302),
      ...makePhraseSpans('Aviation Fuel Opns (1.0)', 430, 280, 302),
      ...makePhraseSpans('Leadership Course (4.0)', 740, 280, 302),
      ...makeLineSpans([{ text: 'Tab', x0: 20, x1: 56 }], 315, 337),
      ...makePhraseSpans('*See ATIS Link below', 120, 315, 337),
      ...makePhraseSpans('Safety-Annual', 430, 315, 337),
      // Row 2: October has course + tab, February has orphan Tab with no course -> flagged!
      ...makeLineSpans([{ text: 'Class', x0: 20, x1: 75 }], 380, 402),
      ...makePhraseSpans('Aviation Safety (3.0)', 120, 380, 402),
      ...makeLineSpans([{ text: 'Tab', x0: 20, x1: 56 }], 415, 437),
      ...makePhraseSpans('Aeromedical', 120, 415, 437),
      ...makePhraseSpans('Orphan Tab Category', 430, 415, 437),
      // Footer URL & signature block (must be ignored)
      ...makePhraseSpans('https://armyeitaas.sharepoint-mil.us/teams/oaats', 100, 520, 540),
      ...makePhraseSpans('MATTHEW LEWIS', 800, 550, 570),
      ...makePhraseSpans('COL, AV, VAARNG', 800, 580, 600),
      ...makePhraseSpans('SAAO', 800, 610, 630),
    ];

    const page: PositionedPage = {
      pageNumber: 1,
      width: 1100,
      height: 700,
      spans,
      rotationApplied: 0,
    };

    const preview = parseOaatsPositionedPages([page], {
      sourceFormat: 'PDF_OCR',
      usedOcr: true,
    });

    expect(preview.detectedLayout).toBe('CALENDAR_GRID');
    expect(preview.items).toHaveLength(4);
    expect(preview.monthsCovered).toEqual([10, 2, 3]);
    expect(preview.missingTabCount).toBe(1);
    expect(preview.flaggedItems).toHaveLength(1);
    expect(preview.flaggedItems[0].text).toBe('Orphan Tab Category');

    expect(preview.items).toEqual([
      expect.objectContaining({
        monthValue: 10,
        label: 'Fort Pickett LAO',
        tabDescription: '*See ATIS Link below',
      }),
      expect.objectContaining({
        monthValue: 10,
        label: 'Aviation Safety',
        tabDescription: 'Aeromedical',
      }),
      expect.objectContaining({
        monthValue: 2,
        label: 'Aviation Fuel Opns',
        tabDescription: 'Safety-Annual',
      }),
      expect.objectContaining({
        monthValue: 3,
        label: 'Leadership Course',
        tabDescription: '',
      }),
    ]);
  });

  it('parses tabular list layouts with centered headers, partial tabs, and optional completion dates (List PDF layout)', () => {
    const spans: PositionedSpan[] = [
      // Centered column headers
      ...makeLineSpans(
        [
          { text: 'Month', x0: 140, x1: 205 },
          { text: 'Class', x0: 420, x1: 475 },
          { text: 'Tab', x0: 760, x1: 795 },
          { text: 'Description', x0: 803, x1: 910 },
          { text: 'Completed', x0: 1050, x1: 1140 },
        ],
        100,
        125
      ),
      // Row 1: Complete (Month + Class + Tab + Date)
      ...makePhraseSpans('October', 100, 145, 168),
      ...makePhraseSpans('Bloodborne Pathogens (1.0)', 300, 145, 168),
      ...makePhraseSpans('Safety-29 CFR & 1910', 680, 145, 168),
      ...makePhraseSpans('15 OCT 2026', 1040, 145, 168),
      // Row 2: Grouped month (blank Month carries October), Class + NO Tab + Date
      ...makePhraseSpans('Defensive Driving', 300, 185, 208),
      ...makePhraseSpans('2026-10-20', 1040, 185, 208),
      // Row 3: Month + Class + Tab, NO Date
      ...makePhraseSpans('June', 100, 225, 248),
      ...makePhraseSpans('Overwater Opns (1.0)', 300, 225, 248),
      ...makePhraseSpans('Avn Life Support Equipment', 680, 225, 248),
      // Row 4: Month + Class only (no Tab, no Date)
      ...makePhraseSpans('June', 100, 265, 288),
      ...makePhraseSpans('Custom Safety Brief (1.5)', 300, 265, 288),
    ];

    const page: PositionedPage = {
      pageNumber: 1,
      width: 1250,
      height: 800,
      spans,
      rotationApplied: 0,
    };

    const preview = parseOaatsPositionedPages([page], {
      sourceFormat: 'PDF_DIGITAL',
      usedOcr: false,
    });

    expect(preview.detectedLayout).toBe('TABLE');
    expect(preview.items).toHaveLength(4);
    expect(preview.missingTabCount).toBe(2);

    expect(preview.items[0]).toMatchObject({
      monthValue: 10,
      label: 'Bloodborne Pathogens',
      tabDescription: 'Safety-29 CFR & 1910',
      completionDate: '2026-10-15',
      isChecked: true,
    });
    expect(preview.items[1]).toMatchObject({
      monthValue: 10,
      label: 'Defensive Driving',
      tabDescription: '',
      completionDate: '2026-10-20',
      isChecked: true,
    });
    expect(preview.items[2]).toMatchObject({
      monthValue: 6,
      label: 'Overwater Opns',
      tabDescription: 'Avn Life Support Equipment',
      completionDate: null,
      isChecked: false,
    });
    expect(preview.items[3]).toMatchObject({
      monthValue: 6,
      label: 'Custom Safety Brief',
      tabDescription: '',
      completionDate: null,
      isChecked: false,
    });
  });

  it('handles sequential freeform lists, partial info, unusual spacing, and flags unassigned courses without failing', () => {
    const { items, flaggedItems } = parseOaatsTextLines(
      [
        'Unassigned Orphan Course (1.0)',
        'Course With Date Only (2.0)  03/14/2026',
        'November - 4.5 hours',
        '  •  Cold Weather Ops (2.5)  |  Annual Aircrew',
        '  2. Exogenous Factors (1.5)',
        'December: Personal Pro Equip (1.0) Safety-29 CFR & 1910',
      ],
      1
    );

    expect(flaggedItems).toHaveLength(1);
    expect(flaggedItems[0].text).toBe('Unassigned Orphan Course (1.0)');

    expect(items).toHaveLength(4);
    // Date-only course infers March (month 3) from 03/14/2026
    expect(items[0]).toMatchObject({
      monthValue: 3,
      label: 'Course With Date Only',
      tabDescription: '',
      completionDate: '2026-03-14',
    });
    expect(items[1]).toMatchObject({
      monthValue: 11,
      label: 'Cold Weather Ops',
      tabDescription: 'Annual Aircrew',
    });
    expect(items[2]).toMatchObject({
      monthValue: 11,
      label: 'Exogenous Factors',
      tabDescription: '',
    });
    expect(items[3]).toMatchObject({
      monthValue: 12,
      label: 'Personal Pro Equip',
      tabDescription: 'Safety-29 CFR & 1910',
    });
  });

  it('deduplicates repeated courses within the same month and avoids duplicates when importing twice', async () => {
    const testDb = new FlightTrackerDatabase(`OaatsDupTest_${Date.now()}`);
    await seedDatabase(testDb);

    const spans: PositionedSpan[] = [
      ...makeLineSpans(
        [
          { text: 'Month', x0: 100, x1: 165 },
          { text: 'Class', x0: 300, x1: 355 },
          { text: 'Tab', x0: 600, x1: 635 },
        ],
        80,
        100
      ),
      ...makePhraseSpans('October', 100, 120, 140),
      ...makePhraseSpans('Aviation Safety (2.0)', 300, 120, 140),
      ...makePhraseSpans('October', 100, 155, 175),
      ...makePhraseSpans('Aviation Safety (2.0)', 300, 155, 175),
      ...makePhraseSpans('Safety-Annual', 600, 155, 175),
    ];

    const preview = parseOaatsPositionedPages([
      { pageNumber: 1, width: 900, height: 400, spans, rotationApplied: 0 },
    ]);

    expect(preview.items).toHaveLength(1);
    expect(preview.duplicateCountRemoved).toBe(1);
    // Merged missing Tab from the duplicate row
    expect(preview.items[0].tabDescription).toBe('Safety-Annual');

    // Committing the same import twice must never create duplicate records
    await replaceAllOAATSDefinitions(preview.items, testDb);
    await replaceAllOAATSDefinitions(preview.items, testDb);
    const stored = await testDb.oaatsItems.toArray();
    expect(stored).toHaveLength(1);
    expect(stored[0].label).toBe('Aviation Safety');
    expect(stored[0].tabDescription).toBe('Safety-Annual');

    await testDb.delete();
  });

  it('renders parsed courses, missing-Tab notes, and flagged entries in OaatsImportReviewModal before committing', async () => {
    const user = userEvent.setup();
    let confirmed = false;

    render(
      <OaatsImportReviewModal
        preview={{
          items: [
            {
              monthValue: 10,
              sortOrder: 0,
              label: 'Bloodborne Pathogens',
              tabDescription: '',
              completionDate: null,
              isChecked: false,
            },
            {
              monthValue: 11,
              sortOrder: 0,
              label: 'Cold Weather Opns',
              tabDescription: 'Annual Aircrew',
              completionDate: '2026-11-05',
              isChecked: true,
            },
          ],
          monthsCovered: [10, 11],
          warnings: ['1 course had no Tab description and will be imported with a blank Tab field.'],
          flaggedItems: [
            {
              text: 'Ambiguous Entry',
              reason: 'Could not determine which month this course belongs to.',
              monthValue: null,
            },
          ],
          sourceFormat: 'PDF_OCR',
          detectedLayout: 'CALENDAR_GRID',
          usedOcr: true,
          appliedRotations: [90],
          missingTabCount: 1,
        }}
        onConfirm={async () => {
          confirmed = true;
        }}
        onCancel={() => {}}
      />
    );

    expect(screen.getByText(/2 classes across 2 month\(s\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Auto-rotated 90°/i)).toBeInTheDocument();
    expect(screen.getByText('Bloodborne Pathogens')).toBeInTheDocument();
    expect(screen.getByText('No Tab')).toBeInTheDocument();
    expect(screen.getByText('Cold Weather Opns')).toBeInTheDocument();
    expect(screen.getByText(/Annual Aircrew · Completed 05 NOV 2026/i)).toBeInTheDocument();
    expect(screen.getByText('Ambiguous Entry')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Replace Checklist' }));
    expect(confirmed).toBe(true);
  });
});
