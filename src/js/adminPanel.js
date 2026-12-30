import Chart from 'chart.js/auto';
import { googleSignIn, logout } from './firebase.js';
import {
  batchSaveMedicines,
  confirmStockReview,
  deleteEntityDoc,
  deleteSyncConflict,
  initializeStoreInFirestore,
  loadAdminStoreData,
  recordSyncLog,
  saveEntityDoc,
  saveMedicine,
  saveSettingDoc,
  saveSyncConflict,
  uploadFileToStorage,
} from './firestoreService.js';
import {
  createMedicineSpreadsheet,
  exportMedicinesToSheet,
  listDriveSpreadsheets,
  parseAndCompareSheetRows,
  readSheetRows,
} from './googleSheets.js';
import { downloadMedicineTemplate, exportMedicinesFile, parseMedicineUploadFile } from './bulkExcel.js';
import { mountQrStandee } from './qrStandee.js';
import {
  computeStockStatus,
  escapeHtml,
  formatDateTime,
  formatShortDate,
  generateId,
  sanitizeUrl,
  showToast,
} from './helpers.js';
import { OFFICIAL_ICONS, UI_ICONS } from './icons.js';

const NAV_ITEMS = [
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'profile', label: 'Store Profile' },
  { id: 'contact', label: 'Contact & Social' },
  { id: 'hours', label: 'Opening Hours' },
  { id: 'licences', label: 'Drug Licences' },
  { id: 'pharmacists', label: 'Pharmacists' },
  { id: 'medicines', label: 'Medicines' },
  { id: 'categories', label: 'Categories' },
  { id: 'manufacturers', label: 'Manufacturers' },
  { id: 'stock', label: 'Stock Updates' },
  { id: 'sheets', label: 'Google Sheets' },
  { id: 'services', label: 'Services' },
  { id: 'gallery', label: 'Gallery' },
  { id: 'qr', label: 'QR Standee' },
  { id: 'branding', label: 'Branding & Colors' },
  { id: 'seo', label: 'SEO Settings' },
  { id: 'pwa', label: 'PWA Settings' },
  { id: 'logs', label: 'Activity Logs' },
];

const WEEKDAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];

