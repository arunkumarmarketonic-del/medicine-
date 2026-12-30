import * as XLSX from 'xlsx';
import { Medicine } from '../types/pharmacy';
import { SHEET_HEADERS, medicineToRow, parseAndCompareSheetRows, SheetParseResult } from './googleSheets';

export function downloadMedicineTemplate(format: 'xlsx' | 'csv'): void {
  const sampleRow = [
    'MED-2001',
    'Crocin Advance 500',
    'Crocin',
    'Paracetamol',
    'Paracetamol IP 500 mg',
    'Haleon',
    'Fever & Pain Relief',
    '500 mg',
    'Tablet',
    'Strip of 15',
    25,
    'Strips',
    'Available',
    22.5,
    'CR26A01',
    '2028-05-31',
    15.0,
    13.5,
    new Date().toISOString(),
    'TRUE',
  ];

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet([[...SHEET_HEADERS], sampleRow]);
  XLSX.utils.book_append_sheet(wb, ws, 'Medicine_Database');

  if (format === 'xlsx') {
    XLSX.writeFile(wb, 'medicine-import-template.xlsx');
  } else {
    XLSX.writeFile(wb, 'medicine-import-template.csv', { bookType: 'csv' });
  }
}

export function exportMedicinesFile(medicines: Medicine[], format: 'xlsx' | 'csv', filename = 'pharmacy-medicines'): void {
  const rows = medicines.map((m) => medicineToRow(m));
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet([[...SHEET_HEADERS], ...rows]);
  XLSX.utils.book_append_sheet(wb, ws, 'Medicine_Database');

  if (format === 'xlsx') {
    XLSX.writeFile(wb, `${filename}.xlsx`);
  } else {
    XLSX.writeFile(wb, `${filename}.csv`, { bookType: 'csv' });
  }
}

export async function parseMedicineUploadFile(
  file: File,
  existingMedicines: Medicine[],
  lowStockThreshold: number
): Promise<SheetParseResult> {
  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(buffer, { type: 'array' });
  const firstSheetName = wb.SheetNames[0];
  if (!firstSheetName) {
    return {
      validRecords: [],
      newRecords: [],
      updatedRecords: [],
      unchangedCount: 0,
      conflicts: [],
      invalidRows: [],
      duplicateIds: [],
      totalRows: 0,
      headerValid: false,
      headerErrors: ['No worksheet found in the uploaded file.'],
    };
  }
  const ws = wb.Sheets[firstSheetName];
  const rows = XLSX.utils.sheet_to_json<string[]>(ws, { header: 1, raw: false, defval: '' });
  return parseAndCompareSheetRows(rows, existingMedicines, lowStockThreshold);
}
