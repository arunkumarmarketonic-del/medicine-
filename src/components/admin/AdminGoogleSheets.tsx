import React, { useState } from 'react';
import {
  FileSpreadsheet,
  RefreshCw,
  Upload,
  Download,
  ExternalLink,
  Unlink,
  CheckCircle2,
  AlertTriangle,
  Plus,
} from 'lucide-react';
import {
  GoogleSheetsConfig,
  Medicine,
  SyncConflict,
  SyncLog,
} from '../../types/pharmacy';
import { getAccessToken, googleSignIn, clearAccessToken } from '../../firebase/config';
import {
  DriveSpreadsheetItem,
  SheetMetadataInfo,
  SheetParseResult,
  createMedicineSpreadsheet,
  exportMedicinesToSheet,
  fetchSpreadsheetMetadata,
  listDriveSpreadsheets,
  parseAndCompareSheetRows,
  readSheetRows,
} from '../../services/googleSheets';
import {
  batchSaveMedicines,
  deleteSyncConflict,
  recordSyncLog,
  saveMedicine,
  saveSettingDoc,
  saveSyncConflict,
} from '../../services/firestoreService';
import { computeMedicineHash, downloadCsv, formatDateTime, generateId } from '../../utils/helpers';
import { ConfirmModal } from '../CommonUI';

interface AdminGoogleSheetsProps {
  storeName: string;
  medicines: Medicine[];
  lowStockThreshold: number;
  config: GoogleSheetsConfig | null;
  syncLogs: SyncLog[];
  syncConflicts: SyncConflict[];
  hasGoogleToken: boolean;
  onTokenChange: (token: string | null) => void;
  onRefresh: () => Promise<void>;
  onNotify: (type: 'success' | 'error' | 'warning' | 'info', text: string) => void;
}