export function createAdminController(root, appState) {
  let activeTab = 'dashboard';
  let mobileMenuOpen = false;
  let adminData = {
    bundle: appState.bundle,
    hasLiveDb: false,
    googleSheetsConfig: null,
    activities: [],
    stockUpdates: [],
    syncLogs: [],
    syncConflicts: [],
  };
  let loading = false;
  let authError = '';
  let chartInstances = [];
  let driveFiles = [];
  let sheetPreview = null;

  function destroyCharts() {
    chartInstances.forEach((c) => c.destroy());
    chartInstances = [];
  }

  async function refreshAdmin() {
    if (!appState.isAdminUser) return;
    loading = true;
    render();
    try {
      adminData = await loadAdminStoreData();
      await appState.onRefreshPublic();
    } catch (err) {
      showToast('error', err.message || 'Failed to load admin records.');
    } finally {
      loading = false;
      render();
    }
  }

  function render() {
    destroyCharts();

    if (!appState.authReady) {
      root.innerHTML = `<div class="admin-auth-screen"><p class="text-secondary">Checking admin authorization…</p></div>`;
      return;
    }

    if (!appState.user || !appState.isAdminUser) {
      root.innerHTML = `
        <div class="admin-auth-screen">
          <div class="admin-auth-card">
            <div class="admin-auth-icon">${UI_ICONS.store}</div>
            <h1 style="font-size:1.55rem;font-weight:800;">
              ${appState.user && !appState.isAdminUser ? 'Unauthorized Account' : 'Pharmacy Admin Panel'}
            </h1>
            <p class="section-desc" style="font-size:0.94rem;margin-top:0.5rem;">
              Sign in with the authorized store administrator Google account to manage store details, licences, medicines, branding, and Google Sheets sync.
            </p>
            ${authError ? `<div class="alert alert-danger mt-4">${escapeHtml(authError)}</div>` : ''}
            <div style="margin-top:1.5rem;display:flex;flex-direction:column;gap:0.75rem;">
              <button type="button" class="google-btn" id="admin-google-btn">
                ${OFFICIAL_ICONS.google} Sign in with Google
              </button>
              ${appState.user && !appState.isAdminUser ? `<button type="button" class="link-btn" id="admin-signout-unauth">Sign out of ${escapeHtml(appState.user.email)}</button>` : ''}
              <a href="/" class="link-btn" data-nav-public>← Back to Public Digital V-Card</a>
            </div>
          </div>
        </div>
      `;

      root.querySelector('#admin-google-btn')?.addEventListener('click', async () => {
        authError = '';
        try {
          const res = await googleSignIn();
          appState.setGoogleToken(res.accessToken);
          if (!res.isAdminUser) {
            authError = `Signed in as ${res.user.email}. This account is not authorized to access the admin panel.`;
            render();
          }
        } catch {
          authError = 'Sign-in was cancelled or blocked. Please allow pop-ups and try again.';
          render();
        }
      });
      root.querySelector('#admin-signout-unauth')?.addEventListener('click', async () => {
        await logout();
        appState.setGoogleToken(null);
      });
      root.querySelector('[data-nav-public]')?.addEventListener('click', (e) => {
        e.preventDefault();
        appState.navigate('/');
      });
      return;
    }

    const currentLabel = NAV_ITEMS.find((n) => n.id === activeTab)?.label || 'Dashboard';

    root.innerHTML = `
      <div class="admin-shell">
        <aside class="admin-sidebar">
          <div class="admin-sidebar-head">${escapeHtml(adminData.bundle.website.storeName)}</div>
          <nav class="admin-nav">
            ${NAV_ITEMS.map((item) => `<button type="button" data-tab="${item.id}" class="${activeTab === item.id ? 'active' : ''}">${escapeHtml(item.label)}</button>`).join('')}
          </nav>
          <div class="admin-sidebar-foot">
            <a href="/" class="btn btn-outline btn-sm" data-nav-public>← View Public Card</a>
            <button type="button" class="btn btn-danger-outline btn-sm" id="admin-logout">Sign Out</button>
          </div>
        </aside>

        ${mobileMenuOpen ? `
          <div class="mobile-drawer-backdrop" id="drawer-close">
            <div class="mobile-drawer" data-stop-prop>
              <div class="admin-sidebar-head row-between">
                <span>Admin Menu</span>
                <button type="button" class="icon-close" id="drawer-x">${UI_ICONS.close}</button>
              </div>
              <nav class="admin-nav">
                ${NAV_ITEMS.map((item) => `<button type="button" data-tab="${item.id}" class="${activeTab === item.id ? 'active' : ''}">${escapeHtml(item.label)}</button>`).join('')}
              </nav>
              <div class="admin-sidebar-foot">
                <a href="/" class="btn btn-outline btn-sm" data-nav-public>← View Public Card</a>
                <button type="button" class="btn btn-danger-outline btn-sm" id="admin-logout-m">Sign Out</button>
              </div>
            </div>
          </div>` : ''}

        <div class="admin-main">
          <header class="admin-topbar">
            <div class="gap-2">
              <button type="button" class="icon-close lg-hide" id="drawer-open" aria-label="Open menu">${UI_ICONS.menu}</button>
              <div>
                <p style="font-size:0.75rem;color:var(--text-secondary);">Admin / ${escapeHtml(currentLabel)}</p>
                <h1 style="font-size:1.15rem;font-weight:800;">${escapeHtml(currentLabel)}</h1>
              </div>
            </div>
            <div class="gap-2">
              <span class="lg-only" style="font-size:0.82rem;color:var(--text-secondary);">${escapeHtml(appState.user.email)}</span>
              <a href="/" class="btn btn-outline btn-sm lg-hide" data-nav-public>Public</a>
            </div>
          </header>
          <main class="admin-content" id="admin-view">
            ${loading ? `<div class="card" style="text-align:center;padding:3rem;">Loading live Firestore data…</div>` : ''}
          </main>
        </div>
      </div>
      <div id="admin-modal-host"></div>
    `;

    root.querySelector('#drawer-open')?.addEventListener('click', () => { mobileMenuOpen = true; render(); });
    root.querySelector('#drawer-close')?.addEventListener('click', () => { mobileMenuOpen = false; render(); });
    root.querySelector('#drawer-x')?.addEventListener('click', () => { mobileMenuOpen = false; render(); });
    root.querySelectorAll('[data-stop-prop]').forEach((el) => el.addEventListener('click', (e) => e.stopPropagation()));
    root.querySelectorAll('[data-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeTab = btn.getAttribute('data-tab');
        mobileMenuOpen = false;
        render();
      });
    });
    root.querySelectorAll('[data-nav-public]').forEach((a) => {
      a.addEventListener('click', (e) => { e.preventDefault(); appState.navigate('/'); });
    });
    const doLogout = async () => { await logout(); appState.setGoogleToken(null); };
    root.querySelector('#admin-logout')?.addEventListener('click', doLogout);
    root.querySelector('#admin-logout-m')?.addEventListener('click', doLogout);

    if (!loading) {
      renderTabContent(root.querySelector('#admin-view'));
    }
  }

  function openModal(title, bodyHtml, wide = false) {
    const host = root.querySelector('#admin-modal-host');
    host.innerHTML = `
      <div class="modal-backdrop" id="am-backdrop">
        <div class="modal-card ${wide ? 'modal-lg' : ''}" data-stop-am>
          <div class="modal-head">
            <h3 style="font-size:1.2rem;font-weight:800;">${escapeHtml(title)}</h3>
            <button type="button" class="icon-close" id="am-close">${UI_ICONS.close}</button>
          </div>
          <div id="am-body">${bodyHtml}</div>
        </div>
      </div>`;
    host.querySelector('#am-backdrop').addEventListener('click', () => { host.innerHTML = ''; });
    host.querySelector('#am-close').addEventListener('click', () => { host.innerHTML = ''; });
    host.querySelector('[data-stop-am]').addEventListener('click', (e) => e.stopPropagation());
    return host;
  }

  function closeModal() {
    const host = root.querySelector('#admin-modal-host');
    if (host) host.innerHTML = '';
  }

  function renderTabContent(container) {
    const { bundle } = adminData;

    if (activeTab === 'dashboard') {
      const meds = bundle.medicines.map((m) => ({
        ...m,
        status: computeStockStatus(m.availableQuantity, bundle.stockMeta.lowStockThreshold ?? 10, m.expiryDate),
      }));
      const avail = meds.filter((m) => m.status === 'Available').length;
      const limited = meds.filter((m) => m.status === 'Limited Stock').length;
      const oos = meds.filter((m) => m.status === 'Out of Stock').length;
      const exp = meds.filter((m) => m.status === 'Expired').length;

      container.innerHTML = `
        ${!adminData.hasLiveDb ? `
          <div class="alert alert-warning row-between">
            <span>Firestore database is not initialized yet. Click to write starter store configuration and sample catalog.</span>
            <button type="button" class="btn btn-primary btn-sm" id="btn-init-db">Initialize Database</button>
          </div>` : ''}
        <div class="kpi-grid">
          <div class="card"><div class="kpi-label">Total Medicines</div><div class="kpi-value font-mono">${meds.length}</div></div>
          <div class="card"><div class="kpi-label">Available Stock</div><div class="kpi-value font-mono text-success">${avail}</div></div>
          <div class="card"><div class="kpi-label">Limited Stock</div><div class="kpi-value font-mono text-warning">${limited}</div></div>
          <div class="card"><div class="kpi-label">Out of Stock / Expired</div><div class="kpi-value font-mono text-danger">${oos + exp}</div></div>
        </div>
        <div class="chart-grid">
          <div class="card"><h3 class="mb-3" style="font-size:1rem;font-weight:800;">Stock Status Distribution</h3><div style="height:240px;"><canvas id="chart-status"></canvas></div></div>
          <div class="card"><h3 class="mb-3" style="font-size:1rem;font-weight:800;">Medicines by Category</h3><div style="height:240px;"><canvas id="chart-cats"></canvas></div></div>
        </div>
        <div class="card">
          <div class="row-between mb-3">
            <h3 style="font-size:1rem;font-weight:800;">Recent Activity Logs</h3>
            <span class="badge">${adminData.activities.length} entries</span>
          </div>
          ${adminData.activities.length === 0 ? `<p class="text-secondary" style="font-size:0.9rem;">No activity logged yet.</p>` : `
            <div class="table-wrap" style="margin-top:0;">
              <table class="data-table">
                <thead><tr><th>Action</th><th>Module</th><th>Status</th><th>Time</th></tr></thead>
                <tbody>
                  ${adminData.activities.slice(0, 8).map((a) => `
                    <tr>
                      <td style="color:var(--text-main);font-weight:600;">${escapeHtml(a.action)}</td>
                      <td>${escapeHtml(a.module)}</td>
                      <td><span class="badge ${a.status === 'success' ? 'badge-success' : a.status === 'warning' ? 'badge-warning' : 'badge-danger'}">${escapeHtml(a.status)}</span></td>
                      <td class="font-mono" style="font-size:0.82rem;">${escapeHtml(formatDateTime(a.timestamp))}</td>
                    </tr>`).join('')}
                </tbody>
              </table>
            </div>`}
        </div>
      `;

      container.querySelector('#btn-init-db')?.addEventListener('click', async (e) => {
        e.target.disabled = true;
        e.target.textContent = 'Initializing…';
        try {
          await initializeStoreInFirestore(bundle);
          showToast('success', 'Pharmacy database initialized in Firestore.');
          await refreshAdmin();
        } catch (err) {
          showToast('error', err.message || 'Initialization failed.');
          e.target.disabled = false;
          e.target.textContent = 'Initialize Database';
        }
      });

      const statusCtx = container.querySelector('#chart-status');
      if (statusCtx) {
        chartInstances.push(new Chart(statusCtx, {
          type: 'doughnut',
          data: {
            labels: ['Available', 'Limited', 'Out of Stock', 'Expired'],
            datasets: [{ data: [avail, limited, oos, exp], backgroundColor: ['#16A34A', '#F59E0B', '#DC2626', '#7F1D1D'] }],
          },
          options: { responsive: true, maintainAspectRatio: false },
        }));
      }

      const catCounts = {};
      meds.forEach((m) => { const k = m.category || 'General'; catCounts[k] = (catCounts[k] || 0) + 1; });
      const catCtx = container.querySelector('#chart-cats');
      if (catCtx) {
        chartInstances.push(new Chart(catCtx, {
          type: 'bar',
          data: {
            labels: Object.keys(catCounts),
            datasets: [{ label: 'Items', data: Object.values(catCounts), backgroundColor: '#1565C0' }],
          },
          options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } } },
        }));
      }
      return;
    }

    if (activeTab === 'profile') {
      const w = bundle.website;
      container.innerHTML = `
        <form class="card form-grid" id="form-profile">
          <div class="field"><label>Store Name</label><input class="input" name="storeName" value="${escapeHtml(w.storeName)}" required /></div>
          <div class="field"><label>Proprietor / Owner Name</label><input class="input" name="ownerName" value="${escapeHtml(w.ownerName)}" /></div>
          <div class="field field-full"><label>Tagline</label><input class="input" name="tagline" value="${escapeHtml(w.tagline)}" /></div>
          <div class="field field-full"><label>Description</label><textarea class="textarea" name="description" rows="3">${escapeHtml(w.description)}</textarea></div>
          <div class="field"><label>Establishment Year</label><input class="input" name="establishmentYear" value="${escapeHtml(w.establishmentYear)}" /></div>
          <div class="field"><label>Address</label><input class="input" name="address" value="${escapeHtml(w.address)}" /></div>
          <div class="field"><label>City</label><input class="input" name="city" value="${escapeHtml(w.city)}" /></div>
          <div class="field"><label>District</label><input class="input" name="district" value="${escapeHtml(w.district)}" /></div>
          <div class="field"><label>State</label><input class="input" name="state" value="${escapeHtml(w.state)}" /></div>
          <div class="field"><label>PIN Code</label><input class="input" name="pinCode" value="${escapeHtml(w.pinCode)}" /></div>
          <div class="field field-full"><label>Store Logo URL</label><input class="input" name="logoUrl" value="${escapeHtml(w.logoUrl)}" /></div>
          <div class="field field-full"><label>Hero Cover Banner URL</label><input class="input" name="coverImageUrl" value="${escapeHtml(w.coverImageUrl)}" /></div>
          <div class="field field-full"><label>Medicine Disclaimer</label><textarea class="textarea" name="medicineDisclaimer" rows="2">${escapeHtml(w.medicineDisclaimer)}</textarea></div>
          <div class="field field-full"><button type="submit" class="btn btn-primary">Save Store Profile</button></div>
        </form>`;
      container.querySelector('#form-profile').addEventListener('submit', async (e) => {
        e.preventDefault();
        const fd = Object.fromEntries(new FormData(e.target).entries());
        try {
          await saveSettingDoc('website', { ...w, ...fd }, 'Store Profile');
          showToast('success', 'Store profile saved.');
          await refreshAdmin();
        } catch (err) { showToast('error', err.message); }
      });
      return;
    }

    if (activeTab === 'contact') {
      const c = bundle.contact;
      container.innerHTML = `
        <form class="card form-grid" id="form-contact">
          <div class="field"><label>Phone Number</label><input class="input" name="phone" value="${escapeHtml(c.phone)}" /></div>
          <div class="field"><label>WhatsApp Number (digits with country code)</label><input class="input" name="whatsapp" value="${escapeHtml(c.whatsapp)}" /></div>
          <div class="field"><label>Email</label><input class="input" name="email" value="${escapeHtml(c.email)}" /></div>
          <div class="field"><label>Website URL</label><input class="input" name="websiteUrl" value="${escapeHtml(c.websiteUrl)}" /></div>
          <div class="field field-full"><label>Google Maps URL</label><input class="input" name="googleMapsUrl" value="${escapeHtml(c.googleMapsUrl)}" /></div>
          <div class="field"><label>Instagram URL</label><input class="input" name="instagramUrl" value="${escapeHtml(c.instagramUrl || '')}" placeholder="https://instagram.com/..." /></div>
          <div class="field"><label>Facebook URL</label><input class="input" name="facebookUrl" value="${escapeHtml(c.facebookUrl || '')}" placeholder="https://facebook.com/..." /></div>
          <div class="field"><label>YouTube URL</label><input class="input" name="youtubeUrl" value="${escapeHtml(c.youtubeUrl || '')}" placeholder="https://youtube.com/..." /></div>
          <div class="field"><label>X (Twitter) URL</label><input class="input" name="twitterUrl" value="${escapeHtml(c.twitterUrl || '')}" placeholder="https://x.com/..." /></div>
          <div class="field field-full"><button type="submit" class="btn btn-primary">Save Contact &amp; Social Links</button></div>
        </form>`;
      container.querySelector('#form-contact').addEventListener('submit', async (e) => {
        e.preventDefault();
        const fd = Object.fromEntries(new FormData(e.target).entries());
        try {
          await saveSettingDoc('contact', { ...c, ...fd }, 'Contact & Social');
          showToast('success', 'Contact & social links saved.');
          await refreshAdmin();
        } catch (err) { showToast('error', err.message); }
      });
      return;
    }

    if (activeTab === 'hours') {
      const h = bundle.workingHours;
      container.innerHTML = `
        <form class="card" id="form-hours">
          <div class="form-grid mb-4">
            <label style="display:flex;align-items:center;gap:0.5rem;font-weight:700;">
              <input type="checkbox" name="isTemporarilyClosed" ${h.isTemporarilyClosed ? 'checked' : ''} /> Temporarily Closed
            </label>
            <div class="field"><label>Holiday Notice</label><input class="input" name="holidayNotice" value="${escapeHtml(h.holidayNotice || '')}" /></div>
          </div>
          ${WEEKDAYS.map((day) => {
            const d = h.days?.[day] || { open: '09:00', close: '21:00', closed: false };
            return `
              <div class="row-between" style="padding:0.65rem 0;border-top:1px solid var(--border-hairline);">
                <strong style="width:110px;text-transform:capitalize;">${day}</strong>
                <label style="font-size:0.86rem;"><input type="checkbox" name="${day}_closed" ${d.closed ? 'checked' : ''} /> Closed</label>
                <input type="time" class="input" style="width:130px;" name="${day}_open" value="${escapeHtml(d.open || '09:00')}" />
                <input type="time" class="input" style="width:130px;" name="${day}_close" value="${escapeHtml(d.close || '21:00')}" />
              </div>`;
          }).join('')}
          <button type="submit" class="btn btn-primary mt-4">Save Opening Hours</button>
        </form>`;
      container.querySelector('#form-hours').addEventListener('submit', async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const days = {};
        WEEKDAYS.forEach((day) => {
          days[day] = {
            open: fd.get(`${day}_open`) || '09:00',
            close: fd.get(`${day}_close`) || '21:00',
            closed: fd.get(`${day}_closed`) === 'on',
          };
        });
        try {
          await saveSettingDoc('workingHours', {
            ...h,
            isConfigured: true,
            isTemporarilyClosed: fd.get('isTemporarilyClosed') === 'on',
            holidayNotice: String(fd.get('holidayNotice') || ''),
            days,
          }, 'Opening Hours');
          showToast('success', 'Opening hours updated.');
          await refreshAdmin();
        } catch (err) { showToast('error', err.message); }
      });
      return;
    }

    if (activeTab === 'medicines') {
      const meds = bundle.medicines;
      container.innerHTML = `
        <div class="row-between mb-4">
          <p class="text-secondary">Manage ${meds.length} medicine records.</p>
          <div class="gap-2">
            <button type="button" class="btn btn-outline btn-sm" id="med-tpl">Template XLSX</button>
            <button type="button" class="btn btn-outline btn-sm" id="med-exp">Export XLSX</button>
            <label class="btn btn-outline btn-sm" style="cursor:pointer;">
              Import XLSX/CSV <input type="file" id="med-imp" accept=".xlsx,.xls,.csv" hidden />
            </label>
            <button type="button" class="btn btn-primary btn-sm" id="med-add">+ Add Medicine</button>
          </div>
        </div>
        <div class="table-wrap" style="margin-top:0;">
          <table class="data-table">
            <thead><tr><th>ID</th><th>Name</th><th>Category</th><th>Qty</th><th>MRP</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>
              ${meds.map((m) => `
                <tr>
                  <td class="font-mono">${escapeHtml(m.medicineId)}</td>
                  <td style="font-weight:700;color:var(--text-main);">${escapeHtml(m.medicineName)}</td>
                  <td>${escapeHtml(m.category || '—')}</td>
                  <td class="font-mono">${m.availableQuantity}</td>
                  <td class="font-mono">₹${Number(m.mrp || 0).toFixed(2)}</td>
                  <td>${escapeHtml(m.availabilityStatus)}</td>
                  <td style="white-space:nowrap;">
                    <button type="button" class="link-btn" data-edit-med="${escapeHtml(m.medicineId)}" style="margin-right:0.75rem;">Edit</button>
                    <button type="button" class="link-btn text-danger" data-del-med="${escapeHtml(m.medicineId)}">Delete</button>
                  </td>
                </tr>`).join('')}
            </tbody>
          </table>
        </div>`;

      const openMedForm = (existing) => {
        const m = existing || {
          medicineId: `MED-${Math.floor(1000 + Math.random() * 9000)}`,
          medicineName: '', brandName: '', genericName: '', composition: '', manufacturer: '',
          category: bundle.categories[0]?.name || '', strength: '', dosageForm: 'Tablet',
          packSize: '', availableQuantity: 0, stockUnit: 'Strips', mrp: 0, batchNumber: '',
          expiryDate: '', prescriptionRequired: false, publicVisibility: true,
        };
        const modal = openModal(existing ? 'Edit Medicine' : 'Add Medicine', `
          <form class="form-grid" id="form-med">
            <div class="field"><label>Medicine ID</label><input class="input font-mono" name="medicineId" value="${escapeHtml(m.medicineId)}" ${existing ? 'readonly' : 'required'} /></div>
            <div class="field"><label>Medicine Name</label><input class="input" name="medicineName" value="${escapeHtml(m.medicineName)}" required /></div>
            <div class="field"><label>Brand</label><input class="input" name="brandName" value="${escapeHtml(m.brandName || '')}" /></div>
            <div class="field"><label>Generic Salt</label><input class="input" name="genericName" value="${escapeHtml(m.genericName || '')}" /></div>
            <div class="field field-full"><label>Composition</label><input class="input" name="composition" value="${escapeHtml(m.composition || '')}" /></div>
            <div class="field"><label>Manufacturer</label><input class="input" name="manufacturer" value="${escapeHtml(m.manufacturer || '')}" /></div>
            <div class="field"><label>Category</label><input class="input" name="category" value="${escapeHtml(m.category || '')}" /></div>
            <div class="field"><label>Dosage Form</label><input class="input" name="dosageForm" value="${escapeHtml(m.dosageForm || 'Tablet')}" /></div>
            <div class="field"><label>Pack Size</label><input class="input" name="packSize" value="${escapeHtml(m.packSize || '')}" /></div>
            <div class="field"><label>Available Qty</label><input type="number" class="input" name="availableQuantity" value="${Number(m.availableQuantity || 0)}" min="0" /></div>
            <div class="field"><label>MRP (₹)</label><input type="number" step="0.01" class="input" name="mrp" value="${Number(m.mrp || 0)}" min="0" /></div>
            <div class="field"><label>Batch Number</label><input class="input" name="batchNumber" value="${escapeHtml(m.batchNumber || '')}" /></div>
            <div class="field"><label>Expiry Date</label><input type="date" class="input" name="expiryDate" value="${escapeHtml(m.expiryDate || '')}" /></div>
            <label style="display:flex;align-items:center;gap:0.5rem;"><input type="checkbox" name="prescriptionRequired" ${m.prescriptionRequired ? 'checked' : ''} /> Rx Required</label>
            <label style="display:flex;align-items:center;gap:0.5rem;"><input type="checkbox" name="publicVisibility" ${m.publicVisibility !== false ? 'checked' : ''} /> Publicly Visible</label>
            <div class="field field-full"><button type="submit" class="btn btn-primary">Save Medicine</button></div>
          </form>`, true);
        modal.querySelector('#form-med').addEventListener('submit', async (e) => {
          e.preventDefault();
          const fd = new FormData(e.target);
          const qty = Number(fd.get('availableQuantity') || 0);
          const expiry = String(fd.get('expiryDate') || '');
          const payload = {
            ...m,
            medicineId: String(fd.get('medicineId')).trim(),
            medicineName: String(fd.get('medicineName')).trim(),
            brandName: String(fd.get('brandName') || ''),
            genericName: String(fd.get('genericName') || ''),
            composition: String(fd.get('composition') || ''),
            manufacturer: String(fd.get('manufacturer') || ''),
            category: String(fd.get('category') || ''),
            dosageForm: String(fd.get('dosageForm') || ''),
            packSize: String(fd.get('packSize') || ''),
            availableQuantity: qty,
            mrp: Number(fd.get('mrp') || 0),
            batchNumber: String(fd.get('batchNumber') || ''),
            expiryDate: expiry,
            availabilityStatus: computeStockStatus(qty, bundle.stockMeta.lowStockThreshold ?? 10, expiry || undefined),
            prescriptionRequired: fd.get('prescriptionRequired') === 'on',
            publicVisibility: fd.get('publicVisibility') === 'on',
            updatedSource: 'Firebase_Admin',
          };
          try {
            await saveMedicine(payload);
            closeModal();
            showToast('success', 'Medicine saved.');
            await refreshAdmin();
          } catch (err) { showToast('error', err.message); }
        });
      };

      container.querySelector('#med-add').addEventListener('click', () => openMedForm(null));
      container.querySelector('#med-tpl').addEventListener('click', () => downloadMedicineTemplate('xlsx'));
      container.querySelector('#med-exp').addEventListener('click', () => exportMedicinesFile(meds, 'xlsx'));
      container.querySelector('#med-imp').addEventListener('change', async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        try {
          const parsed = await parseMedicineUploadFile(file, meds, bundle.stockMeta.lowStockThreshold ?? 10);
          if (!parsed.headerValid) {
            showToast('error', parsed.headerErrors.join(' '));
            return;
          }
          const toSave = [...parsed.newRecords, ...parsed.updatedRecords];
          if (toSave.length === 0) {
            showToast('info', 'No new or changed medicine rows found.');
            return;
          }
          await batchSaveMedicines(toSave, 'Bulk Import');
          showToast('success', `Imported ${toSave.length} medicine(s).`);
          await refreshAdmin();
        } catch (err) { showToast('error', err.message); }
      });
      container.querySelectorAll('[data-edit-med]').forEach((b) =>
        b.addEventListener('click', () => openMedForm(meds.find((x) => x.medicineId === b.getAttribute('data-edit-med'))))
      );
      container.querySelectorAll('[data-del-med]').forEach((b) =>
        b.addEventListener('click', async () => {
          const id = b.getAttribute('data-del-med');
          if (!window.confirm(`Delete medicine ${id}?`)) return;
          try {
            await deleteEntityDoc('medicines', id, `medicine ${id}`);
            showToast('success', 'Medicine deleted.');
            await refreshAdmin();
          } catch (err) { showToast('error', err.message); }
        })
      );
      return;
    }

    if (activeTab === 'categories') {
      renderSimpleCrud(container, {
        title: 'Categories',
        collection: 'categories',
        idKey: 'categoryId',
        prefix: 'cat',
        items: bundle.categories,
        fields: [
          { name: 'name', label: 'Category Name', required: true },
          { name: 'description', label: 'Description' },
          { name: 'imageUrl', label: 'Category Image URL' },
          { name: 'displayOrder', label: 'Display Order', type: 'number' },
          { name: 'publicVisibility', label: 'Publicly Visible', type: 'checkbox' },
        ],
        columns: ['name', 'description', 'displayOrder'],
      });
      return;
    }

    if (activeTab === 'manufacturers') {
      renderSimpleCrud(container, {
        title: 'Manufacturers',
        collection: 'manufacturers',
        idKey: 'manufacturerId',
        prefix: 'mfg',
        items: bundle.manufacturers,
        fields: [
          { name: 'name', label: 'Manufacturer Name', required: true },
          { name: 'country', label: 'Country' },
          { name: 'publicVisibility', label: 'Publicly Visible', type: 'checkbox' },
        ],
        columns: ['name', 'country'],
      });
      return;
    }

    if (activeTab === 'licences') {
      renderSimpleCrud(container, {
        title: 'Drug Licences',
        collection: 'licences',
        idKey: 'licenceId',
        prefix: 'lic',
        items: bundle.licences,
        fields: [
          { name: 'licenceNumber', label: 'Licence Number', required: true },
          { name: 'formNumber', label: 'Form Number (e.g. Form 20)', required: true },
          { name: 'licenceType', label: 'Licence Type', required: true },
          { name: 'holderName', label: 'Holder Name' },
          { name: 'issuingAuthority', label: 'Issuing Authority' },
          { name: 'issueDate', label: 'Issue Date', type: 'date' },
          { name: 'expiryDate', label: 'Expiry Date', type: 'date' },
          { name: 'imageUrl', label: 'Licence Image URL (or upload below)' },
          { name: 'verificationStatus', label: 'Status', type: 'select', options: ['pending_review', 'admin_verified', 'renewal_due'] },
          { name: 'publicVisibility', label: 'Publicly Visible', type: 'checkbox' },
        ],
        columns: ['formNumber', 'licenceNumber', 'expiryDate'],
        withUpdatedAt: true,
        allowLicenceUpload: true,
      });
      return;
    }

    if (activeTab === 'pharmacists') {
      renderSimpleCrud(container, {
        title: 'Registered Pharmacists',
        collection: 'pharmacists',
        idKey: 'pharmacistId',
        prefix: 'ph',
        items: bundle.pharmacists,
        fields: [
          { name: 'fullName', label: 'Full Name', required: true },
          { name: 'registrationNumber', label: 'Registration Number', required: true },
          { name: 'registrationCouncil', label: 'Registration Council' },
          { name: 'qualification', label: 'Qualification' },
          { name: 'photoUrl', label: 'Photo URL' },
          { name: 'description', label: 'Description', type: 'textarea' },
          { name: 'workingStatus', label: 'Working Status', type: 'select', options: ['Active', 'On Leave', 'Inactive'] },
          { name: 'publicVisibility', label: 'Publicly Visible', type: 'checkbox' },
        ],
        columns: ['fullName', 'registrationNumber', 'workingStatus'],
        withUpdatedAt: true,
      });
      return;
    }

    if (activeTab === 'services') {
      renderSimpleCrud(container, {
        title: 'Pharmacy Services',
        collection: 'services',
        idKey: 'serviceId',
        prefix: 'srv',
        items: bundle.services,
        fields: [
          { name: 'title', label: 'Service Title', required: true },
          { name: 'description', label: 'Description', type: 'textarea', required: true },
          { name: 'displayOrder', label: 'Display Order', type: 'number' },
          { name: 'publicVisibility', label: 'Publicly Visible', type: 'checkbox' },
        ],
        columns: ['title', 'displayOrder'],
      });
      return;
    }

    if (activeTab === 'gallery') {
      renderSimpleCrud(container, {
        title: 'Store Gallery',
        collection: 'gallery',
        idKey: 'imageId',
        prefix: 'gal',
        items: bundle.gallery,
        fields: [
          { name: 'title', label: 'Photo Title', required: true },
          { name: 'description', label: 'Description' },
          { name: 'imageUrl', label: 'Image URL', required: true },
          { name: 'displayOrder', label: 'Display Order', type: 'number' },
          { name: 'publicVisibility', label: 'Publicly Visible', type: 'checkbox' },
        ],
        columns: ['title', 'displayOrder'],
      });
      return;
    }

    if (activeTab === 'stock') {
      const m = bundle.stockMeta;
      container.innerHTML = `
        <form class="card mb-4" id="form-stock-confirm">
          <h3 class="mb-3" style="font-size:1.05rem;font-weight:800;">Confirm Stock Review</h3>
          <div class="form-grid">
            <div class="field field-full"><label>Review Summary</label><input class="input" name="summary" value="Weekly medicine availability check completed." required /></div>
            <div class="field"><label>Items Updated</label><input type="number" class="input" name="itemsUpdated" value="${bundle.medicines.length}" /></div>
            <div class="field"><label>Next Review (days)</label><input type="number" class="input" name="days" value="${m.reviewFrequencyDays || 7}" /></div>
          </div>
          <p class="text-secondary mt-3" style="font-size:0.86rem;">Last confirmed: <strong class="font-mono">${escapeHtml(formatDateTime(m.lastStockUpdatedAt))}</strong></p>
          <button type="submit" class="btn btn-primary mt-3">Mark Stock Reviewed Now</button>
        </form>
        <div class="card">
          <h3 class="mb-3" style="font-size:1rem;font-weight:800;">Recent Stock Review History</h3>
          ${adminData.stockUpdates.length === 0 ? `<p class="text-secondary">No stock reviews logged yet.</p>` : `
            <table class="data-table"><thead><tr><th>Summary</th><th>Items</th><th>Date</th></tr></thead><tbody>
              ${adminData.stockUpdates.map((u) => `<tr><td>${escapeHtml(u.summary)}</td><td class="font-mono">${u.itemsUpdated}</td><td class="font-mono">${escapeHtml(formatDateTime(u.confirmedAt))}</td></tr>`).join('')}
            </tbody></table>`}
        </div>`;
      container.querySelector('#form-stock-confirm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        try {
          await confirmStockReview(fd.get('summary'), fd.get('itemsUpdated'), fd.get('days'));
          showToast('success', 'Stock review confirmed.');
          await refreshAdmin();
        } catch (err) { showToast('error', err.message); }
      });
      return;
    }

    if (activeTab === 'sheets') {
      const cfg = adminData.googleSheetsConfig;
      container.innerHTML = `
        <div class="card mb-4">
          <h3 style="font-size:1.1rem;font-weight:800;">Google Sheets Medicine Sync</h3>
          <p class="section-desc" style="font-size:0.9rem;">OAuth token stays strictly in browser memory (never stored in Firestore or localStorage).</p>
          <div class="gap-2 mt-4">
            <button type="button" class="btn btn-primary btn-sm" id="gs-connect">${appState.hasGoogleToken ? 'Reconnect Google Sheets' : 'Connect Google Account'}</button>
            ${appState.hasGoogleToken ? `
              <button type="button" class="btn btn-outline btn-sm" id="gs-create">+ Create New Medicine Sheet</button>
              <button type="button" class="btn btn-outline btn-sm" id="gs-list">List Drive Sheets</button>` : ''}
          </div>
          ${cfg ? `
            <div class="alert alert-info mt-4">
              Linked Sheet: <strong>${escapeHtml(cfg.spreadsheetName)}</strong> (${escapeHtml(cfg.sheetName)}) ·
              <a href="${escapeHtml(sanitizeUrl(cfg.spreadsheetUrl))}" target="_blank" rel="noopener noreferrer" style="text-decoration:underline;">Open Sheet ↗</a>
              <div class="gap-2 mt-2">
                <button type="button" class="btn btn-primary btn-sm" id="gs-import">Preview &amp; Import from Sheet</button>
                <button type="button" class="btn btn-outline btn-sm" id="gs-export">Export Firestore → Sheet</button>
              </div>
            </div>` : ''}
          <div id="gs-drive-list" class="mt-3"></div>
          <div id="gs-preview" class="mt-3"></div>
        </div>
        ${adminData.syncConflicts.length ? `
          <div class="card">
            <h3 class="mb-3" style="font-size:1rem;font-weight:800;">Pending Sync Conflicts (${adminData.syncConflicts.length})</h3>
            ${adminData.syncConflicts.map((c) => `
              <div class="row-between" style="padding:0.75rem 0;border-top:1px solid var(--border-hairline);">
                <div><strong>${escapeHtml(c.medicineName)}</strong> <span class="font-mono text-secondary">${escapeHtml(c.medicineId)}</span></div>
                <div class="gap-2">
                  <button type="button" class="btn btn-outline btn-sm" data-res-fs="${escapeHtml(c.conflictId)}">Keep Firestore</button>
                  <button type="button" class="btn btn-primary btn-sm" data-res-sh="${escapeHtml(c.conflictId)}">Use Sheet</button>
                </div>
              </div>`).join('')}
          </div>` : ''}`;

      container.querySelector('#gs-connect')?.addEventListener('click', async () => {
        try {
          const res = await googleSignIn();
          appState.setGoogleToken(res.accessToken);
          showToast('success', 'Google Sheets access connected.');
          render();
        } catch { showToast('error', 'Google authorization cancelled.'); }
      });

      container.querySelector('#gs-create')?.addEventListener('click', async () => {
        try {
          const meta = await createMedicineSpreadsheet(appState.googleToken(), bundle.website.storeName);
          await saveSettingDoc('googleSheets', {
            spreadsheetId: meta.spreadsheetId,
            spreadsheetName: meta.title,
            spreadsheetUrl: meta.url,
            sheetName: meta.sheets[0]?.title || 'Medicine_Database',
            connectedEmail: appState.user.email,
            lastSyncedAt: new Date().toISOString(),
            syncStatus: 'connected',
            syncSchedule: 'manual',
            nextScheduledSync: '',
          }, 'Google Sheets');
          showToast('success', `Created "${meta.title}".`);
          await refreshAdmin();
        } catch (err) { showToast('error', err.message); }
      });

      container.querySelector('#gs-list')?.addEventListener('click', async () => {
        try {
          driveFiles = await listDriveSpreadsheets(appState.googleToken());
          const host = container.querySelector('#gs-drive-list');
          host.innerHTML = driveFiles.length === 0 ? `<p class="text-secondary">No spreadsheets found in Google Drive.</p>` : `
            <div class="table-wrap" style="margin-top:0;"><table class="data-table"><thead><tr><th>Spreadsheet</th><th>Action</th></tr></thead><tbody>
              ${driveFiles.map((f) => `<tr><td>${escapeHtml(f.name)}</td><td><button type="button" class="btn btn-outline btn-sm" data-link-id="${escapeHtml(f.id)}" data-link-name="${escapeHtml(f.name)}" data-link-url="${escapeHtml(f.webViewLink || '')}">Link Sheet</button></td></tr>`).join('')}
            </tbody></table></div>`;
          host.querySelectorAll('[data-link-id]').forEach((b) => {
            b.addEventListener('click', async () => {
              await saveSettingDoc('googleSheets', {
                spreadsheetId: b.getAttribute('data-link-id'),
                spreadsheetName: b.getAttribute('data-link-name'),
                spreadsheetUrl: b.getAttribute('data-link-url'),
                sheetName: 'Medicine_Database',
                connectedEmail: appState.user.email,
                lastSyncedAt: '',
                syncStatus: 'connected',
                syncSchedule: 'manual',
                nextScheduledSync: '',
              }, 'Google Sheets');
              showToast('success', 'Spreadsheet linked.');
              await refreshAdmin();
            });
          });
        } catch (err) { showToast('error', err.message); }
      });

      container.querySelector('#gs-import')?.addEventListener('click', async () => {
        if (!appState.googleToken()) { showToast('warning', 'Reconnect Google account first.'); return; }
        try {
          const rows = await readSheetRows(appState.googleToken(), cfg.spreadsheetId, cfg.sheetName);
          sheetPreview = parseAndCompareSheetRows(rows, bundle.medicines, bundle.stockMeta.lowStockThreshold ?? 10);
          const pHost = container.querySelector('#gs-preview');
          if (!sheetPreview.headerValid) {
            pHost.innerHTML = `<div class="alert alert-danger">${escapeHtml(sheetPreview.headerErrors.join(' '))}</div>`;
            return;
          }
          pHost.innerHTML = `
            <div class="card" style="background:var(--bg-subtle);">
              <p><strong>${sheetPreview.newRecords.length}</strong> new · <strong>${sheetPreview.updatedRecords.length}</strong> updated · <strong>${sheetPreview.conflicts.length}</strong> conflicts · <strong>${sheetPreview.invalidRows.length}</strong> invalid rows</p>
              <button type="button" class="btn btn-primary btn-sm mt-3" id="gs-apply">Apply Sync Now</button>
            </div>`;
          pHost.querySelector('#gs-apply').addEventListener('click', async () => {
            const toSave = [...sheetPreview.newRecords, ...sheetPreview.updatedRecords];
            if (toSave.length) await batchSaveMedicines(toSave, 'Google Sheets Sync');
            for (const c of sheetPreview.conflicts) {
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
            await recordSyncLog({
              operationType: 'import',
              startTime: new Date().toISOString(),
              endTime: new Date().toISOString(),
              totalRecords: sheetPreview.totalRows,
              successfulRecords: toSave.length,
              failedRecords: sheetPreview.invalidRows.length,
              status: sheetPreview.invalidRows.length ? 'partial' : 'success',
            });
            showToast('success', `Synced ${toSave.length} medicine(s).`);
            await refreshAdmin();
          });
        } catch (err) { showToast('error', err.message); }
      });

      container.querySelector('#gs-export')?.addEventListener('click', async () => {
        if (!appState.googleToken()) { showToast('warning', 'Reconnect Google account first.'); return; }
        try {
          const res = await exportMedicinesToSheet(appState.googleToken(), cfg.spreadsheetId, cfg.sheetName, bundle.medicines);
          showToast('success', `Exported ${res.total} medicines (${res.updated} updated, ${res.appended} added).`);
        } catch (err) { showToast('error', err.message); }
      });

      container.querySelectorAll('[data-res-fs]').forEach((b) => {
        b.addEventListener('click', async () => {
          await deleteSyncConflict(b.getAttribute('data-res-fs'));
          showToast('success', 'Kept Firestore record.');
          await refreshAdmin();
        });
      });
      container.querySelectorAll('[data-res-sh]').forEach((b) => {
        b.addEventListener('click', async () => {
          const c = adminData.syncConflicts.find((x) => x.conflictId === b.getAttribute('data-res-sh'));
          if (c) {
            await saveMedicine(c.sheetSnapshot);
            await deleteSyncConflict(c.conflictId);
            showToast('success', 'Applied Sheet record.');
            await refreshAdmin();
          }
        });
      });
      return;
    }

    if (activeTab === 'qr') {
      mountQrStandee(container, bundle.website, bundle.contact, false);
      return;
    }

    if (activeTab === 'branding') {
      const b = bundle.branding;
      container.innerHTML = `
        <form class="card form-grid" id="form-branding">
          <div class="field"><label>Primary Color</label><input type="color" name="primaryColor" value="${escapeHtml(b.primaryColor || '#1565C0')}" style="width:60px;height:40px;" /></div>
          <div class="field"><label>Secondary Color</label><input type="color" name="secondaryColor" value="${escapeHtml(b.secondaryColor || '#1976D2')}" style="width:60px;height:40px;" /></div>
          <div class="field"><label>Display Font</label>
            <select class="select" name="fontFamily">
              ${['Plus Jakarta Sans', 'Inter', 'Manrope', 'Outfit'].map((f) => `<option ${b.fontFamily === f ? 'selected' : ''}>${f}</option>`).join('')}
            </select>
          </div>
          <div class="field"><label>Card Radius (px)</label><input type="number" class="input" name="cardRadius" value="${b.cardRadius ?? 20}" /></div>
          <div class="field field-full"><button type="submit" class="btn btn-primary">Save Branding</button></div>
        </form>`;
      container.querySelector('#form-branding').addEventListener('submit', async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        try {
          await saveSettingDoc('branding', {
            ...b,
            primaryColor: fd.get('primaryColor'),
            secondaryColor: fd.get('secondaryColor'),
            fontFamily: fd.get('fontFamily'),
            cardRadius: Number(fd.get('cardRadius') || 20),
          }, 'Branding');
          showToast('success', 'Theme updated.');
          await refreshAdmin();
        } catch (err) { showToast('error', err.message); }
      });
      return;
    }

    if (activeTab === 'seo') {
      const s = bundle.seo;
      container.innerHTML = `
        <form class="card form-grid" id="form-seo">
          <div class="field field-full"><label>SEO Title</label><input class="input" name="title" value="${escapeHtml(s.title)}" /></div>
          <div class="field field-full"><label>Meta Description</label><textarea class="textarea" name="metaDescription" rows="3">${escapeHtml(s.metaDescription)}</textarea></div>
          <div class="field field-full"><label>Keywords</label><input class="input" name="keywords" value="${escapeHtml(s.keywords)}" /></div>
          <div class="field field-full"><button type="submit" class="btn btn-primary">Save SEO</button></div>
        </form>`;
      container.querySelector('#form-seo').addEventListener('submit', async (e) => {
        e.preventDefault();
        const fd = Object.fromEntries(new FormData(e.target).entries());
        try {
          await saveSettingDoc('seo', { ...s, ...fd }, 'SEO');
          showToast('success', 'SEO settings saved.');
          await refreshAdmin();
        } catch (err) { showToast('error', err.message); }
      });
      return;
    }

    if (activeTab === 'pwa') {
      const p = bundle.pwa;
      container.innerHTML = `
        <form class="card form-grid" id="form-pwa">
          <div class="field"><label>App Name</label><input class="input" name="appName" value="${escapeHtml(p.appName)}" /></div>
          <div class="field"><label>Short Name</label><input class="input" name="shortName" value="${escapeHtml(p.shortName)}" /></div>
          <div class="field field-full"><label>Description</label><textarea class="textarea" name="description" rows="2">${escapeHtml(p.description)}</textarea></div>
          <div class="field field-full"><button type="submit" class="btn btn-primary">Save PWA Settings</button></div>
        </form>`;
      container.querySelector('#form-pwa').addEventListener('submit', async (e) => {
        e.preventDefault();
        const fd = Object.fromEntries(new FormData(e.target).entries());
        try {
          await saveSettingDoc('pwa', { ...p, ...fd }, 'PWA Settings');
          showToast('success', 'PWA settings saved.');
          await refreshAdmin();
        } catch (err) { showToast('error', err.message); }
      });
      return;
    }

    if (activeTab === 'logs') {
      container.innerHTML = `
        <div class="card">
          <h3 class="mb-3" style="font-size:1.05rem;font-weight:800;">System Activity Logs</h3>
          <div class="table-wrap" style="margin-top:0;">
            <table class="data-table">
              <thead><tr><th>Action</th><th>Module</th><th>Status</th><th>Timestamp</th></tr></thead>
              <tbody>
                ${adminData.activities.map((a) => `
                  <tr>
                    <td style="font-weight:600;color:var(--text-main);">${escapeHtml(a.action)}</td>
                    <td>${escapeHtml(a.module)}</td>
                    <td><span class="badge ${a.status === 'success' ? 'badge-success' : a.status === 'warning' ? 'badge-warning' : 'badge-danger'}">${escapeHtml(a.status)}</span></td>
                    <td class="font-mono">${escapeHtml(formatDateTime(a.timestamp))}</td>
                  </tr>`).join('')}
              </tbody>
            </table>
          </div>
        </div>`;
    }
  }

  function renderSimpleCrud(container, cfg) {
    container.innerHTML = `
      <div class="row-between mb-4">
        <p class="text-secondary">${cfg.items.length} record(s) in ${escapeHtml(cfg.title)}.</p>
        <button type="button" class="btn btn-primary btn-sm" id="crud-add">+ Add New</button>
      </div>
      <div class="table-wrap" style="margin-top:0;">
        <table class="data-table">
          <thead><tr>${cfg.columns.map((c) => `<th style="text-transform:capitalize;">${escapeHtml(c)}</th>`).join('')}<th>Actions</th></tr></thead>
          <tbody>
            ${cfg.items.map((item) => `
              <tr>
                ${cfg.columns.map((c) => `<td>${escapeHtml(item[c] ?? '—')}</td>`).join('')}
                <td style="white-space:nowrap;">
                  <button type="button" class="link-btn" data-edit-id="${escapeHtml(item[cfg.idKey])}" style="margin-right:0.75rem;">Edit</button>
                  <button type="button" class="link-btn text-danger" data-del-id="${escapeHtml(item[cfg.idKey])}">Delete</button>
                </td>
              </tr>`).join('')}
          </tbody>
        </table>
      </div>`;

    const openForm = (existing) => {
      const rec = existing || { [cfg.idKey]: generateId(cfg.prefix), publicVisibility: true, displayOrder: cfg.items.length + 1 };
      const modal = openModal(existing ? `Edit ${cfg.title}` : `Add ${cfg.title}`, `
        <form class="form-grid" id="crud-form">
          ${cfg.fields.map((f) => {
            const val = rec[f.name];
            if (f.type === 'checkbox') {
              return `<label style="display:flex;align-items:center;gap:0.5rem;"><input type="checkbox" name="${f.name}" ${val !== false ? 'checked' : ''} /> ${escapeHtml(f.label)}</label>`;
            }
            if (f.type === 'textarea') {
              return `<div class="field field-full"><label>${escapeHtml(f.label)}</label><textarea class="textarea" name="${f.name}" rows="3" ${f.required ? 'required' : ''}>${escapeHtml(val || '')}</textarea></div>`;
            }
            if (f.type === 'select') {
              return `<div class="field"><label>${escapeHtml(f.label)}</label><select class="select" name="${f.name}">${f.options.map((o) => `<option value="${escapeHtml(o)}" ${val === o ? 'selected' : ''}>${escapeHtml(o)}</option>`).join('')}</select></div>`;
            }
            return `<div class="field"><label>${escapeHtml(f.label)}</label><input type="${f.type || 'text'}" class="input" name="${f.name}" value="${escapeHtml(val ?? '')}" ${f.required ? 'required' : ''} /></div>`;
          }).join('')}
          ${cfg.allowLicenceUpload ? `
            <div class="field field-full">
              <label>Upload Licence Image (JPG/PNG) or Private PDF</label>
              <input type="file" id="lic-img-file" accept=".jpg,.jpeg,.png,.webp" class="input" />
              <input type="file" id="lic-pdf-file" accept=".pdf" class="input mt-2" />
            </div>` : ''}
          <div class="field field-full"><button type="submit" class="btn btn-primary">Save</button></div>
        </form>`);

      modal.querySelector('#crud-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const payload = { ...rec };
        cfg.fields.forEach((f) => {
          if (f.type === 'checkbox') payload[f.name] = fd.get(f.name) === 'on';
          else if (f.type === 'number') payload[f.name] = Number(fd.get(f.name) || 0);
          else payload[f.name] = String(fd.get(f.name) || '').trim();
        });
        if (cfg.withUpdatedAt) payload.updatedAt = new Date().toISOString();

        try {
          if (cfg.allowLicenceUpload) {
            const imgFile = modal.querySelector('#lic-img-file')?.files?.[0];
            if (imgFile) payload.imageUrl = await uploadFileToStorage(imgFile, 'gallery');
            const pdfFile = modal.querySelector('#lic-pdf-file')?.files?.[0];
            if (pdfFile) payload.documentUrl = await uploadFileToStorage(pdfFile, 'licences');
          }
          await saveEntityDoc(cfg.collection, payload[cfg.idKey], payload, `${cfg.title} item`);
          closeModal();
          showToast('success', `${cfg.title} saved.`);
          await refreshAdmin();
        } catch (err) { showToast('error', err.message); }
      });
    };

    container.querySelector('#crud-add').addEventListener('click', () => openForm(null));
    container.querySelectorAll('[data-edit-id]').forEach((b) =>
      b.addEventListener('click', () => openForm(cfg.items.find((x) => x[cfg.idKey] === b.getAttribute('data-edit-id'))))
    );
    container.querySelectorAll('[data-del-id]').forEach((b) =>
      b.addEventListener('click', async () => {
        const id = b.getAttribute('data-del-id');
        if (!window.confirm('Delete this record?')) return;
        try {
          await deleteEntityDoc(cfg.collection, id, `${cfg.title} item`);
          showToast('success', 'Record deleted.');
          await refreshAdmin();
        } catch (err) { showToast('error', err.message); }
      })
    );
  }

  return { render, refreshAdmin };
}
