import {
  formatTenths,
  SEAT_POSITION_LABELS,
  type FlightRecord,
} from '../domain/models/aviation';
import { formatMilitaryDate } from '../domain/services/dateUtils';

/**
 * Exact 19-column header order matching Android CsvExportService.kt.
 */
export const CSV_EXPORT_HEADERS: readonly string[] = [
  'Date',
  'Record Type',
  'Aircraft',
  'Tail Number',
  'Duty',
  'Mission Symbol',
  'Total Time',
  'Day',
  'Night',
  'NVG',
  'Wx',
  'Hood',
  'NVS',
  'Seat Position',
  'Extension',
  'Iterations',
  'Departure',
  'Destination',
  'Remarks',
];

export function escapeCsvField(value: string): string {
  if (value.includes(',') || value.includes('"') || value.includes('\n') || value.includes('\r')) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function exportFlightsToCsvString(records: readonly FlightRecord[]): string {
  const lines: string[] = [CSV_EXPORT_HEADERS.map(escapeCsvField).join(',')];

  for (const rec of records) {
    const iterSummary = Object.entries(rec.iterations)
      .filter(([, count]) => count > 0)
      .map(([name, count]) => `${name}: ${count}`)
      .join('; ');

    const aircraftDisplay =
      rec.recordType === 'SIMULATOR' && rec.customSimulatorName.trim()
        ? rec.customSimulatorName.trim()
        : rec.aircraftType;

    const row: string[] = [
      formatMilitaryDate(rec.date),
      rec.recordType === 'SIMULATOR' ? 'Simulator' : 'Aircraft',
      aircraftDisplay,
      rec.tailNumber,
      rec.dutyPosition,
      rec.missionSymbol,
      formatTenths(rec.totalTenths),
      formatTenths(rec.dayTenths),
      formatTenths(rec.nightTenths),
      formatTenths(rec.nvgTenths),
      formatTenths(rec.wxTenths),
      formatTenths(rec.hoodTenths),
      formatTenths(rec.nvsTenths),
      SEAT_POSITION_LABELS[rec.seatPosition],
      rec.isExtension ? 'YES' : 'NO',
      iterSummary,
      rec.departure,
      rec.destination,
      rec.remarks,
    ];

    lines.push(row.map(escapeCsvField).join(','));
  }

  return `${lines.join('\r\n')}\r\n`;
}

export function downloadTextFile(content: string, filename: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
