import { Medicine } from '../types/pharmacy';
import { computeMedicineHash, computeStockStatus } from '../utils/helpers';

// Exact mandatory Column A–T header order
export const SHEET_HEADERS = [
  'Medicine_ID',
  'Medicine_Name',
  'Brand_Name',
  'Generic_Name',
  'Composition',
  'Manufacturer',
  'Category',
  'Strength',
  'Dosage_Form',
  'Pack_Size',
  'Available_Quantity',
  'Stock_Unit',
  'Availability_Status',
  'MRP',
  'Batch_Number',
  'Expiry_Date',
  'PTR',
  'PTC',
  'Last_Updated',
  'Public_Visibility',
] as const;

export interface DriveSpreadsheetItem {
  id: string;
  name: string;
  modifiedTime?: string;
  webViewLink?: string;
}

export interface SheetMetadataInfo {
  spreadsheetId: string;
  title: string;
  url: string;
  sheets: { sheetId: number; title: string; rowCount: number }[];
}

export interface SheetParseResult {
  validRecords: Medicine[];
  newRecords: Medicine[];
  updatedRecords: Medicine[];
  unchangedCount: number;
  conflicts: { medicineId: string; medicineName: string; existing: Medicine; incoming: Medicine }[];
  invalidRows: { rowNumber: number; medicineId: string; reason: string }[];
  duplicateIds: string[];
  totalRows: number;
  headerValid: boolean;
  headerErrors: string[];
}

function authHeaders(accessToken: string): HeadersInit {
  return {
    Authorization: `Bearer ${accessToken}`,
    'Content-Type': 'application/json',
  };
}

async function ensureOk(res: Response, actionLabel: string) {
  if (res.ok) return res.json();
  if (res.status === 401) {
    throw new Error('Google session expired (401). Please reconnect your Google account.');
  }
  const text = await res.text();
  throw new Error(`${actionLabel} failed (${res.status}): ${text.slice(0, 240)}`);
}

export async function listDriveSpreadsheets(accessToken: string): Promise<DriveSpreadsheetItem[]> {
  const q = encodeURIComponent("mimeType='application/vnd.google-apps.spreadsheet' and trashed=false");
  const fields = encodeURIComponent('files(id,name,modifiedTime,webViewLink)');
  const url = `https://www.googleapis.com/drive/v3/files?q=${q}&fields=${fields}&pageSize=30&orderBy=modifiedTime%20desc`;
  const res = await fetch(url, { headers: { Authorization: `Bearer ${accessToken}` } });
  const data = await ensureOk(res, 'List Drive spreadsheets');
  return (data.files || []) as DriveSpreadsheetItem[];
}

