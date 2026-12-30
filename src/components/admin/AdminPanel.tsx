import React, { useCallback, useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import {
  LayoutDashboard,
  Store,
  FileCheck2,
  UserRoundCheck,
  Pill,
  Tags,
  Factory,
  ClipboardCheck,
  FileSpreadsheet,
  HeartPulse,
  Images,
  Layers,
  Menu,
  Navigation,
  QrCode,
  Palette,
  SearchCode,
  Phone,
  Clock,
  Activity,
  Smartphone,
  LogOut,
  ArrowLeft,
  ShieldAlert,
  X,
} from 'lucide-react';
import { googleSignIn, logout } from '../../firebase/config';
import { initializeStoreInFirestore, loadAdminStoreData } from '../../services/firestoreService';
import {
  ActivityLog,
  GoogleSheetsConfig,
  StockUpdateLog,
  StoreBundle,
  SyncConflict,
  SyncLog,
} from '../../types/pharmacy';
import { AdminOverview } from './AdminOverview';
import { AdminMedicines } from './AdminMedicines';
import { AdminGoogleSheets } from './AdminGoogleSheets';
import { AdminEntities } from './AdminEntities';
import { AdminSettings } from './AdminSettings';
import { QRStandeeStudio } from '../public/QRStandeeStudio';

interface AdminPanelProps {
  user: User | null;
  isAdminUser: boolean;
  authReady: boolean;
  hasGoogleToken: boolean;
  onTokenChange: (token: string | null) => void;
  publicBundle: StoreBundle;
  onPublicRefresh: () => Promise<void>;
  onBackToSite: () => void;
  onNotify: (type: 'success' | 'error' | 'warning' | 'info', text: string) => void;
}

const NAV_ITEMS = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'profile', label: 'Store Profile', icon: Store },
  { id: 'licences', label: 'Drug Licences', icon: FileCheck2 },
  { id: 'pharmacists', label: 'Pharmacists', icon: UserRoundCheck },
  { id: 'medicines', label: 'Medicines', icon: Pill },
  { id: 'categories', label: 'Categories', icon: Tags },
  { id: 'manufacturers', label: 'Manufacturers', icon: Factory },
  { id: 'stock', label: 'Stock Updates', icon: ClipboardCheck },
  { id: 'sheets', label: 'Google Sheets', icon: FileSpreadsheet },
  { id: 'services', label: 'Services', icon: HeartPulse },
  { id: 'gallery', label: 'Gallery', icon: Images },
  { id: 'sections', label: 'Website Sections', icon: Layers },
  { id: 'navigation', label: 'Navigation', icon: Navigation },
  { id: 'qr', label: 'QR Standee', icon: QrCode },
  { id: 'branding', label: 'Branding & Colors', icon: Palette },
  { id: 'seo', label: 'SEO Settings', icon: SearchCode },
  { id: 'contact', label: 'Contact', icon: Phone },
  { id: 'hours', label: 'Opening Hours', icon: Clock },
  { id: 'pwa', label: 'PWA Settings', icon: Smartphone },
  { id: 'logs', label: 'Activity Logs', icon: Activity },
];

