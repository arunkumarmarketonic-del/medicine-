import * as XLSX from 'xlsx';
import { SHEET_HEADERS, medicineToRow, parseAndCompareSheetRows } from './googleSheets.js';

export function downloadMedicineTemplate(format = 'xlsx') {
  const sampleRow = [
    'MED-2001', 'Crocin Advance 500', 'Crocin', 'Paracetamol', 'Paracetamol IP 500 mg',
    'Haleon', 'Fever & Pain Relief', '500 mg', 'Tablet', 'Strip of 15',
    25, 'Strips', 'Available', 22.5, 'CR26A01', '2028-05-31', 15, 13.5,
    new Date().toISOString(), 'TRUE',
  ];
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet([[...SHEET_HEADERS], sampleRow]);
  XLSX.utils.book_append_sheet(wb, ws, 'Medicine_Database');
  if (format === 'xlsx') XLSX.writeFile(wb, 'medicine-import-template.xlsx');
  else XLSX.writeFile(wb, 'medicine-import-template.csv', { bookType: 'csv' });
}

export function exportMedicinesFile(medicines, format = 'xlsx', filename = 'pharmacy-medicines') {
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet([[...SHEET_HEADERS], ...medicines.map(medicineToRow)]);
  XLSX.utils.book_append_sheet(wb, ws, 'Medicine_Database');
  if (format === 'xlsx') XLSX.writeFile(wb, `${filename}.xlsx`);
  else XLSX.writeFile(wb, `${filename}.csv`, { bookType: 'csv' });
}

export async function parseMedicineUploadFile(file, existingMedicines, lowStockThreshold) {
  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(buffer, { type: 'array' });
  const firstSheet = wb.SheetNames[0];
  if (!firstSheet) {
    return {
      validRecords: [], newRecords: [], updatedRecords: [], unchangedCount: 0,
      conflicts: [], invalidRows: [], duplicateIds: [], totalRows: 0,
      headerValid: false, headerErrors: ['No worksheet found in the uploaded file.'],
    };
  }
  const rows = XLSX.utils.sheet_to_json(wb.Sheets[firstSheet], { header: 1, raw: false, defval: '' });
  return parseAndCompareSheetRows(rows, existingMedicines, lowStockThreshold);
}