export async function fetchSpreadsheetMetadata(accessToken: string, spreadsheetId: string): Promise<SheetMetadataInfo> {
  const fields = encodeURIComponent('spreadsheetId,properties.title,spreadsheetUrl,sheets(properties(sheetId,title,gridProperties))');
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}?fields=${fields}`;
  const res = await fetch(url, { headers: { Authorization: `Bearer ${accessToken}` } });
  const data = await ensureOk(res, 'Fetch spreadsheet metadata');
  return {
    spreadsheetId: data.spreadsheetId,
    title: data.properties?.title || 'Untitled Spreadsheet',
    url: data.spreadsheetUrl || `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`,
    sheets: (data.sheets || []).map((s: { properties?: { sheetId?: number; title?: string; gridProperties?: { rowCount?: number } } }) => ({
      sheetId: s.properties?.sheetId ?? 0,
      title: s.properties?.title || 'Sheet1',
      rowCount: s.properties?.gridProperties?.rowCount ?? 1000,
    })),
  };
}

export async function createMedicineSpreadsheet(accessToken: string, storeName: string): Promise<SheetMetadataInfo> {
  const title = `${storeName} - Medicine Database`;
  const createBody = {
    properties: { title },
    sheets: [
      {
        properties: {
          sheetId: 1,
          title: 'Medicine_Database',
          gridProperties: {
            rowCount: 1000,
            columnCount: 20,
            frozenRowCount: 1,
          },
        },
      },
      {
        properties: {
          sheetId: 2,
          title: 'Instructions',
          gridProperties: {
            rowCount: 50,
            columnCount: 4,
            frozenRowCount: 1,
          },
        },
      },
    ],
  };

  const createRes = await fetch('https://sheets.googleapis.com/v4/spreadsheets', {
    method: 'POST',
    headers: authHeaders(accessToken),
    body: JSON.stringify(createBody),
  });
  const created = await ensureOk(createRes, 'Create medicine spreadsheet');
  const spreadsheetId: string = created.spreadsheetId;

  // Populate headers + Instructions tab
  const instructionsRows = [
    ['Section', 'Rule / Guidance', 'Example', 'Notes'],
    ['Medicine_ID', 'Unique, permanent ID. Letters, numbers, hyphens, underscores only. Never use row numbers.', 'MED-1001', 'Mandatory'],
    ['Medicine_Name', 'Full product name displayed on the public website.', 'Dolo 650 Tablet', 'Mandatory'],
    ['Brand_Name', 'Commercial brand name.', 'Dolo', 'Optional'],
    ['Generic_Name', 'Standard generic molecule name.', 'Paracetamol', 'Optional'],
    ['Composition', 'Salt / active ingredients with strengths.', 'Paracetamol IP 650 mg', 'Optional'],
    ['Manufacturer', 'Marketing / manufacturing company.', 'Micro Labs', 'Optional'],
    ['Category', 'Therapeutic category for filtering.', 'Fever & Pain Relief', 'Optional'],
    ['Strength', 'Dosage strength.', '650 mg', 'Optional'],
    ['Dosage_Form', 'Tablet, Capsule, Syrup, Injection, Device, Ointment, etc.', 'Tablet', 'Optional'],
    ['Pack_Size', 'Packaging unit description.', 'Strip of 15', 'Optional'],
    ['Available_Quantity', 'Non-negative integer quantity currently in stock.', '48', 'Mandatory'],
    ['Stock_Unit', 'Strips, Bottles, Boxes, Units.', 'Strips', 'Optional'],
    ['Availability_Status', 'Available, Limited Stock, Out of Stock, or Expired.', 'Available', 'Auto-rechecked on import'],
    ['MRP', 'Maximum Retail Price in INR (number only).', '33.80', 'Optional'],
    ['Batch_Number', 'Kept hidden from public unless enabled in Admin Settings.', 'DL26A11', 'Optional / Private'],
    ['Expiry_Date', 'ISO format YYYY-MM-DD. Expired items are never shown as Available.', '2028-06-30', 'Recommended'],
    ['PTR / PTC', 'Trade/retailer rates — hidden publicly by default.', '22.40 / 20.10', 'Commercial / Private'],
    ['Public_Visibility', 'TRUE to show on website, FALSE to keep hidden in admin.', 'TRUE', 'Mandatory'],
    ['Important Warning', 'Removing a row from Google Sheets does NOT auto-delete it from Firebase.', 'Use Admin Panel Delete', 'Safety rule'],
  ];

  await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values:batchUpdate`,
    {
      method: 'POST',
      headers: authHeaders(accessToken),
      body: JSON.stringify({
        valueInputOption: 'USER_ENTERED',
        data: [
          { range: `'Medicine_Database'!A1:T1`, values: [[...SHEET_HEADERS]] },
          { range: `'Instructions'!A1:D${instructionsRows.length}`, values: instructionsRows },
        ],
      }),
    }
  ).then((r) => ensureOk(r, 'Write headers & instructions'));

  // Apply bold royal blue header styling, basic filter, and column widths
  await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}:batchUpdate`,
    {
      method: 'POST',
      headers: authHeaders(accessToken),
      body: JSON.stringify({
        requests: [
          {
            repeatCell: {
              range: { sheetId: 1, startRowIndex: 0, endRowIndex: 1, startColumnIndex: 0, endColumnIndex: 20 },
              cell: {
                userEnteredFormat: {
                  backgroundColor: { red: 0.082, green: 0.396, blue: 0.753 },
                  textFormat: { bold: true, foregroundColor: { red: 1, green: 1, blue: 1 } },
                  horizontalAlignment: 'LEFT',
                },
              },
              fields: 'userEnteredFormat(backgroundColor,textFormat,horizontalAlignment)',
            },
          },
          {
            repeatCell: {
              range: { sheetId: 2, startRowIndex: 0, endRowIndex: 1, startColumnIndex: 0, endColumnIndex: 4 },
              cell: {
                userEnteredFormat: {
                  backgroundColor: { red: 0.082, green: 0.396, blue: 0.753 },
                  textFormat: { bold: true, foregroundColor: { red: 1, green: 1, blue: 1 } },
                },
              },
              fields: 'userEnteredFormat(backgroundColor,textFormat)',
            },
          },
          {
            setBasicFilter: {
              filter: {
                range: { sheetId: 1, startRowIndex: 0, endRowIndex: 1000, startColumnIndex: 0, endColumnIndex: 20 },
              },
            },
          },
          {
            updateDimensionProperties: {
              range: { sheetId: 1, dimension: 'COLUMNS', startIndex: 0, endIndex: 20 },
              properties: { pixelSize: 155 },
              fields: 'pixelSize',
            },
          },
          {
            updateDimensionProperties: {
              range: { sheetId: 2, dimension: 'COLUMNS', startIndex: 1, endIndex: 2 },
              properties: { pixelSize: 420 },
              fields: 'pixelSize',
            },
          },
        ],
      }),
    }
  ).then((r) => ensureOk(r, 'Format spreadsheet'));

  return fetchSpreadsheetMetadata(accessToken, spreadsheetId);
}

export async function readSheetRows(
  accessToken: string,
  spreadsheetId: string,
  sheetName: string
): Promise<string[][]> {
  const range = encodeURIComponent(`'${sheetName}'!A1:T5000`);
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${range}`;
  const res = await fetch(url, { headers: { Authorization: `Bearer ${accessToken}` } });
  const data = await ensureOk(res, 'Read spreadsheet values');
  return (data.values || []) as string[][];
}

