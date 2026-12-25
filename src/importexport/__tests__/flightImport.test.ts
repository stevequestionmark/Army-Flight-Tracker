import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import type { SeatPosition } from '../../domain/models/aviation';
import {
  extractFlightsFromExcel,
  inspectExcelWorkbook,
} from '../excelFlightExtractor';
import {
  applyAH64SeatsAndValidate,
  processAndGroupRows,
} from '../flightImportGrouper';
import type { RawImportRow } from '../flightImportModels';
import { cleanOaatsClassLabel, parseOaatsExcel } from '../oaatsImporter';
import { parseLinesToRows, parsePdfPagesToRows } from '../pdfFlightExtractor';

function createExcelBuffer(sheets: Record<string, unknown[][]>): ArrayBuffer {
  const wb = XLSX.utils.book_new();
  for (const [name, rows] of Object.entries(sheets)) {
    const ws = XLSX.utils.aoa_to_sheet(rows);
    XLSX.utils.book_append_sheet(wb, ws, name);
  }
  const out = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
  return out;
}

describe('Flight Import Grouping, PDF & Excel Extractors', () => {
  it('groups strictly by Date + Aircraft + Duty + Mission and separates different Missions', () => {
    // Section 12 exact specification example:
    // 01 OCT 2026 | UH-60L | PI | T | Day | 1.2
    // 01 OCT 2026 | UH-60L | PI | T | Night | 0.8
    // 01 OCT 2026 | UH-60L | PI | C | Day | 1.0
    const rows: RawImportRow[] = [
      { rowNumber: 1, dateStr: '01 OCT 2026', acftStr: 'UH-60L', dutyStr: 'PI', conditionStr: 'Day', missionStr: 'T', timeFlownStr: '1.2', totalStr: '99.9' },
      { rowNumber: 2, dateStr: '01 OCT 2026', acftStr: 'UH-60L', dutyStr: 'PI', conditionStr: 'Night', missionStr: 'T', timeFlownStr: '0.8', totalStr: '88.8' },
      { rowNumber: 3, dateStr: '01 OCT 2026', acftStr: 'UH-60L', dutyStr: 'PI', conditionStr: 'Day', missionStr: 'C', timeFlownStr: '1.0', totalStr: '77.7' },
    ];

    const summary = processAndGroupRows(rows, 'T');
    expect(summary.recordsToCreateCount).toBe(2);
    expect(summary.totalHours).toBe(3.0); // Ignores TOTAL column completely

    const trainingFlight = summary.groupedRecords.find((r) => r.missionSymbol === 'T');
    const combatFlight = summary.groupedRecords.find((r) => r.missionSymbol === 'C');

    expect(trainingFlight).toBeDefined();
    expect(trainingFlight!.totalTenths).toBe(20);
    expect(trainingFlight!.dayTenths).toBe(12);
    expect(trainingFlight!.nightTenths).toBe(8);

    expect(combatFlight).toBeDefined();
    expect(combatFlight!.totalTenths).toBe(10);
    expect(combatFlight!.dayTenths).toBe(10);
  });

  it('keeps different duties separate, maps NG -> NVG, detects simulators, and tracks Mission fallback', () => {
    const rows: RawImportRow[] = [
      { rowNumber: 1, dateStr: '25 OCT 2026', acftStr: 'UH-60M', dutyStr: 'PI', conditionStr: 'NG', missionStr: 'F', timeFlownStr: '1.5', totalStr: '0' },
      { rowNumber: 2, dateStr: '25 OCT 2026', acftStr: 'UH-60M', dutyStr: 'PC', conditionStr: 'D', missionStr: '', timeFlownStr: '1.0', totalStr: '0' },
      { rowNumber: 3, dateStr: '25 OCT 2026', acftStr: '2B60L', dutyStr: 'P', conditionStr: 'D', missionStr: 'T', timeFlownStr: '2.0', totalStr: '0' },
    ];

    const summary = processAndGroupRows(rows, 'T');
    expect(summary.recordsToCreateCount).toBe(3);
    expect(summary.hoursByCondition.NVG).toBe(1.5);
    expect(summary.simulatorRecordCount).toBe(1);
    expect(summary.simulatorHours).toBe(2.0);
    expect(summary.flightHours).toBe(2.5);
    expect(summary.missionFallbackRecordCount).toBe(1);
    expect(summary.groupedRecords.some((r) => r.missionSymbol === 'F')).toBe(true);
    expect(summary.groupedRecords.some((r) => r.recordType === 'SIMULATOR' && r.aircraftType === '2B60L')).toBe(true);
  });

  it('flags invalid rows and requires explicit AH-64 seat resolution instead of auto-assigning Front Seat', () => {
    const rows: RawImportRow[] = [
      { rowNumber: 1, dateStr: '25 OCT 2026', acftStr: 'AH-64E', dutyStr: 'PC', conditionStr: 'NS', missionStr: 'C', timeFlownStr: '2.0', totalStr: '0' },
      { rowNumber: 2, dateStr: 'BAD-DATE', acftStr: 'UH-60L', dutyStr: 'PI', conditionStr: 'D', missionStr: 'T', timeFlownStr: '1.0', totalStr: '0' },
      { rowNumber: 3, dateStr: '25 OCT 2026', acftStr: 'UNKNOWN99', dutyStr: 'PI', conditionStr: 'D', missionStr: 'T', timeFlownStr: '1.0', totalStr: '0' },
    ];

    const summary = processAndGroupRows(rows, 'T');
    expect(summary.unparsedRows).toHaveLength(2);
    expect(summary.recordsToCreateCount).toBe(1);
    expect(summary.groupedRecords[0].seatPosition).toBe('NONE'); // Never silently FRONT_SEAT
    expect(summary.pendingAH64Seats).toHaveLength(1);

    // Without resolving AH-64 seat, validation must fail
    const unresolved = applyAH64SeatsAndValidate(summary.groupedRecords, new Map());
    expect(unresolved.ok).toBe(false);

    // Once user selects BACK_SEAT, validation passes
    const resolved = applyAH64SeatsAndValidate(
      summary.groupedRecords,
      new Map<number, SeatPosition>([[0, 'BACK_SEAT']])
    );
    expect(resolved.ok).toBe(true);
    if (resolved.ok) {
      expect(resolved.records[0].seatPosition).toBe('BACK_SEAT');
      expect(resolved.records[0].nvsTenths).toBe(20);
    }
  });

  it('parses PDF pages, ignores lines above header row, handles ACFT-first and DATE-first, and supports multi-page PDFs', () => {
    const pages: string[][] = [
      [
        'DA FORM 2408-12 PERSONNEL FLIGHT SUMMARY',
        'AVIATOR: DOE, JOHN   UNIT: 1-101 AVN   DATE: 01 JAN 2025 UH-60L PI D T 9.9',
        'ACFT DATE FLOWN DUTY CONDITION MISSION TIME FLOWN TOTAL',
        'UH-60L 2026-10-25 PI DAY T 1.2 1.2',
        'UH-60L 20261025 PI NIGHT T 0.8 2.0',
      ],
      [
        '25 OCT 2026 2B60L PC D T 1.5',
        '10/26/2026 CH-47F PI NG F 2.0 2.0',
        'GRAND TOTAL 5.5',
      ],
    ];

    const rows = parsePdfPagesToRows(pages);
    expect(rows).toHaveLength(4); // Line above header (9.9) and GRAND TOTAL ignored!

    const summary = processAndGroupRows(rows, 'T');
    expect(summary.recordsToCreateCount).toBe(3);
    expect(summary.totalHours).toBe(5.5);
  });

  it('handles direct line parsing across date/duty/mission variations', () => {
    const lines = [
      '2026-10-25 UH60M PI DAY T 1.2 0.0',
      '20261025 UH-60M PC NIGHT C 0.8',
      '25 OCT 2026 2B60M P D 1.5',
      '10/25/2026 AH-64E PC N F 2.0',
    ];
    const rows = parseLinesToRows(lines);
    expect(rows).toHaveLength(4);
    const summary = processAndGroupRows(rows, 'T');
    expect(summary.totalHours).toBe(5.5);
  });

  it('inspects multi-sheet Excel workbooks, ignores rows above header, and extracts chosen sheet without macros', () => {
    const buf = createExcelBuffer({
      Cover: [['Personnel Flight Summary'], ['Generated 2026']],
      SheetA: [
        ['Banner Row to Ignore'],
        ['ACFT', 'DATE FLOWN', 'DUTY', 'CONDITION', 'MISSION', 'TIME FLOWN', 'TOTAL'],
        ['UH-60L', '25 OCT 2026', 'PI', 'D', 'T', 1.4, 99],
        ['UH-60L', '25 OCT 2026', 'PI', 'NG', 'T', 0.6, 99],
      ],
      SheetB: [
        ['ACFT', 'DATE FLOWN', 'DUTY', 'CONDITION', 'MISSION', 'TIME FLOWN', 'TOTAL'],
        ['CH-47F', '2026-10-26', 'PC', 'W', 'S', 2.5, 50],
      ],
    });

    const inspection = inspectExcelWorkbook(buf);
    expect(inspection.matchingSheets).toHaveLength(2);
    expect(inspection.matchingSheets.map((s) => s.sheetName)).toEqual(['SheetA', 'SheetB']);

    const extractedA = extractFlightsFromExcel(buf, 'SheetA');
    expect(extractedA.sheetName).toBe('SheetA');
    expect(extractedA.rows).toHaveLength(2);
    const sumA = processAndGroupRows(extractedA.rows, 'T');
    expect(sumA.recordsToCreateCount).toBe(1);
    expect(sumA.totalHours).toBe(2.0);

    const extractedB = extractFlightsFromExcel(buf, 'SheetB');
    const sumB = processAndGroupRows(extractedB.rows, 'T');
    expect(sumB.recordsToCreateCount).toBe(1);
    expect(sumB.totalHours).toBe(2.5);
    expect(sumB.groupedRecords[0].missionSymbol).toBe('S');
  });

  it('parses OAATS Excel templates and strips parenthesized hour tags', () => {
    expect(cleanOaatsClassLabel('Hazard Communications (1.0)')).toBe('Hazard Communications');
    const buf = createExcelBuffer({
      OAATS: [
        ['Month', 'Class', 'Tab Description'],
        ['November', 'Hazard Communications (1.0)', 'Safety-29 CFR & 1910'],
        ['', 'Cold Weather Ops (0.5)', 'Annual Aircrew'],
        ['December', 'NVG Review (1.0)', 'NVG Academics'],
      ],
    });
    const preview = parseOaatsExcel(buf);
    expect(preview.items).toHaveLength(3);
    expect(preview.items[0].monthValue).toBe(11);
    expect(preview.items[0].label).toBe('Hazard Communications');
    expect(preview.items[0].tabDescription).toBe('Safety-29 CFR & 1910');
    expect(preview.items[1].monthValue).toBe(11);
    expect(preview.items[2].monthValue).toBe(12);
  });

  it('imports HH-60L, HH-60M, MV-75, and saved custom aircraft designations cleanly', () => {
    const lines = [
      'HH-60L 2026-10-25 PI DAY T 1.2 1.2',
      'HH-60M 2026-10-25 PC NG T 1.5 1.5',
      'MV-75 2026-10-26 PI DAY C 2.0 2.0',
      'UH-1H 2026-10-26 PI DAY T 1.3 1.3',
    ];
    const rows = parseLinesToRows(lines, ['UH-1H']);
    expect(rows).toHaveLength(4);

    const summary = processAndGroupRows(rows, 'T', ['UH-1H']);
    expect(summary.recordsToCreateCount).toBe(4);
    expect(summary.unparsedRows).toHaveLength(0);
    expect(summary.totalHours).toBe(6.0);
    expect(summary.hoursByAircraft['HH-60L']).toBe(1.2);
    expect(summary.hoursByAircraft['HH-60M']).toBe(1.5);
    expect(summary.hoursByAircraft['MV-75']).toBe(2.0);
    expect(summary.hoursByAircraft['UH-1H']).toBe(1.3);
  });
});
