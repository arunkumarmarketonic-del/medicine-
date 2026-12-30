import { initAuth, testConnection } from './firebase.js';
import { loadPublicStoreData } from './firestoreService.js';
import { DEFAULT_STORE_BUNDLE } from './defaults.js';
import { renderPublicSite } from './publicSite.js';
import { createAdminController } from './adminPanel.js';

const root = document.getElementById('app');

let bundle = DEFAULT_STORE_BUNDLE;
let isOffline = !navigator.onLine;
let authReady = false;
let user = null;
let isAdminUser = false;
let googleToken = null;
let deferredInstallPrompt = null;
let route = window.location.pathname.startsWith('/admin') ? 'admin' : 'public';

function applyBrandingAndSeo() {
  const docRoot = document.documentElement;
  const b = bundle.branding || {};
  docRoot.style.setProperty('--color-primary', b.primaryColor || '#1565C0');
  docRoot.style.setProperty('--color-secondary', b.secondaryColor || '#1976D2');
  docRoot.style.setProperty('--radius-card', `${b.cardRadius ?? 20}px`);
  docRoot.style.setProperty('--radius-btn', `${b.buttonRadius ?? 12}px`);
  if (b.fontFamily) {
    docRoot.style.setProperty('--font-display', `"${b.fontFamily}", "Inter", system-ui, sans-serif`);
  }

  const s = bundle.seo || {};
  if (s.title) document.title = s.title;
  const setMeta = (sel, val) => {
    const el = document.querySelector(sel);
    if (el && val) el.setAttribute('content', val);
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
}

async function refreshPublicData() {
  const res = await loadPublicStoreData();
  bundle = res.bundle;
  applyBrandingAndSeo();
  if (route === 'public') renderApp();
}

const adminController = createAdminController(root, {
  get bundle() { return bundle; },
  get authReady() { return authReady; },
  get user() { return user; },
  get isAdminUser() { return isAdminUser; },
  get hasGoogleToken() { return Boolean(googleToken); },
  googleToken: () => googleToken,
  setGoogleToken: (t) => { googleToken = t; },
  onRefreshPublic: refreshPublicData,
  navigate: (path) => {
    if (window.location.pathname !== path) {
      window.history.pushState({}, '', path);
    }
    route = path.startsWith('/admin') ? 'admin' : 'public';
    renderApp();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  },
});

function renderApp() {
  applyBrandingAndSeo();
  if (route === 'admin') {
    adminController.render();
  } else {
    renderPublicSite(root, {
      bundle,
      isOffline,
      deferredInstallPrompt,
      onClearInstallPrompt: () => {
        deferredInstallPrompt = null;
        renderApp();
      },
    });
  }
}

// Network & PWA listeners
window.addEventListener('online', () => { isOffline = false; if (route === 'public') renderApp(); });
window.addEventListener('offline', () => { isOffline = true; if (route === 'public') renderApp(); });
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredInstallPrompt = e;
  if (route === 'public') renderApp();
});
window.addEventListener('popstate', () => {
  route = window.location.pathname.startsWith('/admin') ? 'admin' : 'public';
  renderApp();
});

// Boot
renderApp();
testConnection();
refreshPublicData();
initAuth((signedInUser, accessToken, adminFlag) => {
  user = signedInUser;
  if (accessToken) googleToken = accessToken;
  isAdminUser = adminFlag;
  authReady = true;
  if (route === 'admin') {
    if (isAdminUser) adminController.refreshAdmin();
    else adminController.render();
  }
});
