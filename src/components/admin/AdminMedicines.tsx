import React, { useMemo, useRef, useState } from 'react';
import {
  Plus,
  Pencil,
  Trash2,
  Search,
  Upload,
  Download,
  CheckCircle2,
  X,
} from 'lucide-react';
import {
  Category,
  Manufacturer,
  Medicine,
  StockMetaSettings,
  StockUpdateLog,
} from '../../types/pharmacy';
import {
  batchSaveMedicines,
  confirmStockReview,
  deleteEntityDoc,
  recordSyncLog,
  saveEntityDoc,
  saveMedicine,
  saveSettingDoc,
} from '../../services/firestoreService';
import {
  downloadMedicineTemplate,
  exportMedicinesFile,
  parseMedicineUploadFile,
} from '../../services/bulkExcel';
import { SheetParseResult } from '../../services/googleSheets';
import { computeMedicineHash, computeStockStatus, downloadCsv, formatDateTime, generateId } from '../../utils/helpers';
import { ConfirmModal } from '../CommonUI';

interface AdminMedicinesProps {
  mode: 'medicines' | 'categories' | 'manufacturers' | 'stock';
  medicines: Medicine[];
  categories: Category[];
  manufacturers: Manufacturer[];
  stockMeta: StockMetaSettings;
  stockUpdates: StockUpdateLog[];
  onRefresh: () => Promise<void>;
  onNotify: (type: 'success' | 'error' | 'warning' | 'info', text: string) => void;
}

const emptyMedicine = (): Medicine => ({
  medicineId: `MED-${Math.floor(1000 + Math.random() * 9000)}`,
  medicineName: '',
  brandName: '',
  genericName: '',
  composition: '',
  manufacturer: '',
  category: '',
  strength: '',
  dosageForm: 'Tablet',
  packSize: '',
  availableQuantity: 0,
  stockUnit: 'Strips',
  availabilityStatus: 'Out of Stock',
  mrp: 0,
  batchNumber: '',
  expiryDate: '',
  ptr: 0,
  ptc: 0,
  prescriptionRequired: false,
  publicVisibility: true,
  updatedSource: 'Firebase_Admin',
  updatedAt: new Date().toISOString(),
});

