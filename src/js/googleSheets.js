import { computeMedicineHash, computeStockStatus } from './helpers.js';

export const SHEET_HEADERS = [
  'Medicine_ID', 'Medicine_Name', 'Brand_Name', 'Generic_Name', 'Composition',
  'Manufacturer', 'Category', 'Strength', 'Dosage_Form', 'Pack_Size',
  'Available_Quantity', 'Stock_Unit', 'Availability_Status', 'MRP', 'Batch_Number',
  'Expiry_Date', 'PTR', 'PTC', 'Last_Updated', 'Public_Visibility',
];

const authHeaders = (token) => ({
  Authorization: `Bearer ${token}`,
  'Content-Type': 'application/json',
});

async function ensureOk(res, label) {
  if (res.ok) return res.json();
  if (res.status === 401) throw new Error('Google session expired (401). Please reconnect your Google account.');
  const text = await res.text();
  throw new Error(`${label} failed (${res.status}): ${text.slice(0, 220)}`);
}

export async function listDriveSpreadsheets(accessToken) {
  const q = encodeURIComponent("mimeType='application/vnd.google-apps.spreadsheet' and trashed=false");
  const fields = encodeURIComponent('files(id,name,modifiedTime,webViewLink)');
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files?q=${q}&fields=${fields}&pageSize=30&orderBy=modifiedTime%20desc`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  const data = await ensureOk(res, 'List Drive spreadsheets');
  return data.files || [];
}

export async function fetchSpreadsheetMetadata(accessToken, spreadsheetId) {
  const fields = encodeURIComponent('spreadsheetId,properties.title,spreadsheetUrl,sheets(properties(sheetId,title,gridProperties))');
  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}?fields=${fields}`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  const data = await ensureOk(res, 'Fetch spreadsheet metadata');
  return {
    spreadsheetId: data.spreadsheetId,
    title: data.properties?.title || 'Untitled Spreadsheet',
    url: data.spreadsheetUrl || `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`,
    sheets: (data.sheets || []).map((s) => ({
      sheetId: s.properties?.sheetId ?? 0,
      title: s.properties?.title || 'Sheet1',
      rowCount: s.properties?.gridProperties?.rowCount ?? 1000,
    })),
  };
}

export async function createMedicineSpreadsheet(accessToken, storeName) {
  const createBody = {
    properties: { title: `${storeName} - Medicine Database` },
    sheets: [
      { properties: { sheetId: 1, title: 'Medicine_Database', gridProperties: { rowCount: 1000, columnCount: 20, frozenRowCount: 1 } } },
      { properties: { sheetId: 2, title: 'Instructions', gridProperties: { rowCount: 50, columnCount: 4, frozenRowCount: 1 } } },
    ],
  };
  const created = await ensureOk(
    await fetch('https://sheets.googleapis.com/v4/spreadsheets', {
      method: 'POST',
      headers: authHeaders(accessToken),
      body: JSON.stringify(createBody),
    }),
    'Create spreadsheet'
  );
  const spreadsheetId = created.spreadsheetId;

  const instructionsRows = [
    ['Column', 'Description', 'Example', 'Required'],
    ['Medicine_ID', 'Unique ID (letters, numbers, hyphen, underscore).', 'MED-1001', 'Yes'],
    ['Medicine_Name', 'Public medicine name.', 'Dolo 650 Tablet', 'Yes'],
    ['Available_Quantity', 'Non-negative integer stock.', '48', 'Yes'],
    ['Expiry_Date', 'YYYY-MM-DD format.', '2028-06-30', 'Recommended'],
    ['Public_Visibility', 'TRUE or FALSE.', 'TRUE', 'Yes'],
  ];

  await ensureOk(
    await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values:batchUpdate`, {
      method: 'POST',
      headers: authHeaders(accessToken),
      body: JSON.stringify({
        valueInputOption: 'USER_ENTERED',
        data: [
          { range: "'Medicine_Database'!A1:T1", values: [[...SHEET_HEADERS]] },
          { range: `'Instructions'!A1:D${instructionsRows.length}`, values: instructionsRows },
        ],
      }),
    }),
    'Write headers'
  );

  await ensureOk(
    await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}:batchUpdate`, {
      method: 'POST',
      headers: authHeaders(accessToken),
      body: JSON.stringify({
        requests: [
          {
            repeatCell: {
              range: { sheetId: 1, startRowIndex: 0, endRowIndex: 1, startColumnIndex: 0, endColumnIndex: 20 },
              cell: { userEnteredFormat: { backgroundColor: { red: 0.082, green: 0.396, blue: 0.753 }, textFormat: { bold: true, foregroundColor: { red: 1, green: 1, blue: 1 } } } },
              fields: 'userEnteredFormat(backgroundColor,textFormat)',
            },
          },
          { setBasicFilter: { filter: { range: { sheetId: 1, startRowIndex: 0, endRowIndex: 1000, startColumnIndex: 0, endColumnIndex: 20 } } } },
        ],
      }),
    }),
    'Format spreadsheet'
  );

  return fetchSpreadsheetMetadata(accessToken, spreadsheetId);
}