export const AdminGoogleSheets: React.FC<AdminGoogleSheetsProps> = ({
  storeName,
  medicines,
  lowStockThreshold,
  config,
  syncLogs,
  syncConflicts,
  hasGoogleToken,
  onTokenChange,
  onRefresh,
  onNotify,
}) => {
  const [busy, setBusy] = useState(false);
  const [driveFiles, setDriveFiles] = useState<DriveSpreadsheetItem[]>([]);
  const [sheetMeta, setSheetMeta] = useState<SheetMetadataInfo | null>(null);
  const [importPreview, setImportPreview] = useState<SheetParseResult | null>(null);
  const [importMode, setImportMode] = useState<'upsert' | 'add_new' | 'update_existing'>('upsert');
  const [confirmExport, setConfirmExport] = useState(false);
  const [confirmDisconnect, setConfirmDisconnect] = useState(false);
  const [activeConflict, setActiveConflict] = useState<SyncConflict | null>(null);

  const ensureToken = async (): Promise<string | null> => {
    let token = getAccessToken();
    if (!token) {
      try {
        const res = await googleSignIn();
        token = res.accessToken;
        onTokenChange(token);
      } catch {
        onNotify('error', 'Google authorization was cancelled or blocked.');
        return null;
      }
    }
    return token;
  };

  const handleConnect = async () => {
    setBusy(true);
    try {
      const res = await googleSignIn();
      if (!res.accessToken) throw new Error('No access token returned.');
      onTokenChange(res.accessToken);
      const files = await listDriveSpreadsheets(res.accessToken);
      setDriveFiles(files);
      onNotify('success', 'Google account connected for this session.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Google connection failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateSheet = async () => {
    setBusy(true);
    const startTime = new Date().toISOString();
    try {
      const token = await ensureToken();
      if (!token) return;
      const meta = await createMedicineSpreadsheet(token, storeName);
      setSheetMeta(meta);
      await saveSettingDoc(
        'googleSheets',
        {
          spreadsheetId: meta.spreadsheetId,
          spreadsheetName: meta.title,
          spreadsheetUrl: meta.url,
          sheetName: 'Medicine_Database',
          connectedEmail: '',
          lastSyncedAt: startTime,
          syncStatus: 'connected',
          syncSchedule: 'manual',
          nextScheduledSync: '',
        },
        'Google Sheets Config'
      );
      await recordSyncLog({
        operationType: 'create_sheet',
        startTime,
        endTime: new Date().toISOString(),
        totalRecords: 0,
        successfulRecords: 0,
        failedRecords: 0,
        status: 'success',
      });
      await onRefresh();
      onNotify('success', `Created "${meta.title}" with Medicine_Database and Instructions tabs.`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to create Google Sheet.');
    } finally {
      setBusy(false);
    }
  };

  const handleBrowseDrive = async () => {
    setBusy(true);
    try {
      const token = await ensureToken();
      if (!token) return;
      const files = await listDriveSpreadsheets(token);
      setDriveFiles(files);
      onNotify('info', `Found ${files.length} spreadsheet(s) in your Google Drive.`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to list spreadsheets.');
    } finally {
      setBusy(false);
    }
  };

  const handleSelectSpreadsheet = async (fileId: string) => {
    setBusy(true);
    try {
      const token = await ensureToken();
      if (!token) return;
      const meta = await fetchSpreadsheetMetadata(token, fileId);
      setSheetMeta(meta);
      const defaultTab = meta.sheets.find((s) => s.title === 'Medicine_Database')?.title || meta.sheets[0]?.title || 'Sheet1';
      await saveSettingDoc(
        'googleSheets',
        {
          spreadsheetId: meta.spreadsheetId,
          spreadsheetName: meta.title,
          spreadsheetUrl: meta.url,
          sheetName: defaultTab,
          connectedEmail: config?.connectedEmail || '',
          lastSyncedAt: config?.lastSyncedAt || '',
          syncStatus: 'connected',
          syncSchedule: config?.syncSchedule || 'manual',
          nextScheduledSync: config?.nextScheduledSync || '',
        },
        'Google Sheets Config'
      );
      await onRefresh();
      onNotify('success', `Connected spreadsheet "${meta.title}".`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to load spreadsheet metadata.');
    } finally {
      setBusy(false);
    }
  };

  const handleChangeTab = async (tabName: string) => {
    if (!config) return;
    await saveSettingDoc('googleSheets', { ...config, sheetName: tabName }, 'Google Sheets Tab');
    await onRefresh();
    onNotify('success', `Active worksheet switched to "${tabName}".`);
  };

  const handleTestConnection = async () => {
    if (!config?.spreadsheetId) return;
    setBusy(true);
    try {
      const token = await ensureToken();
      if (!token) return;
      const meta = await fetchSpreadsheetMetadata(token, config.spreadsheetId);
      setSheetMeta(meta);
      onNotify('success', `Connection verified: "${meta.title}" (${meta.sheets.length} tab(s)).`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Connection test failed.');
    } finally {
      setBusy(false);
    }
  };

  const handlePreviewImport = async () => {
    if (!config?.spreadsheetId || !config?.sheetName) {
      onNotify('warning', 'Select or create a Google Sheet first.');
      return;
    }
    setBusy(true);
    try {
      const token = await ensureToken();
      if (!token) return;
      const rows = await readSheetRows(token, config.spreadsheetId, config.sheetName);
      const parsed = parseAndCompareSheetRows(rows, medicines, lowStockThreshold);
      setImportPreview(parsed);

      // Persist detected conflicts so admin can review them cleanly
      for (const c of parsed.conflicts) {
        await saveSyncConflict({
          conflictId: generateId('cnf'),
          medicineId: c.medicineId,
          medicineName: c.medicineName,
          firestoreSnapshot: c.existing,
          sheetSnapshot: c.incoming,
          status: 'pending',
          detectedAt: new Date().toISOString(),
        });
      }
      if (parsed.conflicts.length > 0) await onRefresh();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to fetch rows from Google Sheets.');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmImport = async () => {
    if (!importPreview) return;
    const toImport =
      importMode === 'add_new'
        ? importPreview.newRecords
        : importMode === 'update_existing'
          ? importPreview.updatedRecords
          : [...importPreview.newRecords, ...importPreview.updatedRecords];

    setBusy(true);
    const startTime = new Date().toISOString();
    try {
      if (toImport.length > 0) {
        await batchSaveMedicines(toImport, 'Google Sheets Import');
      }
      const now = new Date().toISOString();
      if (config) {
        await saveSettingDoc('googleSheets', { ...config, lastSyncedAt: now, syncStatus: 'connected' }, 'Google Sheets Sync');
      }
      await recordSyncLog({
        operationType: 'import',
        startTime,
        endTime: now,
        totalRecords: importPreview.totalRows,
        successfulRecords: toImport.length,
        failedRecords: importPreview.invalidRows.length,
        status: importPreview.invalidRows.length > 0 ? 'partial' : 'success',
      });
      setImportPreview(null);
      await onRefresh();
      onNotify('success', `Imported ${toImport.length} medicine(s) from Google Sheets.`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Import failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmExport = async () => {
    if (!config?.spreadsheetId || !config?.sheetName) return;
    setBusy(true);
    const startTime = new Date().toISOString();
    try {
      const token = await ensureToken();
      if (!token) return;
      const summary = await exportMedicinesToSheet(token, config.spreadsheetId, config.sheetName, medicines);
      const now = new Date().toISOString();
      await saveSettingDoc('googleSheets', { ...config, lastSyncedAt: now, syncStatus: 'connected' }, 'Google Sheets Export');
      await recordSyncLog({
        operationType: 'export',
        startTime,
        endTime: now,
        totalRecords: summary.total,
        successfulRecords: summary.updated + summary.appended,
        failedRecords: 0,
        status: 'success',
      });
      setConfirmExport(false);
      await onRefresh();
      onNotify('success', `Exported to Google Sheets: ${summary.updated} updated, ${summary.appended} appended.`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Export failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleResolveConflict = async (conflict: SyncConflict, winner: 'sheet' | 'firestore') => {
    setBusy(true);
    try {
      const chosen = winner === 'sheet' ? conflict.sheetSnapshot : conflict.firestoreSnapshot;
      const merged: Medicine = {
        ...(chosen as Medicine),
        medicineId: conflict.medicineId,
        medicineName: (chosen.medicineName || conflict.medicineName),
        availableQuantity: Number(chosen.availableQuantity ?? 0),
        availabilityStatus: (chosen.availabilityStatus || 'Out of Stock'),
        publicVisibility: Boolean(chosen.publicVisibility ?? true),
        updatedSource: winner === 'sheet' ? 'Google_Sheets' : 'Firebase_Admin',
        lastSyncedAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      merged.lastSyncedHash = computeMedicineHash(merged);
      await saveMedicine(merged);
      await deleteSyncConflict(conflict.conflictId);
      setActiveConflict(null);
      await onRefresh();
      onNotify('success', `Resolved conflict using ${winner === 'sheet' ? 'Google Sheets' : 'Firebase'} version.`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to resolve conflict.');
    } finally {
      setBusy(false);
    }
  };

  const handleDisconnect = async () => {
    setBusy(true);
    try {
      clearAccessToken();
      onTokenChange(null);
      if (config) {
        await saveSettingDoc('googleSheets', { ...config, syncStatus: 'disconnected' }, 'Google Sheets Disconnect');
      }
      setConfirmDisconnect(false);
      await onRefresh();
      onNotify('info', 'Google Sheets disconnected. Your website continues running smoothly from Firestore.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Status Banner */}
      <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-hairline)] p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <FileSpreadsheet className="w-6 h-6 text-emerald-600 shrink-0 mt-0.5" />
          <div>
            <h3 className="font-display text-base font-semibold text-[var(--text-main)]">
              Google Sheets Medicine Database
            </h3>
            <p className="text-xs text-[var(--text-secondary)] mt-1">
              {config?.spreadsheetName
                ? `Connected to "${config.spreadsheetName}" · Tab: ${config.sheetName || 'Medicine_Database'}`
                : 'No spreadsheet linked yet. Your website keeps running from Firebase Firestore even when disconnected.'}
            </p>
            <p className="text-[11px] text-[var(--text-secondary)] mt-1 font-mono-data">
              Session OAuth: {hasGoogleToken ? 'Active (in-memory only)' : 'Needs reconnect'} · Last sync:{' '}
              {config?.lastSyncedAt ? formatDateTime(config.lastSyncedAt) : 'Never'}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {!hasGoogleToken ? (
            <button
              type="button"
              disabled={busy}
              onClick={handleConnect}
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-[var(--color-primary)] text-white hover:opacity-90 cursor-pointer"
            >
              Connect Google Account
            </button>
          ) : (
            <button
              type="button"
              disabled={busy}
              onClick={handleTestConnection}
              className="px-3 py-2 text-xs font-medium rounded-lg border border-[var(--border-hairline)] hover:bg-[var(--bg-subtle)] cursor-pointer"
            >
              Test Connection
            </button>
          )}
          {config?.spreadsheetUrl && (
            <a
              href={config.spreadsheetUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[var(--border-hairline)] hover:bg-[var(--bg-subtle)]"
            >
              Open Sheet <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}
          {config?.spreadsheetId && (
            <button
              type="button"
              onClick={() => setConfirmDisconnect(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg text-red-600 border border-red-200 dark:border-red-900 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
            >
              <Unlink className="w-3.5 h-3.5" />
              Disconnect
            </button>
          )}
        </div>
      </div>

      {/* Actions */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <button
          type="button"
          disabled={busy}
          onClick={handleCreateSheet}
          className="rounded-xl bg-[var(--bg-card)] border border-[var(--border-hairline)] p-4 text-left hover:border-[var(--color-primary)]/50 cursor-pointer"
        >
          <Plus className="w-5 h-5 text-[var(--color-primary)]" />
          <p className="mt-2 text-sm font-semibold text-[var(--text-main)]">Create Medicine Sheet</p>
          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">Auto-creates Columns A–T &amp; Instructions</p>
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={handleBrowseDrive}
          className="rounded-xl bg-[var(--bg-card)] border border-[var(--border-hairline)] p-4 text-left hover:border-[var(--color-primary)]/50 cursor-pointer"
        >
          <FileSpreadsheet className="w-5 h-5 text-[var(--color-primary)]" />
          <p className="mt-2 text-sm font-semibold text-[var(--text-main)]">Select Existing Sheet</p>
          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">Browse spreadsheets from Google Drive</p>
        </button>
        <button
          type="button"
          disabled={busy || !config?.spreadsheetId}
          onClick={handlePreviewImport}
          className="rounded-xl bg-[var(--bg-card)] border border-[var(--border-hairline)] p-4 text-left hover:border-[var(--color-primary)]/50 cursor-pointer disabled:opacity-50"
        >
          <Download className="w-5 h-5 text-emerald-600" />
          <p className="mt-2 text-sm font-semibold text-[var(--text-main)]">Import → Firestore</p>
          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">Validate rows &amp; preview before save</p>
        </button>
        <button
          type="button"
          disabled={busy || !config?.spreadsheetId}
          onClick={() => setConfirmExport(true)}
          className="rounded-xl bg-[var(--bg-card)] border border-[var(--border-hairline)] p-4 text-left hover:border-[var(--color-primary)]/50 cursor-pointer disabled:opacity-50"
        >
          <Upload className="w-5 h-5 text-[var(--color-primary)]" />
          <p className="mt-2 text-sm font-semibold text-[var(--text-main)]">Export → Google Sheet</p>
          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">Update matching IDs &amp; append new</p>
        </button>
      </div>

      {/* Worksheet Picker */}
      {sheetMeta && sheetMeta.sheets.length > 0 && (
        <div className="rounded-xl bg-[var(--bg-card)] border border-[var(--border-hairline)] p-4 flex flex-wrap items-center gap-3">
          <span className="text-xs font-medium text-[var(--text-secondary)]">Active Worksheet Tab:</span>
          <select
            value={config?.sheetName || sheetMeta.sheets[0].title}
            onChange={(e) => handleChangeTab(e.target.value)}
            className="px-3 py-1.5 text-xs rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-main)]"
          >
            {sheetMeta.sheets.map((s) => (
              <option key={s.sheetId} value={s.title}>{s.title}</option>
            ))}
          </select>
        </div>
      )}

      {/* Drive Spreadsheet Browser */}
      {driveFiles.length > 0 && (
        <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-hairline)] p-5">
          <h4 className="font-display text-sm font-semibold text-[var(--text-main)] mb-3">
            Your Google Drive Spreadsheets
          </h4>
          <ul className="divide-y divide-[var(--border-hairline)] text-sm max-h-60 overflow-y-auto">
            {driveFiles.map((file) => (
              <li key={file.id} className="py-2.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-medium text-[var(--text-main)] truncate">{file.name}</p>
                  <p className="text-[11px] font-mono-data text-[var(--text-secondary)]">
                    Modified {file.modifiedTime ? formatDateTime(file.modifiedTime) : '—'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleSelectSpreadsheet(file.id)}
                  className="px-3 py-1.5 text-xs font-medium rounded-lg bg-[var(--bg-subtle)] text-[var(--color-primary)] hover:opacity-90 cursor-pointer shrink-0"
                >
                  Select
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Pending Sync Conflicts */}
      {syncConflicts.length > 0 && (
        <div className="rounded-2xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 p-5 space-y-3">
          <div className="flex items-center gap-2 text-amber-900 dark:text-amber-200 font-display text-sm font-semibold">
            <AlertTriangle className="w-4 h-4" />
            Sync Conflicts Awaiting Resolution ({syncConflicts.length})
          </div>
          {syncConflicts.map((c) => (
            <div key={c.conflictId} className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-[var(--bg-card)] rounded-xl p-3 border border-[var(--border-hairline)]">
              <div className="text-xs">
                <p className="font-semibold text-[var(--text-main)]">{c.medicineName}</p>
                <p className="font-mono-data text-[var(--text-secondary)]">{c.medicineId}</p>
              </div>
              <button
                type="button"
                onClick={() => setActiveConflict(c)}
                className="px-3 py-1.5 text-xs font-medium rounded-lg bg-amber-600 text-white hover:bg-amber-700 cursor-pointer"
              >
                Review Both
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Sync History */}
      <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-hairline)] p-5">
        <div className="flex items-center justify-between mb-3">
          <h4 className="font-display text-sm font-semibold text-[var(--text-main)]">Sync History</h4>
          <RefreshCw className={`w-4 h-4 text-[var(--text-secondary)] ${busy ? 'animate-spin' : ''}`} />
        </div>
        {syncLogs.length === 0 ? (
          <p className="text-xs text-[var(--text-secondary)]">No synchronization runs recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="text-[var(--text-secondary)] border-b border-[var(--border-hairline)]">
                <tr>
                  <th className="py-2 pr-4">Operation</th>
                  <th className="py-2 pr-4">Started</th>
                  <th className="py-2 pr-4 text-right">OK</th>
                  <th className="py-2 pr-4 text-right">Failed</th>
                  <th className="py-2">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)]">
                {syncLogs.map((log) => (
                  <tr key={log.syncId}>
                    <td className="py-2 pr-4 font-medium capitalize">{log.operationType.replace('_', ' ')}</td>
                    <td className="py-2 pr-4 font-mono-data text-[var(--text-secondary)]">{formatDateTime(log.startTime)}</td>
                    <td className="py-2 pr-4 text-right font-mono-data text-emerald-700 dark:text-emerald-400">{log.successfulRecords}</td>
                    <td className="py-2 pr-4 text-right font-mono-data text-red-600">{log.failedRecords}</td>
                    <td className="py-2 font-medium capitalize">{log.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Security / Architecture note */}
      <p className="text-xs text-[var(--text-secondary)] leading-relaxed flex items-start gap-2">
        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
        Google OAuth access tokens are held strictly in browser memory during your active admin session and never written to Firestore or localStorage. Automated unattended daily/weekly cron sync requires deploying scheduled Cloud Functions on your Firebase project.
      </p>

      {/* Import Preview Modal */}
      {importPreview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-xl rounded-2xl bg-[var(--bg-card)] border border-[var(--border-hairline)] p-6 shadow-2xl space-y-4">
            <h3 className="font-display text-lg font-bold text-[var(--text-main)]">Google Sheets Import Preview</h3>
            {!importPreview.headerValid ? (
              <div className="text-sm text-red-600 space-y-1">
                {importPreview.headerErrors.map((e) => <p key={e}>{e}</p>)}
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
                  <div className="rounded-lg bg-[var(--bg-subtle)] p-3">
                    <p className="font-mono-data text-lg font-bold">{importPreview.totalRows}</p>
                    <p className="text-[11px] text-[var(--text-secondary)]">Total</p>
                  </div>
                  <div className="rounded-lg bg-emerald-50 dark:bg-emerald-950/30 p-3">
                    <p className="font-mono-data text-lg font-bold text-emerald-700 dark:text-emerald-400">{importPreview.newRecords.length}</p>
                    <p className="text-[11px] text-[var(--text-secondary)]">New</p>
                  </div>
                  <div className="rounded-lg bg-blue-50 dark:bg-blue-950/30 p-3">
                    <p className="font-mono-data text-lg font-bold text-blue-700 dark:text-blue-400">{importPreview.updatedRecords.length}</p>
                    <p className="text-[11px] text-[var(--text-secondary)]">Updated</p>
                  </div>
                  <div className="rounded-lg bg-red-50 dark:bg-red-950/30 p-3">
                    <p className="font-mono-data text-lg font-bold text-red-700 dark:text-red-400">{importPreview.invalidRows.length}</p>
                    <p className="text-[11px] text-[var(--text-secondary)]">Invalid</p>
                  </div>
                </div>
                <select
                  value={importMode}
                  onChange={(e) => setImportMode(e.target.value as typeof importMode)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-main)]"
                >
                  <option value="upsert">Add + Update Valid Records</option>
                  <option value="add_new">Add New Records Only</option>
                  <option value="update_existing">Update Existing Records Only</option>
                </select>
                {importPreview.invalidRows.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      downloadCsv(
                        'sheet-import-errors.csv',
                        ['Row', 'Medicine_ID', 'Reason'],
                        importPreview.invalidRows.map((r) => [r.rowNumber, r.medicineId, r.reason])
                      )
                    }
                    className="text-xs text-red-600 font-medium hover:underline cursor-pointer"
                  >
                    Download Error Report CSV ({importPreview.invalidRows.length})
                  </button>
                )}
              </>
            )}
            <div className="flex justify-end gap-2 pt-3 border-t border-[var(--border-hairline)]">
              <button type="button" onClick={() => setImportPreview(null)} className="px-4 py-2 text-sm rounded-lg border border-[var(--border-hairline)] cursor-pointer">Cancel</button>
              {importPreview.headerValid && (
                <button type="button" disabled={busy} onClick={handleConfirmImport} className="px-4 py-2 text-sm font-semibold rounded-lg bg-[var(--color-primary)] text-white hover:opacity-90 cursor-pointer">
                  Confirm Import
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Conflict Resolution Modal */}
      {activeConflict && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-2xl rounded-2xl bg-[var(--bg-card)] border border-[var(--border-hairline)] p-6 shadow-2xl space-y-4">
            <h3 className="font-display text-lg font-bold text-[var(--text-main)]">
              Resolve Conflict: {activeConflict.medicineName}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="rounded-xl border border-[var(--border-hairline)] p-4 space-y-1.5">
                <p className="font-semibold text-[var(--color-primary)]">Firebase Version</p>
                <p>Qty: <span className="font-mono-data">{activeConflict.firestoreSnapshot.availableQuantity}</span></p>
                <p>MRP: <span className="font-mono-data">₹{activeConflict.firestoreSnapshot.mrp}</span></p>
                <p>Status: {activeConflict.firestoreSnapshot.availabilityStatus}</p>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleResolveConflict(activeConflict, 'firestore')}
                  className="mt-3 w-full py-2 rounded-lg bg-[var(--color-primary)] text-white font-semibold cursor-pointer"
                >
                  Keep Firebase Version
                </button>
              </div>
              <div className="rounded-xl border border-[var(--border-hairline)] p-4 space-y-1.5">
                <p className="font-semibold text-emerald-700 dark:text-emerald-400">Google Sheets Version</p>
                <p>Qty: <span className="font-mono-data">{activeConflict.sheetSnapshot.availableQuantity}</span></p>
                <p>MRP: <span className="font-mono-data">₹{activeConflict.sheetSnapshot.mrp}</span></p>
                <p>Status: {activeConflict.sheetSnapshot.availabilityStatus}</p>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleResolveConflict(activeConflict, 'sheet')}
                  className="mt-3 w-full py-2 rounded-lg bg-emerald-600 text-white font-semibold cursor-pointer"
                >
                  Keep Google Sheets Version
                </button>
              </div>
            </div>
            <div className="flex justify-end">
              <button type="button" onClick={() => setActiveConflict(null)} className="px-4 py-2 text-xs rounded-lg border border-[var(--border-hairline)] cursor-pointer">
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        open={confirmExport}
        title="Export Medicines to Google Sheets?"
        description={`This will update matching Medicine_ID rows and append new medicines from Firestore (${medicines.length} total items) into "${config?.sheetName}".`}
        confirmLabel="Export Now"
        busy={busy}
        onConfirm={handleConfirmExport}
        onCancel={() => setConfirmExport(false)}
      />

      <ConfirmModal
        open={confirmDisconnect}
        title="Disconnect Google Sheets?"
        description="Your public website and admin panel will continue operating smoothly using Firebase Firestore."
        confirmLabel="Disconnect"
        destructive
        busy={busy}
        onConfirm={handleDisconnect}
        onCancel={() => setConfirmDisconnect(false)}
      />
    </div>
  );
};
