import React, { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { jsPDF } from 'jspdf';
import { Copy, Download, FileText, Printer, Check } from 'lucide-react';
import { ContactSettings, WebsiteSettings } from '../../types/pharmacy';

interface QRStandeeStudioProps {
  website: WebsiteSettings;
  contact: ContactSettings;
  compact?: boolean;
}

export const QRStandeeStudio: React.FC<QRStandeeStudioProps> = ({
  website,
  contact,
  compact = false,
}) => {
  const permanentUrl = contact.websiteUrl || (typeof window !== 'undefined' ? window.location.origin : '');
  const [fgColor, setFgColor] = useState('#1565C0');
  const [bgColor, setBgColor] = useState('#FFFFFF');
  const [includeLogo, setIncludeLogo] = useState(true);
  const [copied, setCopied] = useState(false);
  const [svgMarkup, setSvgMarkup] = useState('');
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    let active = true;
    const render = async () => {
      if (!canvasRef.current || !permanentUrl) return;
      try {
        await QRCode.toCanvas(canvasRef.current, permanentUrl, {
          width: 320,
          margin: 2,
          color: { dark: fgColor, light: bgColor },
          errorCorrectionLevel: 'H',
        });

        if (includeLogo && website.logoUrl) {
          const ctx = canvasRef.current.getContext('2d');
          if (ctx) {
            const img = new Image();
            img.crossOrigin = 'anonymous';
            img.onload = () => {
              if (!active) return;
              const logoSize = 62;
              const x = (320 - logoSize) / 2;
              const y = (320 - logoSize) / 2;
              ctx.fillStyle = '#FFFFFF';
              ctx.fillRect(x - 6, y - 6, logoSize + 12, logoSize + 12);
              ctx.drawImage(img, x, y, logoSize, logoSize);
            };
            img.src = website.logoUrl;
          }
        }

        const svg = await QRCode.toString(permanentUrl, {
          type: 'svg',
          width: 320,
          margin: 2,
          color: { dark: fgColor, light: bgColor },
          errorCorrectionLevel: 'H',
        });
        if (active) setSvgMarkup(svg);
      } catch (err) {
        console.error('QR generation failed:', err);
      }
    };
    render();
    return () => {
      active = false;
    };
  }, [permanentUrl, fgColor, bgColor, includeLogo, website.logoUrl]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(permanentUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const downloadPng = () => {
    if (!canvasRef.current) return;
    const url = canvasRef.current.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `${website.storeName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-qr.png`;
    a.click();
  };

  const downloadSvg = () => {
    if (!svgMarkup) return;
    const blob = new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${website.storeName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-qr.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const downloadStandeePdf = () => {
    if (!canvasRef.current) return;
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a5' });
    const w = doc.internal.pageSize.getWidth();
    const h = doc.internal.pageSize.getHeight();

    // Header band
    doc.setFillColor(21, 101, 192);
    doc.rect(0, 0, w, 40, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(18);
    doc.setFont('helvetica', 'bold');
    doc.text(website.storeName, w / 2, 20, { align: 'center', maxWidth: w - 20 });
    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.text(`${website.city}, ${website.state}`, w / 2, 30, { align: 'center' });

    // QR frame
    const qrData = canvasRef.current.toDataURL('image/png');
    doc.setDrawColor(220, 230, 244);
    doc.roundedRect(w / 2 - 44, 52, 88, 88, 6, 6);
    doc.addImage(qrData, 'PNG', w / 2 - 40, 56, 80, 80);

    // Caption
    doc.setTextColor(23, 43, 77);
    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.text('Scan to View Pharmacy Details', w / 2, 155, { align: 'center' });
    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(100, 116, 139);
    doc.text('& Medicine Availability', w / 2, 162, { align: 'center' });

    doc.setFontSize(8.5);
    doc.setTextColor(21, 101, 192);
    doc.text(permanentUrl, w / 2, 174, { align: 'center', maxWidth: w - 20 });

    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);
    doc.text(`Phone: ${contact.phone}`, w / 2, h - 18, { align: 'center' });
    doc.text(`${website.address}, ${website.pinCode}`, w / 2, h - 12, { align: 'center', maxWidth: w - 18 });

    doc.save(`${website.storeName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-standee-a5.pdf`);
  };

  return (
    <div className={compact ? 'space-y-4' : 'grid grid-cols-1 lg:grid-cols-2 gap-6 items-start'}>
      {/* Left: Controls */}
      <div className="space-y-4">
        <div className="rounded-[var(--radius-card)] bg-[var(--bg-card)] border border-[var(--border-hairline)] p-5 space-y-4">
          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
              Permanent Digital V-Card URL
            </label>
            <div className="flex items-center gap-2">
              <input
                type="text"
                readOnly
                value={permanentUrl}
                className="flex-1 px-3 py-2 text-xs font-mono-data rounded-lg bg-[var(--bg-subtle)] border border-[var(--border-hairline)] text-[var(--text-main)]"
              />
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-main)] hover:bg-[var(--bg-subtle)] cursor-pointer shrink-0"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Copied' : 'Copy'}
              </button>
            </div>
          </div>

          {!compact && (
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                  QR Foreground Color
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={fgColor}
                    onChange={(e) => setFgColor(e.target.value)}
                    className="w-9 h-9 rounded cursor-pointer border border-[var(--border-hairline)]"
                  />
                  <span className="text-xs font-mono-data text-[var(--text-main)]">{fgColor}</span>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                  Background Color
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={bgColor}
                    onChange={(e) => setBgColor(e.target.value)}
                    className="w-9 h-9 rounded cursor-pointer border border-[var(--border-hairline)]"
                  />
                  <span className="text-xs font-mono-data text-[var(--text-main)]">{bgColor}</span>
                </div>
              </div>
            </div>
          )}

          <label className="flex items-center gap-2.5 text-sm text-[var(--text-main)] cursor-pointer">
            <input
              type="checkbox"
              checked={includeLogo}
              onChange={(e) => setIncludeLogo(e.target.checked)}
              className="rounded border-[var(--border-hairline)]"
            />
            Show store logo in QR center
          </label>

          <div className="grid grid-cols-2 gap-2.5 pt-2">
            <button
              type="button"
              onClick={downloadPng}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium rounded-[var(--radius-btn)] bg-[var(--color-primary)] text-white hover:opacity-90 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Download PNG
            </button>
            <button
              type="button"
              onClick={downloadSvg}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium rounded-[var(--radius-btn)] border border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-main)] hover:bg-[var(--bg-subtle)] cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Download SVG
            </button>
            <button
              type="button"
              onClick={downloadStandeePdf}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium rounded-[var(--radius-btn)] border border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-main)] hover:bg-[var(--bg-subtle)] cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" />
              Standee PDF (A5)
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium rounded-[var(--radius-btn)] border border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-main)] hover:bg-[var(--bg-subtle)] cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              Print Standee
            </button>
          </div>
        </div>
      </div>

      {/* Right: Printable QR Standee Preview */}
      <div className="rounded-2xl overflow-hidden border border-[var(--border-hairline)] bg-white text-[#172B4D] shadow-card-soft max-w-sm mx-auto w-full">
        <div className="bg-[#1565C0] text-white px-6 py-5 text-center">
          {website.logoUrl && (
            <img
              src={website.logoUrl}
              alt={website.storeName}
              referrerPolicy="no-referrer"
              className="w-12 h-12 rounded-xl bg-white p-1 mx-auto mb-2.5 object-contain"
            />
          )}
          <h3 className="font-display text-lg font-bold leading-tight">{website.storeName}</h3>
          <p className="text-xs text-white/85 mt-1">
            {website.city}, {website.state}
          </p>
        </div>
        <div className="p-6 text-center space-y-4">
          <div className="inline-flex p-3 rounded-2xl border border-[#DCE6F4] bg-white">
            <canvas ref={canvasRef} className="w-48 h-48 block" />
          </div>
          <div>
            <p className="font-display text-sm font-semibold text-[#172B4D]">
              Scan to View Pharmacy Details &amp; Medicine Availability
            </p>
            <p className="mt-1.5 text-[11px] font-mono-data text-[#1565C0] break-all">
              {permanentUrl}
            </p>
          </div>
          <div className="pt-3 border-t border-[#DCE6F4] text-[11px] text-[#64748B]">
            <p>{contact.phone}</p>
            <p className="mt-0.5">{website.address}, {website.pinCode}</p>
          </div>
        </div>
      </div>
    </div>
  );
};
