import { useCallback, useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import { initAuth, testConnection } from './firebase/config';
import { loadPublicStoreData } from './services/firestoreService';
import { DEFAULT_STORE_BUNDLE } from './data/defaults';
import { StoreBundle } from './types/pharmacy';
import { useOnlineStatus } from './hooks/usePWA';
import { AppErrorBoundary, ToastContainer, ToastMessage } from './components/CommonUI';
import { PublicWebsite } from './components/public/PublicWebsite';
import { AdminPanel } from './components/admin/AdminPanel';

export default function App() {
  const isOnline = useOnlineStatus();
  const [route, setRoute] = useState<'public' | 'admin'>(() =>
    typeof window !== 'undefined' && window.location.pathname.startsWith('/admin') ? 'admin' : 'public'
  );
  const [bundle, setBundle] = useState<StoreBundle>(DEFAULT_STORE_BUNDLE);
  const [hasLiveDb, setHasLiveDb] = useState(false);
  const [darkMode, setDarkMode] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [isAdminUser, setIsAdminUser] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [googleToken, setGoogleToken] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const notify = useCallback((type: ToastMessage['type'], text: string) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev, { id, type, text }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const refreshPublicData = useCallback(async () => {
    const res = await loadPublicStoreData();
    setBundle(res.bundle);
    setHasLiveDb(res.hasLiveDb);
  }, []);

  useEffect(() => {
    testConnection();
    refreshPublicData();
    const unsub = initAuth((signedInUser, accessToken, adminFlag) => {
      setUser(signedInUser);
      setGoogleToken(accessToken);
      setIsAdminUser(adminFlag);
      setAuthReady(true);
    });
    const onPop = () => {
      setRoute(window.location.pathname.startsWith('/admin') ? 'admin' : 'public');
    };
    window.addEventListener('popstate', onPop);
    return () => {
      unsub();
      window.removeEventListener('popstate', onPop);
    };
  }, [refreshPublicData]);

  // Apply dynamic theme colors, fonts, radii, and dark mode
  useEffect(() => {
    const root = document.documentElement;
    const b = bundle.branding;
    root.style.setProperty('--color-primary', b.primaryColor || '#1565C0');
    root.style.setProperty('--color-secondary', b.secondaryColor || '#1976D2');
    root.style.setProperty('--color-accent', b.accentColor || '#00C8FF');
    root.style.setProperty('--radius-card', `${b.cardRadius ?? 16}px`);
    root.style.setProperty('--radius-btn', `${b.buttonRadius ?? 10}px`);
    if (b.fontFamily) {
      root.style.setProperty('--font-display', `"${b.fontFamily}", system-ui, sans-serif`);
    }
    if (darkMode) root.classList.add('dark');
    else root.classList.remove('dark');
  }, [bundle.branding, darkMode]);

  // Sync dynamic SEO metadata & Pharmacy JSON-LD
  useEffect(() => {
    const s = bundle.seo;
    if (s.title) document.title = s.title;
    const setMeta = (selector: string, content: string) => {
      const el = document.querySelector(selector);
      if (el && content) el.setAttribute('content', content);
    };
    setMeta('meta[name="description"]', s.metaDescription);
    setMeta('meta[property="og:title"]', s.ogTitle || s.title);
    setMeta('meta[property="og:description"]', s.ogDescription || s.metaDescription);
    const jsonLd = document.getElementById('pharmacy-jsonld');
    if (jsonLd) {
      jsonLd.textContent = JSON.stringify({
        '@context': 'https://schema.org',
        '@type': 'Pharmacy',
        name: bundle.website.storeName,
        description: s.metaDescription || bundle.website.description,
        telephone: bundle.contact.phone,
        email: bundle.contact.email,
        url: bundle.contact.websiteUrl || window.location.origin,
        address: {
          '@type': 'PostalAddress',
          streetAddress: bundle.website.address,
          addressLocality: bundle.website.city,
          addressRegion: bundle.website.state,
          postalCode: bundle.website.pinCode,
          addressCountry: 'IN',
        },
      });
    }
  }, [bundle.seo, bundle.website, bundle.contact]);

  const navigateTo = (target: 'public' | 'admin') => {
    const nextPath = target === 'admin' ? '/admin' : '/';
    if (window.location.pathname !== nextPath) {
      window.history.pushState({}, '', nextPath);
    }
    setRoute(target);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <AppErrorBoundary>
      {route === 'admin' ? (
        <AdminPanel
          user={user}
          isAdminUser={isAdminUser}
          authReady={authReady}
          hasGoogleToken={Boolean(googleToken)}
          onTokenChange={setGoogleToken}
          publicBundle={bundle}
          onPublicRefresh={refreshPublicData}
          onBackToSite={() => navigateTo('public')}
          onNotify={notify}
        />
      ) : (
        <PublicWebsite
          bundle={bundle}
          hasLiveDb={hasLiveDb}
          isOffline={!isOnline}
          darkMode={darkMode}
          onToggleDark={() => setDarkMode((d) => !d)}
          onNotify={notify}
        />
      )}
      <ToastContainer
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
      />
    </AppErrorBoundary>
  );
}
