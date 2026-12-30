export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function sanitizeUrl(url) {
  if (!url) return '#';
  const trimmed = String(url).trim();
  if (trimmed.startsWith('#') || trimmed.startsWith('/')) return trimmed;
  if (/^(https?:|tel:|mailto:)/i.test(trimmed)) return trimmed;
  return '#';
}

export function generateId(prefix = 'rec') {
  const clean = String(prefix).replace(/[^a-zA-Z0-9]/g, '').toLowerCase() || 'rec';
  const rand = Math.random().toString(36).slice(2, 8);
  return `${clean}-${Date.now().toString(36)}-${rand}`;
}

export function isExpiredDate(expiryDate) {
  if (!expiryDate) return false;
  const parsed = new Date(expiryDate);
  if (Number.isNaN(parsed.getTime())) return false;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return parsed < today;
}

export function computeStockStatus(quantity, lowStockThreshold, expiryDate) {
  if (isExpiredDate(expiryDate)) return 'Expired';
  if (Number(quantity) <= 0) return 'Out of Stock';
  if (Number(quantity) <= Number(lowStockThreshold)) return 'Limited Stock';
  return 'Available';
}

export function formatShortDate(iso) {
  if (!iso) return 'Not set';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function formatDateTime(iso) {
  if (!iso) return 'Never';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function computeStoreOpenStatus(hours) {
  if (!hours || !hours.isConfigured || !hours.days) {
    return { status: 'unconfigured', label: 'Hours Not Set', detail: 'Contact store directly for today’s timings' };
  }
  if (hours.isTemporarilyClosed) {
    return { status: 'closed', label: 'Temporarily Closed', detail: hours.holidayNotice || 'Closed until further notice' };
  }
  try {
    const tz = hours.timezone || 'Asia/Kolkata';
    const now = new Date();
    const dayStr = new Intl.DateTimeFormat('en-US', { weekday: 'long', timeZone: tz }).format(now).toLowerCase();
    const parts = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: tz }).formatToParts(now);
    const hh = Number(parts.find((p) => p.type === 'hour')?.value ?? '0');
    const mm = Number(parts.find((p) => p.type === 'minute')?.value ?? '0');
    const curMin = hh * 60 + mm;
    const toMin = (t) => {
      if (!t || !t.includes(':')) return -1;
      const [h, m] = t.split(':').map(Number);
      return h * 60 + m;
    };
    const today = hours.days[dayStr];
    if (!today || today.closed) {
      return { status: 'closed', label: 'Closed Today', detail: hours.holidayNotice || 'Weekly off' };
    }
    const openMin = toMin(today.open);
    const closeMin = toMin(today.close);
    const bStart = toMin(today.breakStart);
    const bEnd = toMin(today.breakEnd);
    if (openMin < 0 || closeMin < 0) {
      return { status: 'unconfigured', label: 'Hours Not Set', detail: 'Verify timings by phone' };
    }
    if (bStart >= 0 && bEnd > bStart && curMin >= bStart && curMin < bEnd) {
      return { status: 'break', label: 'Afternoon Break', detail: `Reopens at ${today.breakEnd}` };
    }
    if (curMin >= openMin && curMin < closeMin) {
      return { status: 'open', label: 'Open Now', detail: `Closes at ${today.close}` };
    }
    return {
      status: 'closed',
      label: 'Closed Now',
      detail: curMin < openMin ? `Opens at ${today.open}` : `Opens next business day (${today.open})`,
    };
  } catch {
    return { status: 'unconfigured', label: 'Check Timings', detail: 'Call pharmacy to confirm hours' };
  }
}

export function buildVCardContent(website, contact) {
  const esc = (s) => String(s || '').replace(/[\r\n]+/g, ' ').replace(/;/g, '\\;').replace(/,/g, '\\,');
  const fullAddr = `${website.address}, ${website.city}, ${website.district}, ${website.state} ${website.pinCode}, India`;
  return [
    'BEGIN:VCARD',
    'VERSION:3.0',
    `FN:${esc(website.storeName)}`,
    `ORG:${esc(website.storeName)}`,
    `TITLE:${esc(website.tagline)}`,
    `TEL;TYPE=WORK,VOICE:${String(contact.phone || '').replace(/\s+/g, '')}`,
    `TEL;TYPE=CELL,WHATSAPP:+${String(contact.whatsapp || '').replace(/[^0-9]/g, '')}`,
    `EMAIL;TYPE=WORK:${esc(contact.email)}`,
    `ADR;TYPE=WORK:;;${esc(website.address)};${esc(website.city)};${esc(website.state)};${esc(website.pinCode)};India`,
    `URL:${contact.websiteUrl || window.location.origin}`,
    `NOTE:${esc(`${website.tagline} — ${fullAddr}`)}`,
    'END:VCARD',
  ].join('\r\n');
}

export function downloadVCard(website, contact) {
  const content = buildVCardContent(website, contact);
  const blob = new Blob([content], { type: 'text/vcard;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${String(website.storeName || 'pharmacy').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.vcf`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function computeMedicineHash(m) {
  const payload = [
    m.medicineId || '', m.medicineName || '', m.brandName || '', m.genericName || '',
    m.composition || '', m.manufacturer || '', m.category || '', m.strength || '',
    m.dosageForm || '', m.packSize || '', String(m.availableQuantity ?? 0),
    m.stockUnit || '', m.availabilityStatus || '', String(m.mrp ?? 0),
    m.batchNumber || '', m.expiryDate || '', String(m.ptr ?? 0), String(m.ptc ?? 0),
    String(m.publicVisibility ?? true),
  ].join('|');
  let hash = 0x811c9dc5;
  for (let i = 0; i < payload.length; i += 1) {
    hash ^= payload.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

export function downloadCsv(filename, headers, rows) {
  const escCell = (val) => {
    const str = String(val ?? '');
    if (str.includes('"') || str.includes(',') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csv = [headers.map(escCell).join(','), ...rows.map((r) => r.map(escCell).join(','))].join('\r\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function showToast(type, text) {
  let host = document.getElementById('toast-container');
  if (!host) {
    host = document.createElement('div');
    host.id = 'toast-container';
    host.className = 'toast-container';
    document.body.appendChild(host);
  }
  const el = document.createElement('div');
  el.className = `toast toast-${type || 'info'}`;
  const span = document.createElement('span');
  span.textContent = text;
  const close = document.createElement('button');
  close.type = 'button';
  close.textContent = '×';
  close.style.cssText = 'background:none;border:0;color:#fff;font-size:1.2rem;cursor:pointer;padding:0 4px;';
  close.onclick = () => el.remove();
  el.append(span, close);
  host.appendChild(el);
  window.setTimeout(() => el.remove(), 4500);
}