export const AdminPanel: React.FC<AdminPanelProps> = ({
  user,
  isAdminUser,
  authReady,
  hasGoogleToken,
  onTokenChange,
  publicBundle,
  onPublicRefresh,
  onBackToSite,
  onNotify,
}) => {
  const [activeTab, setActiveTab] = useState('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [loggingIn, setLoggingIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [initBusy, setInitBusy] = useState(false);

  const [bundle, setBundle] = useState<StoreBundle>(publicBundle);
  const [hasLiveDb, setHasLiveDb] = useState(false);
  const [sheetsConfig, setSheetsConfig] = useState<GoogleSheetsConfig | null>(null);
  const [activities, setActivities] = useState<ActivityLog[]>([]);
  const [stockUpdates, setStockUpdates] = useState<StockUpdateLog[]>([]);
  const [syncLogs, setSyncLogs] = useState<SyncLog[]>([]);
  const [syncConflicts, setSyncConflicts] = useState<SyncConflict[]>([]);

  const loadData = useCallback(async () => {
    if (!isAdminUser) return;
    setLoading(true);
    try {
      const res = await loadAdminStoreData();
      setBundle(res.bundle);
      setHasLiveDb(res.hasLiveDb);
      setSheetsConfig(res.googleSheetsConfig);
      setActivities(res.activities);
      setStockUpdates(res.stockUpdates);
      setSyncLogs(res.syncLogs);
      setSyncConflicts(res.syncConflicts);
      await onPublicRefresh();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to load admin records.');
    } finally {
      setLoading(false);
    }
  }, [isAdminUser, onNotify, onPublicRefresh]);

  useEffect(() => {
    if (authReady && isAdminUser) {
      loadData();
    }
  }, [authReady, isAdminUser, loadData]);

  const handleSignIn = async () => {
    setLoggingIn(true);
    setAuthError(null);
    try {
      const res = await googleSignIn();
      onTokenChange(res.accessToken);
      if (!res.isAdminUser) {
        setAuthError(`Signed in as ${res.user.email}. This account is not authorized to access the admin panel.`);
      }
    } catch {
      setAuthError('Sign-in was cancelled or blocked. Please allow pop-ups and try again.');
    } finally {
      setLoggingIn(false);
    }
  };

  const handleInitDb = async () => {
    setInitBusy(true);
    try {
      await initializeStoreInFirestore(publicBundle);
      await loadData();
      onNotify('success', 'Pharmacy database initialized in Firestore.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Initialization failed.');
    } finally {
      setInitBusy(false);
    }
  };

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--bg-canvas)] text-[var(--text-secondary)] text-sm">
        Checking admin authorization…
      </div>
    );
  }

  if (!user || !isAdminUser) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-[var(--bg-canvas)]">
        <div className="w-full max-w-md rounded-3xl bg-[var(--bg-card)] border border-[var(--border-hairline)] p-8 shadow-card-soft text-center space-y-5">
          <div className="w-14 h-14 rounded-2xl bg-[var(--bg-subtle)] text-[var(--color-primary)] flex items-center justify-center mx-auto">
            {user && !isAdminUser ? <ShieldAlert className="w-7 h-7 text-red-600" /> : <Store className="w-7 h-7" />}
          </div>
          <div>
            <h1 className="font-display text-2xl font-bold text-[var(--text-main)]">
              {user && !isAdminUser ? 'Unauthorized Account' : 'Pharmacy Admin Panel'}
            </h1>
            <p className="mt-2 text-sm text-[var(--text-secondary)] leading-relaxed">
              Sign in with the authorized store administrator Google account to manage store details, licences, medicines, branding, and Google Sheets sync.
            </p>
          </div>
          {authError && (
            <p className="text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 rounded-lg p-3">
              {authError}
            </p>
          )}
          <div className="space-y-3 pt-2">
            {/* Official-style Sign in with Google button */}
            <button
              type="button"
              disabled={loggingIn}
              onClick={handleSignIn}
              className="w-full inline-flex items-center justify-center gap-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-5 py-3 text-sm font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer disabled:opacity-50 shadow-xs"
            >
              <svg viewBox="0 0 48 48" className="w-5 h-5 shrink-0" aria-hidden="true">
                <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
                <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
                <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
                <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
              </svg>
              <span>{loggingIn ? 'Signing in…' : 'Sign in with Google'}</span>
            </button>
            {user && !isAdminUser && (
              <button
                type="button"
                onClick={() => logout()}
                className="text-xs font-medium text-[var(--text-secondary)] hover:underline cursor-pointer"
              >
                Sign out of {user.email}
              </button>
            )}
            <button
              type="button"
              onClick={onBackToSite}
              className="w-full inline-flex items-center justify-center gap-1.5 py-2 text-xs font-medium text-[var(--color-primary)] hover:underline cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Public Digital V-Card
            </button>
          </div>
        </div>
      </div>
    );
  }

  const currentNav = NAV_ITEMS.find((n) => n.id === activeTab) || NAV_ITEMS[0];

  return (
    <div className="min-h-screen flex bg-[var(--bg-canvas)] text-[var(--text-main)]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex flex-col w-64 shrink-0 border-r border-[var(--border-hairline)] bg-[var(--bg-card)] h-screen sticky top-0">
        <div className="h-16 px-5 flex items-center justify-between border-b border-[var(--border-hairline)]">
          <span className="font-display font-bold text-sm truncate">{bundle.website.storeName}</span>
        </div>
        <nav className="flex-1 overflow-y-auto p-3 space-y-0.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-[var(--bg-subtle)] text-[var(--color-primary)] font-semibold'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]/50 hover:text-[var(--text-main)]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>
        <div className="p-3 border-t border-[var(--border-hairline)] space-y-1.5">
          <button
            type="button"
            onClick={onBackToSite}
            className="w-full flex items-center gap-2 px-3 py-2 text-xs font-medium rounded-lg text-[var(--text-main)] hover:bg-[var(--bg-subtle)] cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            View Public Card
          </button>
          <button
            type="button"
            onClick={async () => {
              await logout();
              onTokenChange(null);
            }}
            className="w-full flex items-center gap-2 px-3 py-2 text-xs font-medium rounded-lg text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-64 bg-[var(--bg-card)] border-r border-[var(--border-hairline)] h-full flex flex-col">
            <div className="h-16 px-4 flex items-center justify-between border-b border-[var(--border-hairline)]">
              <span className="font-display font-bold text-sm truncate">Admin Menu</span>
              <button type="button" onClick={() => setMobileMenuOpen(false)} className="p-1.5 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto p-3 space-y-0.5">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-xs font-medium cursor-pointer ${
                      activeTab === item.id ? 'bg-[var(--bg-subtle)] text-[var(--color-primary)] font-semibold' : 'text-[var(--text-secondary)]'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    {item.label}
                  </button>
                );
              })}
            </nav>
          </div>
          <div className="flex-1 bg-slate-950/50" onClick={() => setMobileMenuOpen(false)} />
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 bg-[var(--bg-card)] border-b border-[var(--border-hairline)] px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-lg hover:bg-[var(--bg-subtle)] cursor-pointer"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <p className="text-[11px] text-[var(--text-secondary)]">Admin / {currentNav.label}</p>
              <h1 className="font-display text-base sm:text-lg font-bold truncate">{currentNav.label}</h1>
            </div>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <span className="hidden sm:inline text-xs text-[var(--text-secondary)] truncate max-w-[200px]">
              {user.email}
            </span>
            <button
              type="button"
              onClick={onBackToSite}
              className="lg:hidden px-3 py-1.5 text-xs font-medium rounded-lg border border-[var(--border-hairline)] cursor-pointer"
            >
              Public View
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-6xl w-full mx-auto">
          {loading ? (
            <div className="py-12 text-center text-sm text-[var(--text-secondary)]">
              Loading live Firestore data…
            </div>
          ) : activeTab === 'dashboard' ? (
            <AdminOverview
              bundle={bundle}
              hasLiveDb={hasLiveDb}
              googleSheetsConfig={sheetsConfig}
              activities={activities}
              syncConflicts={syncConflicts}
              onInitDb={handleInitDb}
              initBusy={initBusy}
              onNavigate={setActiveTab}
            />
          ) : activeTab === 'medicines' || activeTab === 'categories' || activeTab === 'manufacturers' || activeTab === 'stock' ? (
            <AdminMedicines
              mode={activeTab}
              medicines={bundle.medicines}
              categories={bundle.categories}
              manufacturers={bundle.manufacturers}
              stockMeta={bundle.stockMeta}
              stockUpdates={stockUpdates}
              onRefresh={loadData}
              onNotify={onNotify}
            />
          ) : activeTab === 'sheets' ? (
            <AdminGoogleSheets
              storeName={bundle.website.storeName}
              medicines={bundle.medicines}
              lowStockThreshold={bundle.stockMeta.lowStockThreshold}
              config={sheetsConfig}
              syncLogs={syncLogs}
              syncConflicts={syncConflicts}
              hasGoogleToken={hasGoogleToken}
              onTokenChange={onTokenChange}
              onRefresh={loadData}
              onNotify={onNotify}
            />
          ) : activeTab === 'qr' ? (
            <QRStandeeStudio website={bundle.website} contact={bundle.contact} />
          ) : activeTab === 'licences' || activeTab === 'pharmacists' || activeTab === 'services' || activeTab === 'gallery' || activeTab === 'sections' || activeTab === 'navigation' ? (
            <AdminEntities
              mode={activeTab}
              licences={bundle.licences}
              pharmacists={bundle.pharmacists}
              services={bundle.services}
              gallery={bundle.gallery}
              sections={bundle.sections}
              navigation={bundle.navigation}
              onRefresh={loadData}
              onNotify={onNotify}
            />
          ) : (
            <AdminSettings
              mode={activeTab as 'profile' | 'contact' | 'hours' | 'branding' | 'seo' | 'pwa' | 'logs'}
              bundle={bundle}
              activities={activities}
              onRefresh={loadData}
              onNotify={onNotify}
            />
          )}
        </main>
      </div>
    </div>
  );
};