export function medicineToRow(m: Medicine): (string | number)[] {
  return [
    m.medicineId,
    m.medicineName,
    m.brandName || '',
    m.genericName || '',
    m.composition || '',
    m.manufacturer || '',
    m.category || '',
    m.strength || '',
    m.dosageForm || '',
    m.packSize || '',
    m.availableQuantity,
    m.stockUnit || 'Strips',
    m.availabilityStatus,
    m.mrp ?? 0,
    m.batchNumber || '',
    m.expiryDate || '',
    m.ptr ?? 0,
    m.ptc ?? 0,
    m.updatedAt || new Date().toISOString(),
    m.publicVisibility ? 'TRUE' : 'FALSE',
  ];
}

export function parseAndCompareSheetRows(
  rows: string[][],
  existingMedicines: Medicine[],
  lowStockThreshold: number
): SheetParseResult {
  const result: SheetParseResult = {
    validRecords: [],
    newRecords: [],
    updatedRecords: [],
    unchangedCount: 0,
    conflicts: [],
    invalidRows: [],
    duplicateIds: [],
    totalRows: Math.max(0, rows.length - 1),
    headerValid: true,
    headerErrors: [],
  };

  if (rows.length === 0) {
    result.headerValid = false;
    result.headerErrors.push('Worksheet is empty. Header row A1:T1 is missing.');
    return result;
  }

  const headerRow = rows[0].map((h) => String(h || '').trim());
  const requiredHeaders = ['Medicine_ID', 'Medicine_Name', 'Available_Quantity'];
  requiredHeaders.forEach((req) => {
    if (!headerRow.includes(req)) {
      result.headerValid = false;
      result.headerErrors.push(`Missing required header column: ${req}`);
    }
  });
  if (!result.headerValid) return result;

  const colIndex = (name: string) => headerRow.indexOf(name);
  const existingMap = new Map(existingMedicines.map((m) => [m.medicineId, m]));
  const seenIds = new Set<string>();
  const now = new Date().toISOString();

  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    if (!row || row.every((c) => String(c || '').trim() === '')) continue;

    const getVal = (name: string) => {
      const idx = colIndex(name);
      return idx >= 0 ? String(row[idx] ?? '').trim() : '';
    };

    const medicineId = getVal('Medicine_ID');
    const medicineName = getVal('Medicine_Name');
    const qtyStr = getVal('Available_Quantity');
    const expiryDate = getVal('Expiry_Date');

    if (!medicineId || !/^[a-zA-Z0-9_-]{1,128}$/.test(medicineId)) {
      result.invalidRows.push({
        rowNumber: i + 1,
        medicineId: medicineId || '(blank)',
        reason: 'Invalid or missing Medicine_ID (letters, numbers, hyphen, underscore only).',
      });
      continue;
    }

    if (seenIds.has(medicineId)) {
      result.duplicateIds.push(medicineId);
      result.invalidRows.push({
        rowNumber: i + 1,
        medicineId,
        reason: `Duplicate Medicine_ID "${medicineId}" in spreadsheet.`,
      });
      continue;
    }
    seenIds.add(medicineId);

    if (!medicineName) {
      result.invalidRows.push({
        rowNumber: i + 1,
        medicineId,
        reason: 'Missing mandatory Medicine_Name.',
      });
      continue;
    }

    const qty = qtyStr === '' ? 0 : Number(qtyStr);
    if (!Number.isFinite(qty) || qty < 0) {
      result.invalidRows.push({
        rowNumber: i + 1,
        medicineId,
        reason: `Invalid quantity "${qtyStr}". Must be a non-negative number.`,
      });
      continue;
    }

    if (expiryDate && Number.isNaN(new Date(expiryDate).getTime())) {
      result.invalidRows.push({
        rowNumber: i + 1,
        medicineId,
        reason: `Invalid expiry date "${expiryDate}". Use YYYY-MM-DD.`,
      });
      continue;
    }

    const mrp = Number(getVal('MRP') || 0);
    const ptr = Number(getVal('PTR') || 0);
    const ptc = Number(getVal('PTC') || 0);
    const visRaw = getVal('Public_Visibility').toUpperCase();
    const publicVisibility = visRaw === '' ? true : visRaw !== 'FALSE' && visRaw !== '0' && visRaw !== 'NO';

    const status = computeStockStatus(qty, lowStockThreshold, expiryDate || undefined);

    const med: Medicine = {
      medicineId,
      medicineName: medicineName.slice(0, 180),
      brandName: getVal('Brand_Name').slice(0, 140),
      genericName: getVal('Generic_Name').slice(0, 180),
      composition: getVal('Composition').slice(0, 300),
      manufacturer: getVal('Manufacturer').slice(0, 140),
      category: getVal('Category').slice(0, 100),
      strength: getVal('Strength').slice(0, 60),
      dosageForm: getVal('Dosage_Form').slice(0, 60),
      packSize: getVal('Pack_Size').slice(0, 60),
      availableQuantity: qty,
      stockUnit: getVal('Stock_Unit').slice(0, 40) || 'Strips',
      availabilityStatus: status,
      mrp: Number.isFinite(mrp) && mrp >= 0 ? mrp : 0,
      batchNumber: getVal('Batch_Number').slice(0, 60),
      expiryDate: expiryDate.slice(0, 30),
      ptr: Number.isFinite(ptr) && ptr >= 0 ? ptr : 0,
      ptc: Number.isFinite(ptc) && ptc >= 0 ? ptc : 0,
      publicVisibility,
      updatedSource: 'Google_Sheets',
      lastSyncedAt: now,
      updatedAt: getVal('Last_Updated') || now,
    };
    med.lastSyncedHash = computeMedicineHash(med);

    result.validRecords.push(med);

    const existing = existingMap.get(medicineId);
    if (!existing) {
      result.newRecords.push(med);
    } else {
      const existingHash = existing.lastSyncedHash || computeMedicineHash(existing);
      const liveExistingHash = computeMedicineHash(existing);
      if (liveExistingHash === med.lastSyncedHash) {
        result.unchangedCount += 1;
      } else if (
        existing.updatedSource === 'Firebase_Admin' &&
        existing.lastSyncedAt &&
        existing.updatedAt > existing.lastSyncedAt &&
        existingHash !== med.lastSyncedHash
      ) {
        // Both sides changed since last sync checkpoint -> conflict!
        result.conflicts.push({
          medicineId,
          medicineName: med.medicineName,
          existing,
          incoming: med,
        });
      } else {
        result.updatedRecords.push({
          ...med,
          createdAt: existing.createdAt || now,
        });
      }
    }
  }

  return result;
}