export async function readSheetRows(accessToken, spreadsheetId, sheetName) {
  const range = encodeURIComponent(`'${sheetName}'!A1:T5000`);
  const data = await ensureOk(
    await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${range}`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    }),
    'Read spreadsheet'
  );
  return data.values || [];
}

export function medicineToRow(m) {
  return [
    m.medicineId, m.medicineName, m.brandName || '', m.genericName || '', m.composition || '',
    m.manufacturer || '', m.category || '', m.strength || '', m.dosageForm || '', m.packSize || '',
    m.availableQuantity, m.stockUnit || 'Strips', m.availabilityStatus, m.mrp ?? 0, m.batchNumber || '',
    m.expiryDate || '', m.ptr ?? 0, m.ptc ?? 0, m.updatedAt || new Date().toISOString(), m.publicVisibility ? 'TRUE' : 'FALSE',
  ];
}

export function parseAndCompareSheetRows(rows, existingMedicines, lowStockThreshold) {
  const result = {
    validRecords: [], newRecords: [], updatedRecords: [], unchangedCount: 0,
    conflicts: [], invalidRows: [], duplicateIds: [],
    totalRows: Math.max(0, rows.length - 1), headerValid: true, headerErrors: [],
  };
  if (!rows.length) {
    result.headerValid = false;
    result.headerErrors.push('Worksheet is empty.');
    return result;
  }
  const headerRow = rows[0].map((h) => String(h || '').trim());
  ['Medicine_ID', 'Medicine_Name', 'Available_Quantity'].forEach((req) => {
    if (!headerRow.includes(req)) {
      result.headerValid = false;
      result.headerErrors.push(`Missing required header column: ${req}`);
    }
  });
  if (!result.headerValid) return result;

  const colIdx = (n) => headerRow.indexOf(n);
  const existingMap = new Map(existingMedicines.map((m) => [m.medicineId, m]));
  const seen = new Set();
  const now = new Date().toISOString();

  for (let i = 1; i < rows.length; i += 1) {
    const row = rows[i];
    if (!row || row.every((c) => String(c || '').trim() === '')) continue;
    const get = (n) => (colIdx(n) >= 0 ? String(row[colIdx(n)] ?? '').trim() : '');
    const medicineId = get('Medicine_ID');
    const medicineName = get('Medicine_Name');
    const qtyStr = get('Available_Quantity');
    const expiryDate = get('Expiry_Date');

    if (!medicineId || !/^[a-zA-Z0-9_-]{1,128}$/.test(medicineId)) {
      result.invalidRows.push({ rowNumber: i + 1, medicineId: medicineId || '(blank)', reason: 'Invalid Medicine_ID.' });
      continue;
    }
    if (seen.has(medicineId)) {
      result.duplicateIds.push(medicineId);
      result.invalidRows.push({ rowNumber: i + 1, medicineId, reason: 'Duplicate Medicine_ID.' });
      continue;
    }
    seen.add(medicineId);
    if (!medicineName) {
      result.invalidRows.push({ rowNumber: i + 1, medicineId, reason: 'Missing Medicine_Name.' });
      continue;
    }
    const qty = qtyStr === '' ? 0 : Number(qtyStr);
    if (!Number.isFinite(qty) || qty < 0) {
      result.invalidRows.push({ rowNumber: i + 1, medicineId, reason: `Invalid quantity "${qtyStr}".` });
      continue;
    }
    const mrp = Number(get('MRP') || 0);
    const ptr = Number(get('PTR') || 0);
    const ptc = Number(get('PTC') || 0);
    const visRaw = get('Public_Visibility').toUpperCase();
    const publicVisibility = visRaw === '' ? true : visRaw !== 'FALSE' && visRaw !== '0' && visRaw !== 'NO';

    const med = {
      medicineId,
      medicineName: medicineName.slice(0, 180),
      brandName: get('Brand_Name').slice(0, 140),
      genericName: get('Generic_Name').slice(0, 180),
      composition: get('Composition').slice(0, 300),
      manufacturer: get('Manufacturer').slice(0, 140),
      category: get('Category').slice(0, 100),
      strength: get('Strength').slice(0, 60),
      dosageForm: get('Dosage_Form').slice(0, 60),
      packSize: get('Pack_Size').slice(0, 60),
      availableQuantity: qty,
      stockUnit: get('Stock_Unit').slice(0, 40) || 'Strips',
      availabilityStatus: computeStockStatus(qty, lowStockThreshold, expiryDate || undefined),
      mrp: Number.isFinite(mrp) && mrp >= 0 ? mrp : 0,
      batchNumber: get('Batch_Number').slice(0, 60),
      expiryDate: expiryDate.slice(0, 30),
      ptr: Number.isFinite(ptr) && ptr >= 0 ? ptr : 0,
      ptc: Number.isFinite(ptc) && ptc >= 0 ? ptc : 0,
      publicVisibility,
      updatedSource: 'Google_Sheets',
      lastSyncedAt: now,
      updatedAt: get('Last_Updated') || now,
    };
    med.lastSyncedHash = computeMedicineHash(med);
    result.validRecords.push(med);

    const existing = existingMap.get(medicineId);
    if (!existing) {
      result.newRecords.push(med);
    } else if (computeMedicineHash(existing) === med.lastSyncedHash) {
      result.unchangedCount += 1;
    } else if (existing.updatedSource === 'Firebase_Admin' && existing.lastSyncedAt && existing.updatedAt > existing.lastSyncedAt) {
      result.conflicts.push({ medicineId, medicineName: med.medicineName, existing, incoming: med });
    } else {
      result.updatedRecords.push({ ...med, createdAt: existing.createdAt || now });
    }
  }
  return result;
}

export async function exportMedicinesToSheet(accessToken, spreadsheetId, sheetName, medicines) {
  const existingRows = await readSheetRows(accessToken, spreadsheetId, sheetName);
  if (!existingRows.length) {
    await ensureOk(
      await fetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(`'${sheetName}'!A1:T1`)}?valueInputOption=USER_ENTERED`,
        { method: 'PUT', headers: authHeaders(accessToken), body: JSON.stringify({ values: [[...SHEET_HEADERS]] }) }
      ),
      'Write headers'
    );
  }
  const rowMap = new Map();
  for (let i = 1; i < existingRows.length; i += 1) {
    const id = String(existingRows[i]?.[0] ?? '').trim();
    if (id) rowMap.set(id, i + 1);
  }
  const updateData = [];
  const appendRows = [];
  medicines.forEach((med) => {
    const rowVals = medicineToRow(med);
    const existingRowNum = rowMap.get(med.medicineId);
    if (existingRowNum) updateData.push({ range: `'${sheetName}'!A${existingRowNum}:T${existingRowNum}`, values: [rowVals] });
    else appendRows.push(rowVals);
  });
  for (let i = 0; i < updateData.length; i += 200) {
    await ensureOk(
      await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values:batchUpdate`, {
        method: 'POST',
        headers: authHeaders(accessToken),
        body: JSON.stringify({ valueInputOption: 'USER_ENTERED', data: updateData.slice(i, i + 200) }),
      }),
      'Update rows'
    );
  }
  if (appendRows.length) {
    await ensureOk(
      await fetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(`'${sheetName}'!A1:T1`)}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`,
        { method: 'POST', headers: authHeaders(accessToken), body: JSON.stringify({ values: appendRows }) }
      ),
      'Append rows'
    );
  }
  return { updated: updateData.length, appended: appendRows.length, total: medicines.length };
}
