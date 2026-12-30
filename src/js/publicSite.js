import {
  computeStockStatus,
  computeStoreOpenStatus,
  downloadVCard,
  escapeHtml,
  formatShortDate,
  sanitizeUrl,
  showToast,
} from './helpers.js';
import { OFFICIAL_ICONS, UI_ICONS } from './icons.js';
import { mountQrStandee } from './qrStandee.js';

const WEEK_ORDER = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
const PAGE_SIZE = 10;

export function renderPublicSite(root, state) {
  const { bundle, isOffline, deferredInstallPrompt, onClearInstallPrompt } = state;
  const { website, contact, workingHours, stockMeta, licences, pharmacists, medicines, categories, gallery } = bundle;

  const openStatus = computeStoreOpenStatus(workingHours);
  const whatsappNum = String(contact.whatsapp || '').replace(/[^0-9]/g, '');
  const phoneClean = String(contact.phone || '').replace(/\s+/g, '');
  const fullAddress = `${website.address}, ${website.city}, ${website.district}, ${website.state} – ${website.pinCode}`;

  const visibleLicences = licences.filter((l) => l.publicVisibility !== false);
  const visiblePharmacists = pharmacists.filter((p) => p.publicVisibility !== false);
  const visibleCategories = categories.filter((c) => c.publicVisibility !== false);
  const visibleGallery = gallery.filter((g) => g.publicVisibility !== false);

  const normalizedMeds = medicines
    .filter((m) => m.publicVisibility !== false)
    .map((m) => ({
      ...m,
      availabilityStatus: computeStockStatus(m.availableQuantity, stockMeta.lowStockThreshold ?? 10, m.expiryDate),
    }));

  // Group products category-wise
  const catGroupMap = new Map();
  normalizedMeds.forEach((m) => {
    const key = m.category || 'General';
    if (!catGroupMap.has(key)) catGroupMap.set(key, []);
    catGroupMap.get(key).push(m);
  });
  const categoryGroups = Array.from(catGroupMap.entries()).slice(0, 6);

  const allCatOptions = ['All', ...Array.from(new Set(normalizedMeds.map((m) => m.category).filter(Boolean))).sort()];
  const allFormOptions = ['All', ...Array.from(new Set(normalizedMeds.map((m) => m.dosageForm).filter(Boolean))).sort()];

  const socialCards = [
    { label: 'Call Now', sub: contact.phone, href: `tel:${phoneClean}`, icon: OFFICIAL_ICONS.phone, ext: false },
    { label: 'WhatsApp', sub: 'Chat & Check Stock', href: `https://wa.me/${whatsappNum}?text=${encodeURIComponent(`Hello ${website.storeName}, I would like to check medicine availability.`)}`, icon: OFFICIAL_ICONS.whatsapp, ext: true },
    { label: 'Google Maps', sub: 'Get Directions', href: sanitizeUrl(contact.googleMapsUrl), icon: OFFICIAL_ICONS.maps, ext: true },
    { label: 'Email', sub: contact.email, href: `mailto:${contact.email}`, icon: OFFICIAL_ICONS.gmail, ext: false },
    ...(contact.instagramUrl ? [{ label: 'Instagram', sub: 'Follow Store Updates', href: sanitizeUrl(contact.instagramUrl), icon: OFFICIAL_ICONS.instagram, ext: true }] : []),
    ...(contact.facebookUrl ? [{ label: 'Facebook', sub: 'Official Store Page', href: sanitizeUrl(contact.facebookUrl), icon: OFFICIAL_ICONS.facebook, ext: true }] : []),
    ...(contact.youtubeUrl ? [{ label: 'YouTube', sub: 'Health Awareness', href: sanitizeUrl(contact.youtubeUrl), icon: OFFICIAL_ICONS.youtube, ext: true }] : []),
    ...(contact.twitterUrl ? [{ label: 'X (Twitter)', sub: 'Announcements', href: sanitizeUrl(contact.twitterUrl), icon: OFFICIAL_ICONS.twitter, ext: true }] : []),
  ];

  const statusClass = (st) =>
    st === 'Available' || st === 'open'
      ? 'text-success'
      : st === 'Limited Stock' || st === 'break'
        ? 'text-warning'
        : st === 'unconfigured'
          ? 'text-secondary'
          : 'text-danger';

  const dirState = {
    search: '',
    category: 'All',
    status: 'All',
    form: 'All',
    sort: 'name_asc',
    view: window.innerWidth < 768 ? 'cards' : 'table',
    page: 1,
  };

  root.innerHTML = `
    <div class="public-page">
      ${isOffline ? `<div class="offline-banner">Offline Mode – Medicine Stock Information May Be Outdated.</div>` : ''}

      <header class="site-header no-print">
        <div class="container header-inner">
          <a href="#top" class="brand-link">${escapeHtml(website.storeName)}</a>
          <nav class="nav-links" aria-label="Main navigation">
            <a href="#contact-social">Contact</a>
            <a href="#licences">Licences</a>
            <a href="#categories">Categories</a>
            <a href="#medicines">Medicines</a>
          </nav>
          <a
            href="https://wa.me/${escapeHtml(whatsappNum)}?text=${encodeURIComponent(`Hello ${website.storeName}, I would like to check medicine availability.`)}"
            target="_blank"
            rel="noopener noreferrer"
            class="btn btn-primary btn-sm"
          >
            <span style="width:18px;height:18px;display:inline-flex;">${OFFICIAL_ICONS.whatsapp}</span>
            <span class="label-lg">WhatsApp</span>
            <span class="label-sm">Chat</span>
          </a>
        </div>
      </header>

      <main id="top">
        <!-- 1. Hero Banner -->
        <section class="hero-banner">
          <img src="${escapeHtml(website.coverImageUrl)}" alt="${escapeHtml(website.storeName)} banner" referrerpolicy="no-referrer" />
          <div class="hero-overlay"></div>
          <div class="hero-content">
            <div>
              <p class="hero-meta">${escapeHtml(website.city)}, ${escapeHtml(website.state)} · Est. ${escapeHtml(website.establishmentYear)}</p>
              <h1 class="hero-title">${escapeHtml(website.storeName)}</h1>
              <p class="hero-tagline">${escapeHtml(website.tagline)}</p>
            </div>
          </div>
        </section>

        <!-- 2. Pharmacy Logo & Identity Card -->
        <section class="identity-section">
          <div class="container-narrow">
            <div class="identity-card">
              <div class="logo-badge">
                <img src="${escapeHtml(website.logoUrl)}" alt="${escapeHtml(website.storeName)} logo" referrerpolicy="no-referrer" />
              </div>
              <p class="status-line">
                <strong class="${statusClass(openStatus.status)}">${escapeHtml(openStatus.label)}</strong>
                <span style="margin:0 0.45rem;">·</span>
                <span>${escapeHtml(openStatus.detail)}</span>
              </p>
              <h2 class="identity-title">${escapeHtml(website.storeName)}</h2>
              <p class="identity-address">${escapeHtml(fullAddress)}</p>
              <p class="identity-owner">Proprietor: <strong class="text-main">${escapeHtml(website.ownerName)}</strong></p>

              <div class="action-row">
                <button type="button" class="btn btn-primary" data-act="save-vcard">${UI_ICONS.userPlus} Save Contact</button>
                <button type="button" class="btn btn-outline" data-act="share">${UI_ICONS.share} Share Card</button>
                <button type="button" class="btn btn-outline" data-act="open-qr">${UI_ICONS.qr} QR Code</button>
                ${deferredInstallPrompt ? `<button type="button" class="btn btn-outline" data-act="install-pwa">${UI_ICONS.download} Install App</button>` : ''}
              </div>
            </div>
          </div>
        </section>

        <!-- 3. Contact & Social Media with Official Brand Icons -->
        <section id="contact-social" class="section">
          <div class="container">
            <div class="section-head-center">
              <h2 class="section-title">Contact &amp; Social Media</h2>
              <p class="section-desc">Connect with ${escapeHtml(website.storeName)} directly on phone, WhatsApp, email, maps, or our official social channels.</p>
            </div>
            <div class="social-grid">
              ${socialCards
                .map(
                  (item) => `
                  <a class="social-card" href="${escapeHtml(item.href)}" ${item.ext ? 'target="_blank" rel="noopener noreferrer"' : ''}>
                    <span class="social-icon-wrap">${item.icon}</span>
                    <div class="social-info">
                      <div class="social-label">${escapeHtml(item.label)}</div>
                      <div class="social-sub">${escapeHtml(item.sub)}</div>
                    </div>
                  </a>`
                )
                .join('')}
            </div>
          </div>
        </section>

        <!-- 4. Pharmacy Drug Licence Details -->
        <section id="licences" class="section section-surface">
          <div class="container">
            <div class="section-head">
              <h2 class="section-title">Pharmacy Drug Licence Details</h2>
              <p class="section-desc">Licence numbers and document previews uploaded by the pharmacy proprietor. Click any licence image to view full size.</p>
            </div>
            ${
              visibleLicences.length === 0
                ? `<p class="section-desc">No licence records published yet.</p>`
                : `<div class="licence-grid">
                    ${visibleLicences
                      .map((lic) => {
                        const statusLabel =
                          lic.verificationStatus === 'admin_verified'
                            ? 'Store Reviewed'
                            : lic.verificationStatus === 'renewal_due'
                              ? 'Renewal Due'
                              : 'Sample Placeholder';
                        return `
                          <article class="licence-card">
                            <button type="button" class="licence-img-btn" data-lightbox-url="${escapeHtml(lic.imageUrl || '')}" data-lightbox-title="${escapeHtml(`${lic.formNumber} — ${lic.licenceNumber}`)}" data-lightbox-desc="${escapeHtml(lic.licenceType)}">
                              ${lic.imageUrl ? `<img src="${escapeHtml(lic.imageUrl)}" alt="${escapeHtml(lic.formNumber)} licence preview" referrerpolicy="no-referrer" />` : `<div style="padding:2rem;color:var(--text-secondary);font-size:0.9rem;">Licence document preview</div>`}
                              ${lic.imageUrl ? `<span class="zoom-chip">${UI_ICONS.zoom} Zoom</span>` : ''}
                            </button>
                            <div class="licence-body">
                              <div>
                                <p class="licence-kicker">${escapeHtml(lic.formNumber)} · ${escapeHtml(statusLabel)}</p>
                                <h3 class="licence-type">${escapeHtml(lic.licenceType)}</h3>
                                <div class="licence-num-box">
                                  <div class="licence-num-label">Licence Number</div>
                                  <div class="licence-num-value">${escapeHtml(lic.licenceNumber)}</div>
                                </div>
                              </div>
                              <dl class="licence-dl">
                                <div class="dl-row"><dt>Holder:</dt><dd>${escapeHtml(lic.holderName || website.storeName)}</dd></div>
                                <div class="dl-row"><dt>Valid Till:</dt><dd class="font-mono">${escapeHtml(formatShortDate(lic.expiryDate))}</dd></div>
                                <div class="licence-authority">${escapeHtml(lic.issuingAuthority || '')}</div>
                              </dl>
                            </div>
                          </article>`;
                      })
                      .join('')}
                  </div>`
            }
            <p class="note-line">Note: Displaying licence details here is informational only and is not equivalent to official government verification.</p>
          </div>
        </section>

        <!-- 5. Registered Pharmacist -->
        <section class="section">
          <div class="container">
            <h2 class="section-title mb-4">Registered Pharmacist</h2>
            ${
              visiblePharmacists.length === 0
                ? `<p class="section-desc">No pharmacist profile published yet.</p>`
                : `<div class="pharmacist-grid">
                    ${visiblePharmacists
                      .map(
                        (ph) => `
                        <article class="pharmacist-card">
                          <img class="pharmacist-photo" src="${escapeHtml(ph.photoUrl || '')}" alt="${escapeHtml(ph.fullName)}" referrerpolicy="no-referrer" />
                          <div>
                            <p class="licence-kicker">${escapeHtml(ph.qualification || 'Registered Pharmacist')} · ${escapeHtml(ph.workingStatus || 'Active')}</p>
                            <h3 class="pharmacist-name">${escapeHtml(ph.fullName)}</h3>
                            <p class="pharmacist-reg">Reg. No: ${escapeHtml(ph.registrationNumber)}</p>
                            ${ph.registrationCouncil ? `<p class="section-desc" style="margin-top:0.2rem;font-size:0.9rem;">${escapeHtml(ph.registrationCouncil)}</p>` : ''}
                            ${ph.description ? `<p class="pharmacist-bio">${escapeHtml(ph.description)}</p>` : ''}
                          </div>
                        </article>`
                      )
                      .join('')}
                  </div>`
            }
          </div>
        </section>

        <!-- 6. Medicine Categories -->
        <section id="categories" class="section section-surface">
          <div class="container">
            <div class="section-head-split">
              <div>
                <h2 class="section-title">Medicine Categories</h2>
                <p class="section-desc">Tap any category to filter the medicine list below.</p>
              </div>
              <button type="button" class="link-btn" data-jump-cat="All">Show All Medicines →</button>
            </div>
            <div class="category-grid">
              ${visibleCategories
                .map((cat) => {
                  const count = normalizedMeds.filter((m) => m.category === cat.name).length;
                  return `
                    <button type="button" class="category-card" data-jump-cat="${escapeHtml(cat.name)}">
                      <div class="category-thumb">
                        ${cat.imageUrl ? `<img src="${escapeHtml(cat.imageUrl)}" alt="${escapeHtml(cat.name)}" referrerpolicy="no-referrer" />` : ''}
                      </div>
                      <div class="category-meta">
                        <h3>${escapeHtml(cat.name)}</h3>
                        <p>${count} item${count === 1 ? '' : 's'}</p>
                      </div>
                    </button>`;
                })
                .join('')}
            </div>
          </div>
        </section>

        <!-- 7. Products Category-Wise -->
        <section class="section">
          <div class="container">
            <div class="section-head">
              <h2 class="section-title">Products by Category</h2>
              <p class="section-desc">Popular items grouped category-wise for quick browsing.</p>
            </div>
            ${categoryGroups
              .map(
                ([catName, items]) => `
                <div class="cat-group">
                  <div class="cat-group-head">
                    <h3>${escapeHtml(catName)}</h3>
                    <button type="button" class="link-btn" data-jump-cat="${escapeHtml(catName)}">View all (${items.length})</button>
                  </div>
                  <div class="product-grid">
                    ${items
                      .slice(0, 4)
                      .map(
                        (med) => `
                        <article class="product-card">
                          <div>
                            <p class="product-mfg">${escapeHtml(med.manufacturer || '—')}${med.prescriptionRequired ? ' · Rx' : ''}</p>
                            <h4 class="product-name">${escapeHtml(med.medicineName)}</h4>
                            <p class="product-salt">${escapeHtml(med.composition || med.genericName || med.packSize || '')}</p>
                          </div>
                          <div class="product-foot">
                            <div>
                              <p class="${statusClass(med.availabilityStatus)}" style="font-size:0.86rem;font-weight:700;">${escapeHtml(med.availabilityStatus)}</p>
                              <p class="product-price">${med.mrp ? `₹${Number(med.mrp).toFixed(2)}` : 'Ask MRP'}</p>
                            </div>
                            <a class="ask-chip" href="https://wa.me/${escapeHtml(whatsappNum)}?text=${encodeURIComponent(`Hello, please confirm stock for ${med.medicineName}.`)}" target="_blank" rel="noopener noreferrer">
                              ${OFFICIAL_ICONS.whatsapp} Ask
                            </a>
                          </div>
                        </article>`
                      )
                      .join('')}
                  </div>
                </div>`
              )
              .join('')}
          </div>
        </section>

        <!-- 8. Complete Searchable Medicine List -->
        <section id="medicines" class="section section-surface">
          <div class="container">
            <div class="section-head-split" style="padding-bottom:1.25rem;border-bottom:1px solid var(--border-hairline);margin-bottom:0;">
              <div>
                <h2 class="section-title">Complete Medicine List</h2>
                <p class="section-desc">
                  Search any medicine, salt, or brand. Last reviewed:
                  <strong class="font-mono text-main">${escapeHtml(formatShortDate(stockMeta.lastStockUpdatedAt))}</strong>
                  · <strong class="font-mono" id="med-count">${normalizedMeds.length}</strong> items
                </p>
              </div>
              <div class="view-toggle">
                <button type="button" class="${dirState.view === 'table' ? 'active' : ''}" data-dir-view="table">${UI_ICONS.list} List</button>
                <button type="button" class="${dirState.view === 'cards' ? 'active' : ''}" data-dir-view="cards">${UI_ICONS.grid} Cards</button>
              </div>
            </div>

            <div class="dir-toolbar">
              <div class="search-wrap">
                ${UI_ICONS.search}
                <input type="text" class="input search-input" id="dir-search" placeholder="Search medicine name, generic salt, or company…" />
              </div>
              <div class="filter-grid">
                <select class="select" id="dir-cat" aria-label="Filter by category">
                  ${allCatOptions.map((c) => `<option value="${escapeHtml(c)}">${c === 'All' ? 'All Categories' : escapeHtml(c)}</option>`).join('')}
                </select>
                <select class="select" id="dir-status" aria-label="Filter by status">
                  <option value="All">All Stock Status</option>
                  <option value="Available">Available</option>
                  <option value="Limited Stock">Limited Stock</option>
                  <option value="Out of Stock">Out of Stock</option>
                </select>
                <select class="select" id="dir-form" aria-label="Filter by form">
                  ${allFormOptions.map((f) => `<option value="${escapeHtml(f)}">${f === 'All' ? 'All Dosage Forms' : escapeHtml(f)}</option>`).join('')}
                </select>
                <select class="select" id="dir-sort" aria-label="Sort medicines">
                  <option value="name_asc">Name: A to Z</option>
                  <option value="name_desc">Name: Z to A</option>
                  <option value="mrp_asc">MRP: Low to High</option>
                  <option value="mrp_desc">MRP: High to Low</option>
                </select>
              </div>
            </div>

            <div id="dir-results"></div>
            <div id="dir-pagination"></div>

            <div class="disclaimer-box">
              <span class="text-primary" style="flex-shrink:0;margin-top:2px;">${UI_ICONS.info}</span>
              <p>${escapeHtml(website.medicineDisclaimer)}</p>
            </div>
          </div>
        </section>

        <!-- Gallery -->
        ${
          visibleGallery.length > 0
            ? `<section class="section">
                <div class="container">
                  <h2 class="section-title mb-4">Store Gallery</h2>
                  <div class="gallery-grid">
                    ${visibleGallery
                      .map(
                        (img) => `
                        <button type="button" class="gallery-card" data-lightbox-url="${escapeHtml(img.imageUrl)}" data-lightbox-title="${escapeHtml(img.title)}" data-lightbox-desc="${escapeHtml(img.description || '')}">
                          <div class="thumb"><img src="${escapeHtml(img.imageUrl)}" alt="${escapeHtml(img.title)}" referrerpolicy="no-referrer" /></div>
                          <p>${escapeHtml(img.title)}</p>
                        </button>`
                      )
                      .join('')}
                  </div>
                </div>
              </section>`
            : ''
        }
      </main>

      <!-- 9. Footer (Zero Admin Links) -->
      <footer class="site-footer">
        <div class="container">
          <div class="footer-grid">
            <div>
              <div class="footer-brand">
                <img src="${escapeHtml(website.logoUrl)}" alt="${escapeHtml(website.storeName)}" referrerpolicy="no-referrer" />
                <h3 style="font-size:1.3rem;font-weight:800;">${escapeHtml(website.storeName)}</h3>
              </div>
              <p style="font-size:0.95rem;color:var(--text-secondary);line-height:1.6;">${escapeHtml(website.description)}</p>
              <div class="footer-socials">
                <a href="tel:${escapeHtml(phoneClean)}" aria-label="Call">${OFFICIAL_ICONS.phone}</a>
                <a href="https://wa.me/${escapeHtml(whatsappNum)}" target="_blank" rel="noopener noreferrer" aria-label="WhatsApp">${OFFICIAL_ICONS.whatsapp}</a>
                <a href="mailto:${escapeHtml(contact.email)}" aria-label="Email">${OFFICIAL_ICONS.gmail}</a>
                ${contact.instagramUrl ? `<a href="${escapeHtml(sanitizeUrl(contact.instagramUrl))}" target="_blank" rel="noopener noreferrer" aria-label="Instagram">${OFFICIAL_ICONS.instagram}</a>` : ''}
                ${contact.facebookUrl ? `<a href="${escapeHtml(sanitizeUrl(contact.facebookUrl))}" target="_blank" rel="noopener noreferrer" aria-label="Facebook">${OFFICIAL_ICONS.facebook}</a>` : ''}
                ${contact.youtubeUrl ? `<a href="${escapeHtml(sanitizeUrl(contact.youtubeUrl))}" target="_blank" rel="noopener noreferrer" aria-label="YouTube">${OFFICIAL_ICONS.youtube}</a>` : ''}
                ${contact.twitterUrl ? `<a href="${escapeHtml(sanitizeUrl(contact.twitterUrl))}" target="_blank" rel="noopener noreferrer" aria-label="X">${OFFICIAL_ICONS.twitter}</a>` : ''}
                <a href="${escapeHtml(sanitizeUrl(contact.googleMapsUrl))}" target="_blank" rel="noopener noreferrer" aria-label="Maps">${OFFICIAL_ICONS.maps}</a>
              </div>
            </div>

            <div>
              <h4 style="display:flex;align-items:center;gap:0.45rem;font-size:1rem;font-weight:800;">
                <span class="text-primary">${UI_ICONS.clock}</span> Opening Hours
              </h4>
              <dl class="hours-list">
                ${WEEK_ORDER.map((day) => {
                  const slot = workingHours.days?.[day];
                  const val = !workingHours.isConfigured || !slot ? 'Not set' : slot.closed ? 'Closed' : `${slot.open} – ${slot.close}`;
                  return `<div class="dl-row"><dt style="text-transform:capitalize;">${day}</dt><dd class="font-mono" style="color:var(--text-secondary);">${escapeHtml(val)}</dd></div>`;
                }).join('')}
              </dl>
            </div>

            <div style="display:flex;flex-direction:column;gap:0.65rem;font-size:0.95rem;">
              <h4 style="font-size:1rem;font-weight:800;margin-bottom:0.2rem;">Address &amp; Contact</h4>
              <p style="display:flex;gap:0.45rem;color:var(--text-secondary);"><span class="text-primary" style="flex-shrink:0;margin-top:2px;">${UI_ICONS.pin}</span><span>${escapeHtml(fullAddress)}</span></p>
              <p class="font-mono" style="font-weight:700;color:var(--text-main);">${escapeHtml(contact.phone)}</p>
              <p style="color:var(--text-secondary);word-break:break-all;">${escapeHtml(contact.email)}</p>
              <a href="${escapeHtml(sanitizeUrl(contact.googleMapsUrl))}" target="_blank" rel="noopener noreferrer" class="link-btn">Open Google Maps ↗</a>
            </div>
          </div>

          <div class="policy-grid">
            ${[
              { title: 'Prescription Policy', body: website.prescriptionDisclaimer },
              { title: 'Stock Disclaimer', body: website.medicineDisclaimer },
              { title: 'Privacy Policy', body: website.privacyPolicy },
              { title: 'Terms & Conditions', body: website.termsConditions },
            ]
              .map(
                (pol, idx) => `
                <div class="policy-item">
                  <button type="button" class="policy-toggle" data-policy="${idx}">
                    <span>${escapeHtml(pol.title)}</span><span>▾</span>
                  </button>
                  <div class="policy-body" id="policy-body-${idx}" hidden>${escapeHtml(pol.body)}</div>
                </div>`
              )
              .join('')}
          </div>

          <div class="footer-bottom">
            <p style="display:flex;align-items:center;gap:0.4rem;"><span class="text-primary">${UI_ICONS.shield}</span> © ${new Date().getFullYear()} ${escapeHtml(website.storeName)}. All rights reserved.</p>
            <span>${escapeHtml(website.city)}, ${escapeHtml(website.state)}</span>
          </div>
        </div>
      </footer>

      <nav class="mobile-nav no-print" aria-label="Mobile navigation">
        <a href="#top"><span class="text-primary">${UI_ICONS.home}</span>Home</a>
        <a href="#contact-social">${UI_ICONS.phone}Contact</a>
        <a href="#licences">${UI_ICONS.fileCheck}Licences</a>
        <a href="#medicines">${UI_ICONS.pill}Medicines</a>
      </nav>
    </div>
    <div id="public-modal-host"></div>
  `;

  const modalHost = root.querySelector('#public-modal-host');
  const closeModal = () => { modalHost.innerHTML = ''; };

  function openLightbox(url, title, desc) {
    if (!url) return;
    modalHost.innerHTML = `
      <div class="modal-backdrop" data-close-modal>
        <div class="lightbox-card" data-stop-prop>
          <div class="lightbox-media">
            <img src="${escapeHtml(url)}" alt="${escapeHtml(title)}" referrerpolicy="no-referrer" />
            <button type="button" class="lightbox-close" data-close-modal aria-label="Close">×</button>
          </div>
          <div style="padding:1rem 1.25rem;">
            <h4 style="font-size:1.1rem;font-weight:800;">${escapeHtml(title)}</h4>
            ${desc ? `<p class="section-desc" style="margin-top:0.25rem;font-size:0.9rem;">${escapeHtml(desc)}</p>` : ''}
          </div>
        </div>
      </div>`;
    bindModalClose();
  }

  function openMedicineModal(med) {
    modalHost.innerHTML = `
      <div class="modal-backdrop" data-close-modal>
        <div class="modal-card" data-stop-prop>
          <div class="modal-head">
            <div>
              <p class="font-mono" style="font-size:0.84rem;color:var(--text-secondary);">${escapeHtml(med.medicineId)} · ${escapeHtml(med.category || 'General')}</p>
              <h3 style="margin-top:0.25rem;font-size:1.4rem;font-weight:800;">${escapeHtml(med.medicineName)}</h3>
            </div>
            <button type="button" class="icon-close" data-close-modal aria-label="Close">${UI_ICONS.close}</button>
          </div>
          <dl class="detail-grid">
            <div><dt>Availability</dt><dd class="${statusClass(med.availabilityStatus)}">${escapeHtml(med.availabilityStatus)}</dd></div>
            <div><dt>Indicative MRP</dt><dd class="font-mono">${med.mrp ? `₹${Number(med.mrp).toFixed(2)}` : 'Confirm at counter'}</dd></div>
            <div class="col-span-2"><dt>Composition / Salt</dt><dd>${escapeHtml(med.composition || med.genericName || '—')}</dd></div>
            <div><dt>Manufacturer</dt><dd>${escapeHtml(med.manufacturer || '—')}</dd></div>
            <div><dt>Pack Size</dt><dd>${escapeHtml(med.packSize || med.stockUnit || '—')}</dd></div>
            ${stockMeta.showBatchPublicly && med.batchNumber ? `<div><dt>Batch No.</dt><dd class="font-mono">${escapeHtml(med.batchNumber)}</dd></div>` : ''}
            ${med.expiryDate ? `<div><dt>Expiry Date</dt><dd class="font-mono">${escapeHtml(formatShortDate(med.expiryDate))}</dd></div>` : ''}
          </dl>
          ${med.prescriptionRequired ? `<div class="rx-warning">Supplied strictly in-person against a valid prescription from a registered doctor.</div>` : ''}
          <div class="form-grid mt-4">
            <a href="tel:${escapeHtml(phoneClean)}" class="btn btn-primary">${UI_ICONS.phone} Call Store</a>
            <a href="https://wa.me/${escapeHtml(whatsappNum)}?text=${encodeURIComponent(`Hello, please confirm current stock for ${med.medicineName} (${med.medicineId}).`)}" target="_blank" rel="noopener noreferrer" class="btn btn-outline">
              <span style="width:18px;height:18px;display:inline-flex;">${OFFICIAL_ICONS.whatsapp}</span> WhatsApp Inquiry
            </a>
          </div>
        </div>
      </div>`;
    bindModalClose();
  }

  function openQrModal() {
    modalHost.innerHTML = `
      <div class="modal-backdrop" data-close-modal>
        <div class="modal-card" style="max-width:460px;" data-stop-prop>
          <div class="modal-head">
            <h3 style="font-size:1.2rem;font-weight:800;">Store QR Code</h3>
            <button type="button" class="icon-close" data-close-modal aria-label="Close">${UI_ICONS.close}</button>
          </div>
          <div id="qr-modal-content"></div>
        </div>
      </div>`;
    mountQrStandee(modalHost.querySelector('#qr-modal-content'), website, contact, true);
    bindModalClose();
  }

  function bindModalClose() {
    modalHost.querySelectorAll('[data-close-modal]').forEach((el) => el.addEventListener('click', closeModal));
    modalHost.querySelectorAll('[data-stop-prop]').forEach((el) => el.addEventListener('click', (e) => e.stopPropagation()));
  }

  function renderDirectory() {
    let list = normalizedMeds.filter((m) => {
      if (dirState.category !== 'All' && m.category !== dirState.category) return false;
      if (dirState.status !== 'All' && m.availabilityStatus !== dirState.status) return false;
      if (dirState.form !== 'All' && m.dosageForm !== dirState.form) return false;
      if (dirState.search) {
        const hay = [m.medicineName, m.brandName, m.genericName, m.composition, m.manufacturer].filter(Boolean).join(' ').toLowerCase();
        if (!hay.includes(dirState.search)) return false;
      }
      return true;
    });
    list = [...list].sort((a, b) => {
      if (dirState.sort === 'name_asc') return a.medicineName.localeCompare(b.medicineName);
      if (dirState.sort === 'name_desc') return b.medicineName.localeCompare(a.medicineName);
      if (dirState.sort === 'mrp_asc') return (a.mrp ?? 0) - (b.mrp ?? 0);
      return (b.mrp ?? 0) - (a.mrp ?? 0);
    });

    const totalPages = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
    if (dirState.page > totalPages) dirState.page = totalPages;
    const pageItems = list.slice((dirState.page - 1) * PAGE_SIZE, dirState.page * PAGE_SIZE);
    root.querySelector('#med-count').textContent = String(list.length);

    const resultsEl = root.querySelector('#dir-results');
    const pagEl = root.querySelector('#dir-pagination');

    if (pageItems.length === 0) {
      resultsEl.innerHTML = `
        <div class="empty-box">
          <h3 style="font-size:1.15rem;font-weight:800;">No matching medicines found</h3>
          <p class="section-desc" style="font-size:0.9rem;">Try clearing your filters or searching another name.</p>
          <button type="button" class="btn btn-primary btn-sm mt-3" id="dir-reset">Reset Filters</button>
        </div>`;
      resultsEl.querySelector('#dir-reset')?.addEventListener('click', () => {
        dirState.search = ''; dirState.category = 'All'; dirState.status = 'All'; dirState.form = 'All'; dirState.page = 1;
        root.querySelector('#dir-search').value = '';
        root.querySelector('#dir-cat').value = 'All';
        root.querySelector('#dir-status').value = 'All';
        root.querySelector('#dir-form').value = 'All';
        renderDirectory();
      });
      pagEl.innerHTML = '';
      return;
    }

    if (dirState.view === 'table') {
      resultsEl.innerHTML = `
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>Medicine Name</th>
                <th>Salt / Composition</th>
                <th>Pack</th>
                <th style="text-align:right;">MRP</th>
                <th>Status</th>
                <th style="text-align:right;">Inquiry</th>
              </tr>
            </thead>
            <tbody>
              ${pageItems
                .map(
                  (m) => `
                  <tr class="clickable" data-med-id="${escapeHtml(m.medicineId)}">
                    <td>
                      <div style="font-weight:700;color:var(--text-main);">${escapeHtml(m.medicineName)}</div>
                      <div style="font-size:0.84rem;">${escapeHtml(m.manufacturer || '—')}${m.prescriptionRequired ? ' · Rx Required' : ''}</div>
                    </td>
                    <td style="max-width:260px;">${escapeHtml(m.composition || m.genericName || '—')}</td>
                    <td style="white-space:nowrap;">${escapeHtml(m.packSize || m.stockUnit || '—')}</td>
                    <td class="font-mono" style="text-align:right;font-weight:700;color:var(--text-main);white-space:nowrap;">${m.mrp ? `₹${Number(m.mrp).toFixed(2)}` : '—'}</td>
                    <td class="${statusClass(m.availabilityStatus)}" style="font-weight:700;white-space:nowrap;">${escapeHtml(m.availabilityStatus)}</td>
                    <td style="text-align:right;white-space:nowrap;" data-stop-row>
                      <a class="ask-chip" href="https://wa.me/${escapeHtml(whatsappNum)}?text=${encodeURIComponent(`Hello, please confirm stock for ${m.medicineName}.`)}" target="_blank" rel="noopener noreferrer">
                        ${OFFICIAL_ICONS.whatsapp} Ask
                      </a>
                    </td>
                  </tr>`
                )
                .join('')}
            </tbody>
          </table>
        </div>`;
    } else {
      resultsEl.innerHTML = `
        <div class="product-grid mt-4">
          ${pageItems
            .map(
              (m) => `
              <article class="product-card product-card-clickable" data-med-id="${escapeHtml(m.medicineId)}">
                <div>
                  <p class="product-mfg">${escapeHtml(m.category || 'General')} · ${escapeHtml(m.dosageForm || 'Product')}${m.prescriptionRequired ? ' · Rx' : ''}</p>
                  <h3 class="product-name">${escapeHtml(m.medicineName)}</h3>
                  <p class="product-salt">${escapeHtml(m.composition || m.genericName || '—')}</p>
                </div>
                <div class="product-foot">
                  <div>
                    <p class="${statusClass(m.availabilityStatus)}" style="font-size:0.86rem;font-weight:700;">${escapeHtml(m.availabilityStatus)}</p>
                    <p style="font-size:0.82rem;color:var(--text-secondary);">${escapeHtml(m.packSize || '')}</p>
                  </div>
                  <p class="product-price">${m.mrp ? `₹${Number(m.mrp).toFixed(2)}` : '—'}</p>
                </div>
              </article>`
            )
            .join('')}
        </div>`;
    }

    resultsEl.querySelectorAll('[data-stop-row]').forEach((el) => el.addEventListener('click', (e) => e.stopPropagation()));
    resultsEl.querySelectorAll('[data-med-id]').forEach((el) => {
      el.addEventListener('click', () => {
        const med = normalizedMeds.find((x) => x.medicineId === el.getAttribute('data-med-id'));
        if (med) openMedicineModal(med);
      });
    });

    pagEl.innerHTML =
      totalPages > 1
        ? `<div class="pagination">
            <span class="font-mono">Page ${dirState.page} of ${totalPages}</span>
            <div class="gap-2">
              <button type="button" class="btn btn-outline btn-sm" id="pg-prev" ${dirState.page <= 1 ? 'disabled' : ''}>← Prev</button>
              <button type="button" class="btn btn-outline btn-sm" id="pg-next" ${dirState.page >= totalPages ? 'disabled' : ''}>Next →</button>
            </div>
          </div>`
        : '';
    pagEl.querySelector('#pg-prev')?.addEventListener('click', () => { dirState.page -= 1; renderDirectory(); });
    pagEl.querySelector('#pg-next')?.addEventListener('click', () => { dirState.page += 1; renderDirectory(); });
  }

  // Bind events
  root.querySelector('[data-act="save-vcard"]')?.addEventListener('click', () => {
    downloadVCard(website, contact);
    showToast('success', 'Contact card (.vcf) downloaded.');
  });
  root.querySelector('[data-act="share"]')?.addEventListener('click', async () => {
    const shareUrl = contact.websiteUrl || window.location.href;
    if (navigator.share) {
      try {
        await navigator.share({ title: website.storeName, text: `${website.storeName} — ${website.tagline}`, url: shareUrl });
        return;
      } catch { /* cancelled */ }
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      showToast('success', 'Pharmacy link copied to clipboard.');
    } catch {
      showToast('info', shareUrl);
    }
  });
  root.querySelector('[data-act="open-qr"]')?.addEventListener('click', openQrModal);
  root.querySelector('[data-act="install-pwa"]')?.addEventListener('click', async () => {
    if (!deferredInstallPrompt) return;
    deferredInstallPrompt.prompt();
    await deferredInstallPrompt.userChoice;
    onClearInstallPrompt();
  });

  root.querySelectorAll('[data-lightbox-url]').forEach((btn) => {
    btn.addEventListener('click', () =>
      openLightbox(btn.getAttribute('data-lightbox-url'), btn.getAttribute('data-lightbox-title'), btn.getAttribute('data-lightbox-desc'))
    );
  });

  root.querySelectorAll('[data-policy]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = root.querySelector(`#policy-body-${btn.getAttribute('data-policy')}`);
      if (target) target.hidden = !target.hidden;
    });
  });

  root.querySelectorAll('[data-jump-cat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      dirState.category = btn.getAttribute('data-jump-cat');
      dirState.page = 1;
      root.querySelector('#dir-cat').value = dirState.category;
      renderDirectory();
      root.querySelector('#medicines')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  });

  root.querySelectorAll('[data-dir-view]').forEach((btn) => {
    btn.addEventListener('click', () => {
      dirState.view = btn.getAttribute('data-dir-view');
      root.querySelectorAll('[data-dir-view]').forEach((b) => b.classList.toggle('active', b === btn));
      renderDirectory();
    });
  });

  let searchTimer;
  root.querySelector('#dir-search')?.addEventListener('input', (e) => {
    window.clearTimeout(searchTimer);
    searchTimer = window.setTimeout(() => {
      dirState.search = e.target.value.trim().toLowerCase();
      dirState.page = 1;
      renderDirectory();
    }, 200);
  });
  root.querySelector('#dir-cat')?.addEventListener('change', (e) => { dirState.category = e.target.value; dirState.page = 1; renderDirectory(); });
  root.querySelector('#dir-status')?.addEventListener('change', (e) => { dirState.status = e.target.value; dirState.page = 1; renderDirectory(); });
  root.querySelector('#dir-form')?.addEventListener('change', (e) => { dirState.form = e.target.value; dirState.page = 1; renderDirectory(); });
  root.querySelector('#dir-sort')?.addEventListener('change', (e) => { dirState.sort = e.target.value; renderDirectory(); });

  renderDirectory();
}
