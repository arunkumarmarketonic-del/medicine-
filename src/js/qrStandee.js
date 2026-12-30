import QRCode from 'qrcode';
import { jsPDF } from 'jspdf';
import { escapeHtml, showToast } from './helpers.js';

export function mountQrStandee(container, website, contact, compact = false) {
  const permanentUrl = contact.websiteUrl || window.location.origin;
  let fgColor = '#1565C0';
  let bgColor = '#FFFFFF';
  let includeLogo = true;
  let svgMarkup = '';

  container.innerHTML = `
    <div class="${compact ? '' : 'qr-grid'}">
      <div class="card" style="${compact ? 'margin-bottom:1rem;' : ''}">
        <div class="field mb-3">
          <label>Permanent Digital V-Card URL</label>
          <div style="display:flex;gap:0.5rem;">
            <input type="text" class="input font-mono" readonly value="${escapeHtml(permanentUrl)}" />
            <button type="button" class="btn btn-outline btn-sm" data-qr="copy">Copy</button>
          </div>
        </div>
        ${compact ? '' : `
          <div class="form-grid mb-3">
            <div class="field">
              <label>QR Color</label>
              <input type="color" value="${fgColor}" data-qr="fg" style="width:48px;height:38px;cursor:pointer;" />
            </div>
            <div class="field">
              <label>Background</label>
              <input type="color" value="${bgColor}" data-qr="bg" style="width:48px;height:38px;cursor:pointer;" />
            </div>
          </div>
        `}
        <label style="display:flex;align-items:center;gap:0.5rem;font-size:0.9rem;margin-bottom:1rem;cursor:pointer;">
          <input type="checkbox" checked data-qr="logo" />
          Show store logo in QR center
        </label>
        <div class="form-grid">
          <button type="button" class="btn btn-primary btn-sm" data-qr="png">Download PNG</button>
          <button type="button" class="btn btn-outline btn-sm" data-qr="svg">Download SVG</button>
          <button type="button" class="btn btn-outline btn-sm" data-qr="pdf">Standee PDF (A5)</button>
          <button type="button" class="btn btn-outline btn-sm" data-qr="print">Print Standee</button>
        </div>
      </div>

      <div class="standee-card">
        <div class="standee-head">
          ${website.logoUrl ? `<img src="${escapeHtml(website.logoUrl)}" alt="${escapeHtml(website.storeName)}" referrerpolicy="no-referrer" />` : ''}
          <h3 style="color:#fff;font-size:1.15rem;font-weight:800;">${escapeHtml(website.storeName)}</h3>
          <p style="color:#E2E8F0;font-size:0.82rem;margin-top:2px;">${escapeHtml(website.city)}, ${escapeHtml(website.state)}</p>
        </div>
        <div class="standee-body">
          <div class="standee-frame"><canvas data-qr="canvas"></canvas></div>
          <p style="margin-top:0.85rem;font-weight:700;font-size:0.92rem;color:#0B1220;">
            Scan to View Pharmacy Details &amp; Medicine Availability
          </p>
          <p class="font-mono" style="margin-top:0.35rem;font-size:0.75rem;color:#1565C0;word-break:break-all;">
            ${escapeHtml(permanentUrl)}
          </p>
          <div style="margin-top:0.85rem;padding-top:0.65rem;border-top:1px solid #DCE6F4;font-size:0.78rem;color:#475569;">
            <p>${escapeHtml(contact.phone)}</p>
            <p>${escapeHtml(website.address)}, ${escapeHtml(website.pinCode)}</p>
          </div>
        </div>
      </div>
    </div>
  `;

  const canvas = container.querySelector('[data-qr="canvas"]');
  async function renderQr() {
    if (!canvas) return;
    await QRCode.toCanvas(canvas, permanentUrl, {
      width: 320,
      margin: 2,
      color: { dark: fgColor, light: bgColor },
      errorCorrectionLevel: 'H',
    });
    if (includeLogo && website.logoUrl) {
      const ctx = canvas.getContext('2d');
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        const size = 62;
        const pos = (320 - size) / 2;
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(pos - 6, pos - 6, size + 12, size + 12);
        ctx.drawImage(img, pos, pos, size, size);
      };
      img.src = website.logoUrl;
    }
    svgMarkup = await QRCode.toString(permanentUrl, {
      type: 'svg',
      width: 320,
      margin: 2,
      color: { dark: fgColor, light: bgColor },
      errorCorrectionLevel: 'H',
    });
  }
  renderQr().catch((err) => console.error('QR error:', err));

  container.querySelector('[data-qr="fg"]')?.addEventListener('input', (e) => { fgColor = e.target.value; renderQr(); });
  container.querySelector('[data-qr="bg"]')?.addEventListener('input', (e) => { bgColor = e.target.value; renderQr(); });
  container.querySelector('[data-qr="logo"]')?.addEventListener('change', (e) => { includeLogo = e.target.checked; renderQr(); });
  container.querySelector('[data-qr="copy"]')?.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(permanentUrl);
      showToast('success', 'Pharmacy link copied.');
    } catch {
      showToast('info', permanentUrl);
    }
  });
  container.querySelector('[data-qr="png"]')?.addEventListener('click', () => {
    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/png');
    a.download = `${String(website.storeName || 'pharmacy').toLowerCase().replace(/[^a-z0-9]+/g, '-')}-qr.png`;
    a.click();
  });
  container.querySelector('[data-qr="svg"]')?.addEventListener('click', () => {
    if (!svgMarkup) return;
    const blob = new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${String(website.storeName || 'pharmacy').toLowerCase().replace(/[^a-z0-9]+/g, '-')}-qr.svg`;
    a.click();
    URL.revokeObjectURL(url);
  });
  container.querySelector('[data-qr="pdf"]')?.addEventListener('click', () => {
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a5' });
    const w = doc.internal.pageSize.getWidth();
    const h = doc.internal.pageSize.getHeight();
    doc.setFillColor(21, 101, 192);
    doc.rect(0, 0, w, 40, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(18);
    doc.setFont('helvetica', 'bold');
    doc.text(website.storeName, w / 2, 20, { align: 'center', maxWidth: w - 20 });
    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.text(`${website.city}, ${website.state}`, w / 2, 30, { align: 'center' });
    doc.setDrawColor(220, 230, 244);
    doc.roundedRect(w / 2 - 44, 52, 88, 88, 6, 6);
    doc.addImage(canvas.toDataURL('image/png'), 'PNG', w / 2 - 40, 56, 80, 80);
    doc.setTextColor(15, 23, 42);
    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.text('Scan to View Pharmacy Details', w / 2, 155, { align: 'center' });
    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.text('& Medicine Availability', w / 2, 162, { align: 'center' });
    doc.setFontSize(8.5);
    doc.setTextColor(21, 101, 192);
    doc.text(permanentUrl, w / 2, 174, { align: 'center', maxWidth: w - 20 });
    doc.setTextColor(51, 65, 85);
    doc.text(`Phone: ${contact.phone}`, w / 2, h - 18, { align: 'center' });
    doc.text(`${website.address}, ${website.pinCode}`, w / 2, h - 12, { align: 'center', maxWidth: w - 18 });
    doc.save(`${String(website.storeName || 'pharmacy').toLowerCase().replace(/[^a-z0-9]+/g, '-')}-standee-a5.pdf`);
  });
  container.querySelector('[data-qr="print"]')?.addEventListener('click', () => window.print());
}