export async function exportMedicinesToSheet(
  accessToken: string,
  spreadsheetId: string,
  sheetName: string,
  medicines: Medicine[]
): Promise<{ updated: number; appended: number; total: number }> {
  const existingRows = await readSheetRows(accessToken, spreadsheetId, sheetName);

  // Ensure headers exist
  if (existingRows.length === 0) {
    const headerRes = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(`'${sheetName}'!A1:T1`)}?valueInputOption=USER_ENTERED`,
      {
        method: 'PUT',
        headers: authHeaders(accessToken),
        body: JSON.stringify({ values: [[...SHEET_HEADERS]] }),
      }
    );
    await ensureOk(headerRes, 'Write sheet headers');
  }

  const rowMap = new Map<string, number>();
  for (let i = 1; i < existingRows.length; i++) {
    const id = String(existingRows[i]?.[0] ?? '').trim();
    if (id) rowMap.set(id, i + 1); // 1-indexed sheet row
  }

  const updateData: { range: string; values: (string | number)[][] }[] = [];
  const appendRows: (string | number)[][] = [];

  for (const med of medicines) {
    const rowVals = medicineToRow(med);
    const existingRowNum = rowMap.get(med.medicineId);
    if (existingRowNum) {
      updateData.push({
        range: `'${sheetName}'!A${existingRowNum}:T${existingRowNum}`,
        values: [rowVals],
      });
    } else {
      appendRows.push(rowVals);
    }
  }

  // Batch updates in chunks of 200 ranges
  for (let i = 0; i < updateData.length; i += 200) {
    const chunk = updateData.slice(i, i + 200);
    const res = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values:batchUpdate`,
      {
        method: 'POST',
        headers: authHeaders(accessToken),
        body: JSON.stringify({ valueInputOption: 'USER_ENTERED', data: chunk }),
      }
    );
    await ensureOk(res, 'Update existing rows in sheet');
  }

  if (appendRows.length > 0) {
    const appendRes = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(`'${sheetName}'!A1:T1`)}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`,
      {
        method: 'POST',
        headers: authHeaders(accessToken),
        body: JSON.stringify({ values: appendRows }),
      }
    );
    await ensureOk(appendRes, 'Append new rows to sheet');
  }

  return {
    updated: updateData.length,
    appended: appendRows.length,
    total: medicines.length,
  };
}
