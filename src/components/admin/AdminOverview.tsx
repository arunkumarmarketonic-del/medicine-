import React, { useMemo } from 'react';
import {
  Chart as ChartJS,
  ArcElement,
  BarElement,
  CategoryScale,
  LinearScale,
  Tooltip,
  Legend,
} from 'chart.js';
import { Bar, Doughnut } from 'react-chartjs-2';
import { AlertTriangle, Database, CheckCircle2, ArrowRight } from 'lucide-react';
import {
  ActivityLog,
  GoogleSheetsConfig,
  StoreBundle,
  SyncConflict,
} from '../../types/pharmacy';
import { formatDateTime, formatShortDate, isExpiredDate } from '../../utils/helpers';

ChartJS.register(ArcElement, BarElement, CategoryScale, LinearScale, Tooltip, Legend);

interface AdminOverviewProps {
  bundle: StoreBundle;
  hasLiveDb: boolean;
  googleSheetsConfig: GoogleSheetsConfig | null;
  activities: ActivityLog[];
  syncConflicts: SyncConflict[];
  onInitDb: () => void;
  initBusy: boolean;
  onNavigate: (tab: string) => void;
}

export const AdminOverview: React.FC<AdminOverviewProps> = ({
  bundle,
  hasLiveDb,
  googleSheetsConfig,
  activities,
  syncConflicts,
  onInitDb,
  initBusy,
  onNavigate,
}) => {
  const stats = useMemo(() => {
    const meds = bundle.medicines;
    const threshold = bundle.stockMeta.lowStockThreshold ?? 10;
    let available = 0;
    let limited = 0;
    let outOfStock = 0;
    let expired = 0;
    const catCounts: Record<string, number> = {};

    meds.forEach((m) => {
      if (isExpiredDate(m.expiryDate)) expired += 1;
      else if (m.availableQuantity <= 0) outOfStock += 1;
      else if (m.availableQuantity <= threshold) limited += 1;
      else available += 1;
      const cat = m.category || 'Uncategorized';
      catCounts[cat] = (catCounts[cat] || 0) + 1;
    });

    const overdue =
      bundle.stockMeta.nextReviewDate &&
      new Date(bundle.stockMeta.nextReviewDate) < new Date();

    return {
      totalMedicines: meds.length,
      available,
      limited,
      outOfStock,
      expired,
      catCounts,
      overdue,
      pendingConflicts: syncConflicts.filter((c) => c.status === 'pending').length,
    };
  }, [bundle, syncConflicts]);

  const categoryData = {
    labels: Object.keys(stats.catCounts).length > 0 ? Object.keys(stats.catCounts) : ['No Data'],
    datasets: [
      {
        label: 'Medicines',
        data: Object.keys(stats.catCounts).length > 0 ? Object.values(stats.catCounts) : [0],
        backgroundColor: '#1565C0',
        borderRadius: 6,
      },
    ],
  };

  const stockData = {
    labels: ['Available', 'Limited Stock', 'Out of Stock', 'Expired'],
    datasets: [
      {
        data: [stats.available, stats.limited, stats.outOfStock, stats.expired],
        backgroundColor: ['#16A34A', '#F59E0B', '#DC2626', '#64748B'],
        borderWidth: 0,
      },
    ],
  };

  return (
    <div className="space-y-6">
      {/* First-run Firestore bootstrap banner */}
      {!hasLiveDb && (
        <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--color-primary)]/40 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <Database className="w-5 h-5 text-[var(--color-primary)] shrink-0 mt-0.5" />
            <div>
              <h3 className="font-display text-sm font-semibold text-[var(--text-main)]">
                Initialize Your Pharmacy Database in Firestore
              </h3>
              <p className="text-xs text-[var(--text-secondary)] mt-1">
                Your Firestore database is ready. Click once to save the starter store profile, licences, services, and sample medicines so you can edit and publish live changes.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={initBusy}
            onClick={onInitDb}
            className="px-4 py-2.5 text-xs font-semibold rounded-[var(--radius-btn)] bg-[var(--color-primary)] text-white hover:opacity-90 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            {initBusy ? 'Initializing…' : 'Initialize Database'}
          </button>
        </div>
      )}

      {/* Overdue Stock Review Warning */}
      {stats.overdue && (
        <div className="rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm">
          <div className="flex items-center gap-2.5 text-amber-900 dark:text-amber-200">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>
              Scheduled stock review was due on <strong className="font-mono-data">{bundle.stockMeta.nextReviewDate}</strong>.
            </span>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('stock')}
            className="text-xs font-semibold text-amber-900 dark:text-amber-200 inline-flex items-center gap-1 hover:underline cursor-pointer shrink-0"
          >
            Review Stock <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {[
          { label: 'Total Medicines', value: stats.totalMedicines, sub: `${bundle.categories.length} categories` },
          { label: 'Available', value: stats.available, sub: 'In stock & valid', tone: 'text-emerald-700 dark:text-emerald-400' },
          { label: 'Limited Stock', value: stats.limited, sub: `Threshold ≤ ${bundle.stockMeta.lowStockThreshold}`, tone: 'text-amber-700 dark:text-amber-400' },
          { label: 'Out of Stock', value: stats.outOfStock + stats.expired, sub: `${stats.expired} expired`, tone: 'text-red-700 dark:text-red-400' },
        ].map((kpi) => (
          <div key={kpi.label} className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-hairline)] p-5">
            <p className="text-xs text-[var(--text-secondary)]">{kpi.label}</p>
            <p className={`mt-2 font-mono-data text-2xl font-bold ${kpi.tone || 'text-[var(--text-main)]'}`}>
              {kpi.value}
            </p>
            <p className="mt-1 text-[11px] text-[var(--text-secondary)]">{kpi.sub}</p>
          </div>
        ))}
      </div>

      {/* Secondary Snapshot Row */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="rounded-xl bg-[var(--bg-card)] border border-[var(--border-hairline)] p-4">
          <p className="text-xs text-[var(--text-secondary)]">Licences</p>
          <p className="mt-1 font-mono-data text-lg font-semibold text-[var(--text-main)]">{bundle.licences.length}</p>
        </div>
        <div className="rounded-xl bg-[var(--bg-card)] border border-[var(--border-hairline)] p-4">
          <p className="text-xs text-[var(--text-secondary)]">Pharmacists</p>
          <p className="mt-1 font-mono-data text-lg font-semibold text-[var(--text-main)]">{bundle.pharmacists.length}</p>
        </div>
        <div className="rounded-xl bg-[var(--bg-card)] border border-[var(--border-hairline)] p-4">
          <p className="text-xs text-[var(--text-secondary)]">Active Sections</p>
          <p className="mt-1 font-mono-data text-lg font-semibold text-[var(--text-main)]">
            {bundle.sections.filter((s) => s.publicVisibility && !s.isDraft).length}
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('sheets')}
          className="text-left rounded-xl bg-[var(--bg-card)] border border-[var(--border-hairline)] p-4 hover:border-[var(--color-primary)]/50 cursor-pointer"
        >
          <p className="text-xs text-[var(--text-secondary)]">Google Sheets</p>
          <p className="mt-1 text-sm font-semibold text-[var(--text-main)]">
            {googleSheetsConfig?.syncStatus === 'connected' ? 'Connected' : 'Disconnected'}
          </p>
          {stats.pendingConflicts > 0 && (
            <p className="text-[11px] text-amber-600 mt-0.5">{stats.pendingConflicts} conflict(s)</p>
          )}
        </button>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-hairline)] p-5">
          <h3 className="font-display text-sm font-semibold text-[var(--text-main)] mb-4">
            Medicine Category Distribution
          </h3>
          <div className="h-64">
            <Bar
              data={categoryData}
              options={{
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { display: false } },
                scales: {
                  y: { beginAtZero: true, ticks: { precision: 0 } },
                },
              }}
            />
          </div>
        </div>
        <div className="lg:col-span-5 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-hairline)] p-5">
          <h3 className="font-display text-sm font-semibold text-[var(--text-main)] mb-4">
            Medicine Stock Overview
          </h3>
          <div className="h-64 flex items-center justify-center">
            <Doughnut
              data={stockData}
              options={{
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { position: 'bottom' } },
              }}
            />
          </div>
        </div>
      </div>

      {/* Recent Activity + Last Stock Review */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-hairline)] p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-display text-sm font-semibold text-[var(--text-main)]">Recent Activities</h3>
            <button
              type="button"
              onClick={() => onNavigate('logs')}
              className="text-xs font-medium text-[var(--color-primary)] hover:underline cursor-pointer"
            >
              View All
            </button>
          </div>
          {activities.length === 0 ? (
            <p className="text-xs text-[var(--text-secondary)] py-4">
              No logged activities yet. Changes you save in the Admin Panel appear here automatically.
            </p>
          ) : (
            <ul className="divide-y divide-[var(--border-hairline)] text-sm">
              {activities.slice(0, 6).map((act) => (
                <li key={act.activityId} className="py-2.5 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-[var(--text-main)] font-medium truncate">{act.action}</p>
                    <p className="text-xs text-[var(--text-secondary)]">{act.module}</p>
                  </div>
                  <span className="font-mono-data text-[11px] text-[var(--text-secondary)] whitespace-nowrap">
                    {formatDateTime(act.timestamp)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="lg:col-span-4 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-hairline)] p-5 space-y-4">
          <h3 className="font-display text-sm font-semibold text-[var(--text-main)]">Stock Review Status</h3>
          <div className="space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-[var(--text-secondary)]">Last Updated</span>
              <span className="font-mono-data text-[var(--text-main)]">{formatShortDate(bundle.stockMeta.lastStockUpdatedAt)}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[var(--text-secondary)]">Next Review</span>
              <span className="font-mono-data text-[var(--text-main)]">{bundle.stockMeta.nextReviewDate || 'Not set'}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[var(--text-secondary)]">Frequency</span>
              <span className="text-[var(--text-main)]">Every {bundle.stockMeta.reviewFrequencyDays} days</span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('stock')}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-[var(--radius-btn)] bg-[var(--color-primary)] text-white hover:opacity-90 cursor-pointer"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            Manage Stock Updates
          </button>
        </div>
      </div>
    </div>
  );
};