export const AdminMedicines: React.FC<AdminMedicinesProps> = ({
  mode,
  medicines,
  categories,
  manufacturers,
  stockMeta,
  stockUpdates,
  onRefresh,
  onNotify,
}) => {
  const [search, setSearch] = useState('');
  const [editingMed, setEditingMed] = useState<Medicine | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{ col: string; id: string; label: string } | null>(null);
  const [busy, setBusy] = useState(false);

  // Bulk Excel/CSV import preview state
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [importPreview, setImportPreview] = useState<SheetParseResult | null>(null);
  const [importMode, setImportMode] = useState<'upsert' | 'add_new' | 'update_existing'>('upsert');

  // Category & Manufacturer modal state
  const [catName, setCatName] = useState('');
  const [catDesc, setCatDesc] = useState('');
  const [mfgName, setMfgName] = useState('');
  const [mfgCountry, setMfgCountry] = useState('India');

  // Stock review state
  const [reviewSummary, setReviewSummary] = useState('Verified physical counter stock against digital directory.');
  const [reviewDays, setReviewDays] = useState(stockMeta.reviewFrequencyDays || 7);
  const [lowThreshold, setLowThreshold] = useState(stockMeta.lowStockThreshold || 10);
  const [showBatch, setShowBatch] = useState(Boolean(stockMeta.showBatchPublicly));
  const [showRates, setShowRates] = useState(Boolean(stockMeta.showCommercialRatesPublicly));

  const filteredMeds = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return medicines;
    return medicines.filter((m) =>
      [m.medicineId, m.medicineName, m.brandName, m.genericName, m.composition, m.manufacturer, m.category]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(q)
    );
  }, [medicines, search]);

  const handleSaveMed = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMed) return;
    if (!editingMed.medicineId.trim() || !/^[a-zA-Z0-9_-]{1,128}$/.test(editingMed.medicineId.trim())) {
      onNotify('error', 'Medicine_ID must use only letters, numbers, hyphens, or underscores.');
      return;
    }
    if (!editingMed.medicineName.trim()) {
      onNotify('error', 'Medicine Name is required.');
      return;
    }
    setBusy(true);
    try {
      const status = computeStockStatus(
        Number(editingMed.availableQuantity) || 0,
        stockMeta.lowStockThreshold ?? 10,
        editingMed.expiryDate
      );
      const cleanMed: Medicine = {
        ...editingMed,
        medicineId: editingMed.medicineId.trim(),
        availabilityStatus: status,
        updatedSource: 'Firebase_Admin',
        updatedAt: new Date().toISOString(),
      };
      cleanMed.lastSyncedHash = computeMedicineHash(cleanMed);
      await saveMedicine(cleanMed);
      setEditingMed(null);
      await onRefresh();
      onNotify('success', `Saved ${cleanMed.medicineName}.`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to save medicine.');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      await deleteEntityDoc(deleteTarget.col, deleteTarget.id, deleteTarget.label);
      setDeleteTarget(null);
      await onRefresh();
      onNotify('success', `Deleted ${deleteTarget.label}.`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Delete failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    try {
      const parsed = await parseMedicineUploadFile(file, medicines, stockMeta.lowStockThreshold ?? 10);
      setImportPreview(parsed);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Could not parse uploaded spreadsheet.');
    }
  };

  const executeBulkImport = async () => {
    if (!importPreview) return;
    const toSave =
      importMode === 'add_new'
        ? importPreview.newRecords
        : importMode === 'update_existing'
          ? importPreview.updatedRecords
          : [...importPreview.newRecords, ...importPreview.updatedRecords];

    if (toSave.length === 0) {
      onNotify('info', 'No records to import for the selected mode.');
      return;
    }

    setBusy(true);
    const startTime = new Date().toISOString();
    try {
      const stamped = toSave.map((m) => ({
        ...m,
        updatedSource: 'Bulk_Import' as const,
        updatedAt: new Date().toISOString(),
      }));
      await batchSaveMedicines(stamped, 'Bulk File Import');
      await recordSyncLog({
        operationType: 'bulk_xlsx',
        startTime,
        endTime: new Date().toISOString(),
        totalRecords: importPreview.totalRows,
        successfulRecords: stamped.length,
        failedRecords: importPreview.invalidRows.length,
        status: importPreview.invalidRows.length > 0 ? 'partial' : 'success',
      });
      setImportPreview(null);
      await onRefresh();
      onNotify('success', `Imported ${stamped.length} medicine(s) into Firestore.`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Bulk import failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!catName.trim()) return;
    setBusy(true);
    try {
      const id = generateId('cat');
      await saveEntityDoc(
        'categories',
        id,
        {
          categoryId: id,
          name: catName.trim(),
          description: catDesc.trim(),
          displayOrder: categories.length + 1,
          publicVisibility: true,
        },
        catName.trim()
      );
      setCatName('');
      setCatDesc('');
      await onRefresh();
      onNotify('success', 'Category added.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to save category.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveManufacturer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mfgName.trim()) return;
    setBusy(true);
    try {
      const id = generateId('mfg');
      await saveEntityDoc(
        'manufacturers',
        id,
        {
          manufacturerId: id,
          name: mfgName.trim(),
          country: mfgCountry.trim(),
          publicVisibility: true,
        },
        mfgName.trim()
      );
      setMfgName('');
      await onRefresh();
      onNotify('success', 'Manufacturer added.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to save manufacturer.');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmStock = async () => {
    setBusy(true);
    try {
      await confirmStockReview(reviewSummary, medicines.length, reviewDays);
      await onRefresh();
      onNotify('success', 'Stock review confirmed and next reminder scheduled.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Could not confirm stock review.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveStockConfig = async () => {
    setBusy(true);
    try {
      await saveSettingDoc(
        'stockMeta',
        {
          ...stockMeta,
          lowStockThreshold: Number(lowThreshold) || 10,
          reviewFrequencyDays: Number(reviewDays) || 7,
          showBatchPublicly: showBatch,
          showCommercialRatesPublicly: showRates,
        },
        'Stock Settings'
      );
      await onRefresh();
      onNotify('success', 'Stock display preferences saved.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setBusy(false);
    }
  };

  if (mode === 'categories') {
    return (
      <div className="space-y-6">
        <form onSubmit={handleSaveCategory} className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-hairline)] p-5 grid grid-cols-1 sm:grid-cols-3 gap-3">
          <input
            type="text"
            value={catName}
            onChange={(e) => setCatName(e.target.value)}
            placeholder="Category name"
            required
            className="px-3 py-2 text-sm rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-main)]"
          />
          <input
            type="text"
            value={catDesc}
            onChange={(e) => setCatDesc(e.target.value)}
            placeholder="Short description (optional)"
            className="px-3 py-2 text-sm rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-main)]"
          />
          <button
            type="submit"
            disabled={busy}
            className="px-4 py-2 text-sm font-medium rounded-lg bg-[var(--color-primary)] text-white hover:opacity-90 cursor-pointer"
          >
            Add Category
          </button>
        </form>
        <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-hairline)] divide-y divide-[var(--border-hairline)]">
          {categories.map((cat) => (
            <div key={cat.categoryId} className="px-5 py-3.5 flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-medium text-[var(--text-main)]">{cat.name}</p>
                {cat.description && <p className="text-xs text-[var(--text-secondary)]">{cat.description}</p>}
              </div>
              <button
                type="button"
                onClick={() => setDeleteTarget({ col: 'categories', id: cat.categoryId, label: cat.name })}
                className="p-2 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-lg cursor-pointer"
                aria-label={`Delete ${cat.name}`}
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
        <ConfirmModal
          open={Boolean(deleteTarget)}
          title="Delete Category?"
          description={`Remove "${deleteTarget?.label}" from your category list?`}
          destructive
          busy={busy}
          onConfirm={handleConfirmDelete}
          onCancel={() => setDeleteTarget(null)}
        />
      </div>
    );
  }

  if (mode === 'manufacturers') {
    return (
      <div className="space-y-6">
        <form onSubmit={handleSaveManufacturer} className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-hairline)] p-5 grid grid-cols-1 sm:grid-cols-3 gap-3">
          <input
            type="text"
            value={mfgName}
            onChange={(e) => setMfgName(e.target.value)}
            placeholder="Manufacturer name"
            required
            className="px-3 py-2 text-sm rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-main)]"
          />
          <input
            type="text"
            value={mfgCountry}
            onChange={(e) => setMfgCountry(e.target.value)}
            placeholder="Country"
            className="px-3 py-2 text-sm rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-main)]"
          />
          <button
            type="submit"
            disabled={busy}
            className="px-4 py-2 text-sm font-medium rounded-lg bg-[var(--color-primary)] text-white hover:opacity-90 cursor-pointer"
          >
            Add Manufacturer
          </button>
        </form>
        <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-hairline)] divide-y divide-[var(--border-hairline)]">
          {manufacturers.map((mfg) => (
            <div key={mfg.manufacturerId} className="px-5 py-3.5 flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-medium text-[var(--text-main)]">{mfg.name}</p>
                <p className="text-xs text-[var(--text-secondary)]">{mfg.country || 'India'}</p>
              </div>
              <button
                type="button"
                onClick={() => setDeleteTarget({ col: 'manufacturers', id: mfg.manufacturerId, label: mfg.name })}
                className="p-2 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-lg cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
        <ConfirmModal
          open={Boolean(deleteTarget)}
          title="Delete Manufacturer?"
          description={`Remove "${deleteTarget?.label}"?`}
          destructive
          busy={busy}
          onConfirm={handleConfirmDelete}
          onCancel={() => setDeleteTarget(null)}
        />
      </div>
    );
  }

  if (mode === 'stock') {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-hairline)] p-5 space-y-4">
            <h3 className="font-display text-base font-semibold text-[var(--text-main)]">
              Confirm Weekly Stock Review
            </h3>
            <p className="text-xs text-[var(--text-secondary)]">
              Stock is never marked updated automatically. Confirm below only after reviewing actual shelf quantities.
            </p>
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Review Notes</label>
              <textarea
                rows={3}
                value={reviewSummary}
                onChange={(e) => setReviewSummary(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-main)]"
              />
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={handleConfirmStock}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded-lg bg-[var(--color-primary)] text-white hover:opacity-90 cursor-pointer disabled:opacity-50"
            >
              <CheckCircle2 className="w-4 h-4" />
              Confirm Stock Reviewed Today
            </button>
          </div>

          <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-hairline)] p-5 space-y-4">
            <h3 className="font-display text-base font-semibold text-[var(--text-main)]">
              Stock Rules &amp; Public Visibility
            </h3>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-[var(--text-secondary)] mb-1">Low-Stock Threshold</label>
                <input
                  type="number"
                  min={1}
                  value={lowThreshold}
                  onChange={(e) => setLowThreshold(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm font-mono-data rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-main)]"
                />
              </div>
              <div>
                <label className="block text-xs text-[var(--text-secondary)] mb-1">Review Frequency (Days)</label>
                <input
                  type="number"
                  min={1}
                  max={90}
                  value={reviewDays}
                  onChange={(e) => setReviewDays(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm font-mono-data rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-main)]"
                />
              </div>
            </div>
            <label className="flex items-center gap-2.5 text-sm text-[var(--text-main)] cursor-pointer">
              <input type="checkbox" checked={showBatch} onChange={(e) => setShowBatch(e.target.checked)} />
              Show Batch Number publicly (off by default)
            </label>
            <label className="flex items-center gap-2.5 text-sm text-[var(--text-main)] cursor-pointer">
              <input type="checkbox" checked={showRates} onChange={(e) => setShowRates(e.target.checked)} />
              Show PTR / PTC commercial rates publicly (off by default)
            </label>
            <button
              type="button"
              disabled={busy}
              onClick={handleSaveStockConfig}
              className="px-4 py-2 text-xs font-semibold rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-main)] hover:bg-[var(--bg-subtle)] cursor-pointer"
            >
              Save Stock Settings
            </button>
          </div>
        </div>

        <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-hairline)] p-5">
          <h3 className="font-display text-sm font-semibold text-[var(--text-main)] mb-3">Stock Review History</h3>
          {stockUpdates.length === 0 ? (
            <p className="text-xs text-[var(--text-secondary)]">No stock reviews logged yet.</p>
          ) : (
            <ul className="divide-y divide-[var(--border-hairline)] text-sm">
              {stockUpdates.map((u) => (
                <li key={u.updateId} className="py-2.5 flex items-start justify-between gap-4">
                  <div>
                    <p className="text-[var(--text-main)]">{u.summary}</p>
                    <p className="text-xs text-[var(--text-secondary)]">{u.itemsUpdated} item(s) covered</p>
                  </div>
                  <span className="font-mono-data text-xs text-[var(--text-secondary)] whitespace-nowrap">
                    {formatDateTime(u.confirmedAt)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    );
  }

  // Primary Medicines CRUD + Excel/CSV Bulk Import/Export
  return (
    <div className="space-y-5">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-[var(--text-secondary)] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search medicines by ID, name, salt, or brand…"
            className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-main)]"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => downloadMedicineTemplate('xlsx')}
            className="px-3 py-2 text-xs font-medium rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-main)] hover:bg-[var(--bg-subtle)] cursor-pointer"
          >
            Excel Template
          </button>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-main)] hover:bg-[var(--bg-subtle)] cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            Import Excel/CSV
          </button>
          <input ref={fileRef} type="file" accept=".xlsx,.xls,.csv" onChange={handleFileUpload} className="hidden" />
          <button
            type="button"
            onClick={() => exportMedicinesFile(medicines, 'xlsx')}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-main)] hover:bg-[var(--bg-subtle)] cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Export Excel
          </button>
          <button
            type="button"
            onClick={() => setEditingMed(emptyMedicine())}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[var(--color-primary)] text-white hover:opacity-90 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Medicine
          </button>
        </div>
      </div>

      {/* Medicines Table */}
      <div className="overflow-x-auto rounded-2xl bg-[var(--bg-card)] border border-[var(--border-hairline)]">
        <table className="w-full text-sm text-left">
          <thead className="bg-[var(--bg-subtle)] text-xs text-[var(--text-secondary)]">
            <tr>
              <th className="px-4 py-3">ID</th>
              <th className="px-4 py-3">Medicine</th>
              <th className="px-4 py-3">Category</th>
              <th className="px-4 py-3 text-right">Qty</th>
              <th className="px-4 py-3 text-right">MRP</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Public</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border-hairline)]">
            {filteredMeds.map((med) => (
              <tr key={med.medicineId} className="hover:bg-[var(--bg-subtle)]/40">
                <td className="px-4 py-2.5 font-mono-data text-xs text-[var(--text-secondary)] whitespace-nowrap">
                  {med.medicineId}
                </td>
                <td className="px-4 py-2.5">
                  <div className="font-medium text-[var(--text-main)]">{med.medicineName}</div>
                  <div className="text-xs text-[var(--text-secondary)]">{med.manufacturer || '—'}</div>
                </td>
                <td className="px-4 py-2.5 text-xs text-[var(--text-secondary)] whitespace-nowrap">
                  {med.category || '—'}
                </td>
                <td className="px-4 py-2.5 text-right font-mono-data">{med.availableQuantity}</td>
                <td className="px-4 py-2.5 text-right font-mono-data">₹{Number(med.mrp ?? 0).toFixed(2)}</td>
                <td className="px-4 py-2.5 text-xs font-medium whitespace-nowrap">{med.availabilityStatus}</td>
                <td className="px-4 py-2.5 text-xs">{med.publicVisibility ? 'Visible' : 'Hidden'}</td>
                <td className="px-4 py-2.5 text-right whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => setEditingMed({ ...med })}
                    className="p-1.5 text-[var(--color-primary)] hover:bg-[var(--bg-subtle)] rounded cursor-pointer"
                    aria-label="Edit medicine"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget({ col: 'medicines', id: med.medicineId, label: med.medicineName })}
                    className="p-1.5 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 rounded cursor-pointer ml-1"
                    aria-label="Delete medicine"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Add / Edit Medicine Modal */}
      {editingMed && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4" role="dialog" aria-modal="true">
          <form
            onSubmit={handleSaveMed}
            className="w-full max-w-2xl rounded-2xl bg-[var(--bg-card)] border border-[var(--border-hairline)] p-6 shadow-2xl max-h-[92vh] overflow-y-auto space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-[var(--text-main)]">Medicine Record</h3>
              <button type="button" onClick={() => setEditingMed(null)} className="p-1.5 rounded-lg hover:bg-[var(--bg-subtle)] cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
              <div>
                <label className="block text-xs text-[var(--text-secondary)] mb-1">Medicine_ID *</label>
                <input
                  required
                  value={editingMed.medicineId}
                  onChange={(e) => setEditingMed({ ...editingMed, medicineId: e.target.value })}
                  className="w-full px-3 py-2 font-mono-data rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-main)]"
                />
              </div>
              <div>
                <label className="block text-xs text-[var(--text-secondary)] mb-1">Medicine Name *</label>
                <input
                  required
                  value={editingMed.medicineName}
                  onChange={(e) => setEditingMed({ ...editingMed, medicineName: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-main)]"
                />
              </div>
              <div>
                <label className="block text-xs text-[var(--text-secondary)] mb-1">Brand Name</label>
                <input
                  value={editingMed.brandName || ''}
                  onChange={(e) => setEditingMed({ ...editingMed, brandName: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-main)]"
                />
              </div>
              <div>
                <label className="block text-xs text-[var(--text-secondary)] mb-1">Generic Name</label>
                <input
                  value={editingMed.genericName || ''}
                  onChange={(e) => setEditingMed({ ...editingMed, genericName: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-main)]"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs text-[var(--text-secondary)] mb-1">Salt / Composition</label>
                <input
                  value={editingMed.composition || ''}
                  onChange={(e) => setEditingMed({ ...editingMed, composition: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-main)]"
                />
              </div>
              <div>
                <label className="block text-xs text-[var(--text-secondary)] mb-1">Category</label>
                <input
                  list="cat-options"
                  value={editingMed.category || ''}
                  onChange={(e) => setEditingMed({ ...editingMed, category: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-main)]"
                />
                <datalist id="cat-options">
                  {categories.map((c) => <option key={c.categoryId} value={c.name} />)}
                </datalist>
              </div>
              <div>
                <label className="block text-xs text-[var(--text-secondary)] mb-1">Manufacturer</label>
                <input
                  list="mfg-options"
                  value={editingMed.manufacturer || ''}
                  onChange={(e) => setEditingMed({ ...editingMed, manufacturer: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-main)]"
                />
                <datalist id="mfg-options">
                  {manufacturers.map((m) => <option key={m.manufacturerId} value={m.name} />)}
                </datalist>
              </div>
              <div>
                <label className="block text-xs text-[var(--text-secondary)] mb-1">Strength</label>
                <input
                  value={editingMed.strength || ''}
                  onChange={(e) => setEditingMed({ ...editingMed, strength: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-main)]"
                />
              </div>
              <div>
                <label className="block text-xs text-[var(--text-secondary)] mb-1">Dosage Form</label>
                <input
                  value={editingMed.dosageForm || ''}
                  onChange={(e) => setEditingMed({ ...editingMed, dosageForm: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-main)]"
                />
              </div>
              <div>
                <label className="block text-xs text-[var(--text-secondary)] mb-1">Available Quantity *</label>
                <input
                  type="number"
                  min={0}
                  required
                  value={editingMed.availableQuantity}
                  onChange={(e) => setEditingMed({ ...editingMed, availableQuantity: Number(e.target.value) })}
                  className="w-full px-3 py-2 font-mono-data rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-main)]"
                />
              </div>
              <div>
                <label className="block text-xs text-[var(--text-secondary)] mb-1">MRP (₹)</label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={editingMed.mrp ?? 0}
                  onChange={(e) => setEditingMed({ ...editingMed, mrp: Number(e.target.value) })}
                  className="w-full px-3 py-2 font-mono-data rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-main)]"
                />
              </div>
              <div>
                <label className="block text-xs text-[var(--text-secondary)] mb-1">Batch Number (Private)</label>
                <input
                  value={editingMed.batchNumber || ''}
                  onChange={(e) => setEditingMed({ ...editingMed, batchNumber: e.target.value })}
                  className="w-full px-3 py-2 font-mono-data rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-main)]"
                />
              </div>
              <div>
                <label className="block text-xs text-[var(--text-secondary)] mb-1">Expiry Date</label>
                <input
                  type="date"
                  value={editingMed.expiryDate || ''}
                  onChange={(e) => setEditingMed({ ...editingMed, expiryDate: e.target.value })}
                  className="w-full px-3 py-2 font-mono-data rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-main)]"
                />
              </div>
            </div>
            <div className="flex flex-wrap gap-5 pt-2">
              <label className="flex items-center gap-2 text-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={editingMed.publicVisibility}
                  onChange={(e) => setEditingMed({ ...editingMed, publicVisibility: e.target.checked })}
                />
                Public Visibility
              </label>
              <label className="flex items-center gap-2 text-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(editingMed.prescriptionRequired)}
                  onChange={(e) => setEditingMed({ ...editingMed, prescriptionRequired: e.target.checked })}
                />
                Prescription Required (Rx)
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-3 border-t border-[var(--border-hairline)]">
              <button type="button" onClick={() => setEditingMed(null)} className="px-4 py-2 text-sm rounded-lg border border-[var(--border-hairline)] cursor-pointer">
                Cancel
              </button>
              <button type="submit" disabled={busy} className="px-4 py-2 text-sm font-semibold rounded-lg bg-[var(--color-primary)] text-white hover:opacity-90 cursor-pointer">
                {busy ? 'Saving…' : 'Save Medicine'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Bulk File Import Preview Modal */}
      {importPreview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-xl rounded-2xl bg-[var(--bg-card)] border border-[var(--border-hairline)] p-6 shadow-2xl space-y-4">
            <h3 className="font-display text-lg font-bold text-[var(--text-main)]">Bulk Import Preview</h3>
            {!importPreview.headerValid ? (
              <div className="text-sm text-red-600 space-y-1">
                {importPreview.headerErrors.map((err) => <p key={err}>{err}</p>)}
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
                  <div className="rounded-lg bg-[var(--bg-subtle)] p-3">
                    <p className="font-mono-data text-lg font-bold">{importPreview.totalRows}</p>
                    <p className="text-[11px] text-[var(--text-secondary)]">Total Rows</p>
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
                  <option value="upsert">Add + Update Records</option>
                  <option value="add_new">Add New Records Only</option>
                  <option value="update_existing">Update Existing Records Only</option>
                </select>
                {importPreview.invalidRows.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      downloadCsv(
                        'import-error-report.csv',
                        ['Row', 'Medicine_ID', 'Reason'],
                        importPreview.invalidRows.map((r) => [r.rowNumber, r.medicineId, r.reason])
                      )
                    }
                    className="text-xs font-medium text-red-600 hover:underline cursor-pointer"
                  >
                    Download Error Report CSV ({importPreview.invalidRows.length} rows)
                  </button>
                )}
              </>
            )}
            <div className="flex justify-end gap-2 pt-3 border-t border-[var(--border-hairline)]">
              <button type="button" onClick={() => setImportPreview(null)} className="px-4 py-2 text-sm rounded-lg border border-[var(--border-hairline)] cursor-pointer">
                Cancel
              </button>
              {importPreview.headerValid && (
                <button type="button" disabled={busy} onClick={executeBulkImport} className="px-4 py-2 text-sm font-semibold rounded-lg bg-[var(--color-primary)] text-white hover:opacity-90 cursor-pointer">
                  {busy ? 'Importing…' : 'Confirm Import'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Medicine Record?"
        description={`Permanently delete "${deleteTarget?.label}" from Firestore?`}
        destructive
        busy={busy}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
