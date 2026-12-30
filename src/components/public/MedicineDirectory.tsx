import React, { useEffect, useMemo, useState } from 'react';
import {
  Search,
  LayoutGrid,
  List,
  ChevronLeft,
  ChevronRight,
  X,
  Phone,
  AlertCircle,
  Info,
} from 'lucide-react';
import { ContactSettings, Medicine, StockMetaSettings, StockStatus } from '../../types/pharmacy';
import { formatShortDate, isExpiredDate } from '../../utils/helpers';
import { WhatsAppIcon } from './OfficialIcons';

interface MedicineDirectoryProps {
  medicines: Medicine[];
  stockMeta: StockMetaSettings;
  contact: ContactSettings;
  disclaimer: string;
  initialCategory?: string;
}

const PAGE_SIZE = 10;

export const MedicineDirectory: React.FC<MedicineDirectoryProps> = ({
  medicines,
  stockMeta,
  contact,
  disclaimer,
  initialCategory = 'All',
}) => {
  const [rawSearch, setRawSearch] = useState('');
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState(initialCategory);
  const [statusFilter, setStatusFilter] = useState<'All' | StockStatus>('All');
  const [formFilter, setFormFilter] = useState('All');
  const [sortBy, setSortBy] = useState<'name_asc' | 'name_desc' | 'mrp_asc' | 'mrp_desc'>('name_asc');
  const [viewMode, setViewMode] = useState<'table' | 'cards'>('table');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<Medicine | null>(null);

  useEffect(() => {
    setCategoryFilter(initialCategory);
    setPage(1);
  }, [initialCategory]);

  useEffect(() => {
    const id = window.setTimeout(() => {
      setSearch(rawSearch.trim().toLowerCase());
      setPage(1);
    }, 200);
    return () => window.clearTimeout(id);
  }, [rawSearch]);

  const normalizedMedicines = useMemo(() => {
    return medicines
      .filter((m) => m.publicVisibility !== false)
      .map((m) => {
        const expired = isExpiredDate(m.expiryDate);
        let safeStatus: StockStatus = m.availabilityStatus;
        if (expired) safeStatus = 'Expired';
        else if (m.availableQuantity <= 0) safeStatus = 'Out of Stock';
        else if (m.availableQuantity <= (stockMeta.lowStockThreshold ?? 10)) safeStatus = 'Limited Stock';
        else safeStatus = 'Available';
        return { ...m, availabilityStatus: safeStatus };
      });
  }, [medicines, stockMeta.lowStockThreshold]);

  const categories = useMemo(
    () => ['All', ...Array.from(new Set(normalizedMedicines.map((m) => m.category).filter(Boolean) as string[])).sort()],
    [normalizedMedicines]
  );
  const dosageForms = useMemo(
    () => ['All', ...Array.from(new Set(normalizedMedicines.map((m) => m.dosageForm).filter(Boolean) as string[])).sort()],
    [normalizedMedicines]
  );

  const filtered = useMemo(() => {
    let list = normalizedMedicines.filter((m) => {
      if (categoryFilter !== 'All' && m.category !== categoryFilter) return false;
      if (statusFilter !== 'All' && m.availabilityStatus !== statusFilter) return false;
      if (formFilter !== 'All' && m.dosageForm !== formFilter) return false;
      if (search) {
        const hay = [m.medicineName, m.brandName, m.genericName, m.composition, m.manufacturer]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(search)) return false;
      }
      return true;
    });
    list = [...list].sort((a, b) => {
      if (sortBy === 'name_asc') return a.medicineName.localeCompare(b.medicineName);
      if (sortBy === 'name_desc') return b.medicineName.localeCompare(a.medicineName);
      if (sortBy === 'mrp_asc') return (a.mrp ?? 0) - (b.mrp ?? 0);
      return (b.mrp ?? 0) - (a.mrp ?? 0);
    });
    return list;
  }, [normalizedMedicines, categoryFilter, statusFilter, formFilter, search, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const paginated = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const statusColor = (status: StockStatus) => {
    switch (status) {
      case 'Available':
        return 'text-emerald-700 dark:text-emerald-400';
      case 'Limited Stock':
        return 'text-amber-700 dark:text-amber-400';
      default:
        return 'text-red-700 dark:text-red-400';
    }
  };

  const whatsappNum = contact.whatsapp.replace(/[^0-9]/g, '');

  return (
    <section id="medicines" className="scroll-mt-20 py-14 sm:py-16 bg-[var(--bg-card)] border-t border-[var(--border-hairline)]">
      <div className="max-w-6xl mx-auto px-4 sm:px-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-[var(--border-hairline)]">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[var(--text-main)]">
              Complete Medicine List
            </h2>
            <p className="mt-2 text-base font-medium text-[var(--text-secondary)]">
              Search any medicine, salt, or brand. Last reviewed:{' '}
              <strong className="font-mono-data text-[var(--text-main)]">{formatShortDate(stockMeta.lastStockUpdatedAt)}</strong>
              <span aria-hidden="true" className="mx-2">·</span>
              <span className="font-mono-data font-semibold">{filtered.length}</span> items
            </p>
          </div>
          <div className="flex items-center gap-1 p-1 bg-[var(--bg-subtle)] rounded-xl self-start">
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg transition-colors cursor-pointer ${
                viewMode === 'table'
                  ? 'bg-[var(--bg-card)] text-[var(--text-main)] shadow-xs'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-main)]'
              }`}
            >
              <List className="w-4 h-4" />
              List
            </button>
            <button
              type="button"
              onClick={() => setViewMode('cards')}
              className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg transition-colors cursor-pointer ${
                viewMode === 'cards'
                  ? 'bg-[var(--bg-card)] text-[var(--text-main)] shadow-xs'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-main)]'
              }`}
            >
              <LayoutGrid className="w-4 h-4" />
              Cards
            </button>
          </div>
        </div>

        {/* Search & Filters */}
        <div className="mt-6 space-y-4">
          <div className="relative">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-[var(--text-secondary)]" />
            <input
              type="text"
              value={rawSearch}
              onChange={(e) => setRawSearch(e.target.value)}
              placeholder="Search medicine name, generic salt, or company…"
              className="w-full pl-12 pr-4 py-3.5 text-base rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-[var(--text-main)] placeholder:text-[var(--text-secondary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]/35"
            />
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <select
              value={categoryFilter}
              onChange={(e) => {
                setCategoryFilter(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by category"
              className="px-3.5 py-2.5 text-sm rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-[var(--text-main)]"
            >
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c === 'All' ? 'All Categories' : c}
                </option>
              ))}
            </select>
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as 'All' | StockStatus);
                setPage(1);
              }}
              aria-label="Filter by stock status"
              className="px-3.5 py-2.5 text-sm rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-[var(--text-main)]"
            >
              <option value="All">All Stock Status</option>
              <option value="Available">Available</option>
              <option value="Limited Stock">Limited Stock</option>
              <option value="Out of Stock">Out of Stock</option>
            </select>
            <select
              value={formFilter}
              onChange={(e) => {
                setFormFilter(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by dosage form"
              className="px-3.5 py-2.5 text-sm rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-[var(--text-main)]"
            >
              {dosageForms.map((f) => (
                <option key={f} value={f}>
                  {f === 'All' ? 'All Dosage Forms' : f}
                </option>
              ))}
            </select>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
              aria-label="Sort medicines"
              className="px-3.5 py-2.5 text-sm rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-[var(--text-main)]"
            >
              <option value="name_asc">Name: A to Z</option>
              <option value="name_desc">Name: Z to A</option>
              <option value="mrp_asc">MRP: Low to High</option>
              <option value="mrp_desc">MRP: High to Low</option>
            </select>
          </div>
        </div>

        {/* Empty State */}
        {paginated.length === 0 ? (
          <div className="mt-8 rounded-2xl bg-[var(--bg-canvas)] border border-[var(--border-hairline)] p-10 text-center">
            <AlertCircle className="w-9 h-9 text-[var(--text-secondary)] mx-auto opacity-60" />
            <h3 className="mt-3 font-display text-lg font-semibold text-[var(--text-main)]">
              No matching medicines found
            </h3>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">
              Try clearing your filters or searching another name.
            </p>
            <button
              type="button"
              onClick={() => {
                setRawSearch('');
                setSearch('');
                setCategoryFilter('All');
                setStatusFilter('All');
                setFormFilter('All');
                setPage(1);
              }}
              className="mt-4 px-5 py-2.5 text-sm font-semibold rounded-xl bg-[var(--color-primary)] text-white cursor-pointer"
            >
              Reset Filters
            </button>
          </div>
        ) : viewMode === 'table' ? (
          <div className="mt-6 overflow-x-auto rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-card)]">
            <table className="w-full text-left text-[15px]">
              <thead className="bg-[var(--bg-subtle)] text-sm font-semibold text-[var(--text-main)]">
                <tr>
                  <th className="px-5 py-3.5 whitespace-nowrap">Medicine Name</th>
                  <th className="px-5 py-3.5 whitespace-nowrap">Salt / Composition</th>
                  <th className="px-5 py-3.5 whitespace-nowrap">Pack</th>
                  <th className="px-5 py-3.5 whitespace-nowrap text-right">MRP</th>
                  <th className="px-5 py-3.5 whitespace-nowrap">Status</th>
                  <th className="px-5 py-3.5 whitespace-nowrap text-right">Inquiry</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)]">
                {paginated.map((med) => (
                  <tr
                    key={med.medicineId}
                    onClick={() => setSelected(med)}
                    className="hover:bg-[var(--bg-canvas)] cursor-pointer transition-colors"
                  >
                    <td className="px-5 py-4">
                      <div className="font-bold text-[var(--text-main)]">{med.medicineName}</div>
                      <div className="text-sm font-medium text-[var(--text-secondary)]">
                        {med.manufacturer || '—'}
                        {med.prescriptionRequired ? ' · Rx Required' : ''}
                      </div>
                    </td>
                    <td className="px-5 py-4 text-sm font-medium text-[var(--text-secondary)] max-w-[260px]">
                      {med.composition || med.genericName || '—'}
                    </td>
                    <td className="px-5 py-4 text-sm font-medium text-[var(--text-secondary)] whitespace-nowrap">
                      {med.packSize || med.stockUnit || '—'}
                    </td>
                    <td className="px-5 py-4 text-right font-mono-data font-semibold text-[var(--text-main)] whitespace-nowrap">
                      {med.mrp ? `₹${Number(med.mrp).toFixed(2)}` : '—'}
                    </td>
                    <td className={`px-5 py-4 text-sm font-semibold whitespace-nowrap ${statusColor(med.availabilityStatus)}`}>
                      {med.availabilityStatus}
                    </td>
                    <td className="px-5 py-4 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                      <a
                        href={`https://wa.me/${whatsappNum}?text=${encodeURIComponent(`Hello, please confirm stock for ${med.medicineName}.`)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] text-sm font-medium text-[var(--text-main)] hover:bg-[var(--bg-subtle)]"
                      >
                        <WhatsAppIcon className="w-4 h-4" />
                        Ask
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="mt-6 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {paginated.map((med) => (
              <div
                key={med.medicineId}
                onClick={() => setSelected(med)}
                className="rounded-2xl bg-[var(--bg-canvas)] border border-[var(--border-hairline)] p-5 hover:border-[var(--color-primary)]/60 transition-colors cursor-pointer flex flex-col justify-between gap-4"
              >
                <div>
                  <p className="text-sm font-medium text-[var(--text-secondary)]">
                    {med.category || 'General'} · {med.dosageForm || 'Product'}
                    {med.prescriptionRequired ? ' · Rx' : ''}
                  </p>
                  <h3 className="mt-1.5 font-display text-lg font-bold text-[var(--text-main)] leading-snug">
                    {med.medicineName}
                  </h3>
                  <p className="mt-1.5 text-sm font-medium text-[var(--text-secondary)] line-clamp-2">
                    {med.composition || med.genericName || '—'}
                  </p>
                </div>
                <div className="pt-3 border-t border-[var(--border-hairline)] flex items-center justify-between gap-3">
                  <div>
                    <p className={`text-sm font-bold ${statusColor(med.availabilityStatus)}`}>
                      {med.availabilityStatus}
                    </p>
                    <p className="text-sm font-medium text-[var(--text-secondary)]">{med.packSize || ''}</p>
                  </div>
                  <p className="font-mono-data text-lg font-bold text-[var(--text-main)]">
                    {med.mrp ? `₹${Number(med.mrp).toFixed(2)}` : '—'}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="mt-6 flex items-center justify-between text-sm text-[var(--text-secondary)]">
            <span className="font-mono-data">
              Page {currentPage} of {totalPages}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={currentPage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 px-4 py-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-main)] font-medium disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" /> Prev
              </button>
              <button
                type="button"
                disabled={currentPage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="inline-flex items-center gap-1 px-4 py-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-main)] font-medium disabled:opacity-40 cursor-pointer"
              >
                Next <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        <div className="mt-8 flex items-start gap-3 rounded-2xl bg-[var(--bg-subtle)] p-4 text-sm text-[var(--text-main)] leading-relaxed">
          <Info className="w-5 h-5 text-[var(--color-primary)] shrink-0 mt-0.5" />
          <p>{disclaimer}</p>
        </div>
      </div>

      {/* Medicine Details Modal */}
      {selected && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setSelected(null)}
        >
          <div
            className="w-full max-w-lg rounded-2xl bg-[var(--bg-card)] border border-[var(--border-hairline)] p-6 shadow-2xl max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-sm text-[var(--text-secondary)] font-mono-data">
                  {selected.medicineId} · {selected.category || 'General'}
                </p>
                <h3 className="mt-1 font-display text-2xl font-bold text-[var(--text-main)]">
                  {selected.medicineName}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="p-2 rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <dl className="mt-5 grid grid-cols-2 gap-4 text-base border-t border-[var(--border-hairline)] pt-4">
              <div>
                <dt className="text-sm font-semibold text-[var(--text-secondary)]">Availability</dt>
                <dd className={`font-bold mt-0.5 ${statusColor(selected.availabilityStatus)}`}>
                  {selected.availabilityStatus}
                </dd>
              </div>
              <div>
                <dt className="text-sm font-semibold text-[var(--text-secondary)]">Indicative MRP</dt>
                <dd className="font-mono-data font-bold mt-0.5 text-[var(--text-main)]">
                  {selected.mrp ? `₹${Number(selected.mrp).toFixed(2)}` : 'Confirm at counter'}
                </dd>
              </div>
              <div className="col-span-2">
                <dt className="text-sm font-semibold text-[var(--text-secondary)]">Composition / Salt</dt>
                <dd className="mt-0.5 font-medium text-[var(--text-main)]">{selected.composition || selected.genericName || '—'}</dd>
              </div>
              <div>
                <dt className="text-sm font-semibold text-[var(--text-secondary)]">Manufacturer</dt>
                <dd className="mt-0.5 font-medium text-[var(--text-main)]">{selected.manufacturer || '—'}</dd>
              </div>
              <div>
                <dt className="text-sm font-semibold text-[var(--text-secondary)]">Pack Size</dt>
                <dd className="mt-0.5 font-medium text-[var(--text-main)]">{selected.packSize || selected.stockUnit || '—'}</dd>
              </div>
              {stockMeta.showBatchPublicly && selected.batchNumber && (
                <div>
                  <dt className="text-sm font-semibold text-[var(--text-secondary)]">Batch No.</dt>
                  <dd className="mt-0.5 font-mono-data font-medium text-[var(--text-main)]">{selected.batchNumber}</dd>
                </div>
              )}
              {selected.expiryDate && (
                <div>
                  <dt className="text-sm font-semibold text-[var(--text-secondary)]">Expiry Date</dt>
                  <dd className="mt-0.5 font-mono-data font-medium text-[var(--text-main)]">{formatShortDate(selected.expiryDate)}</dd>
                </div>
              )}
            </dl>

            {selected.prescriptionRequired && (
              <p className="mt-4 text-sm text-amber-900 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/40 rounded-xl p-3.5 leading-relaxed">
                Supplied strictly in-person against a valid prescription from a registered doctor.
              </p>
            )}

            <div className="mt-6 flex flex-col sm:flex-row gap-3">
              <a
                href={`tel:${contact.phone.replace(/\s+/g, '')}`}
                className="flex-1 inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-[var(--color-primary)] text-white text-sm font-semibold hover:opacity-90"
              >
                <Phone className="w-4 h-4" />
                Call Store
              </a>
              <a
                href={`https://wa.me/${whatsappNum}?text=${encodeURIComponent(`Hello, please confirm current stock for ${selected.medicineName} (${selected.medicineId}).`)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-main)] text-sm font-semibold hover:bg-[var(--bg-subtle)]"
              >
                <WhatsAppIcon className="w-5 h-5" />
                WhatsApp Inquiry
              </a>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
