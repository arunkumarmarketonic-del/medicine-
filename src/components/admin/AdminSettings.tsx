import React, { useState } from 'react';
import { Upload, Save } from 'lucide-react';
import {
  ActivityLog,
  BrandingSettings,
  ContactSettings,
  PwaSettings,
  SeoSettings,
  StoreBundle,
  WebsiteSettings,
  WeekdayKey,
  WorkingHoursSettings,
} from '../../types/pharmacy';
import { saveSettingDoc, uploadFileToStorage } from '../../services/firestoreService';
import { formatDateTime } from '../../utils/helpers';

interface AdminSettingsProps {
  mode: 'profile' | 'contact' | 'hours' | 'branding' | 'seo' | 'pwa' | 'logs';
  bundle: StoreBundle;
  activities: ActivityLog[];
  onRefresh: () => Promise<void>;
  onNotify: (type: 'success' | 'error' | 'warning' | 'info', text: string) => void;
}

const DAYS: WeekdayKey[] = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];

export const AdminSettings: React.FC<AdminSettingsProps> = ({
  mode,
  bundle,
  activities,
  onRefresh,
  onNotify,
}) => {
  const [busy, setBusy] = useState(false);
  const [website, setWebsite] = useState<WebsiteSettings>(bundle.website);
  const [contact, setContact] = useState<ContactSettings>(bundle.contact);
  const [hours, setHours] = useState<WorkingHoursSettings>(bundle.workingHours);
  const [branding, setBranding] = useState<BrandingSettings>(bundle.branding);
  const [seo, setSeo] = useState<SeoSettings>(bundle.seo);
  const [pwa, setPwa] = useState<PwaSettings>(bundle.pwa);

  const saveDoc = async (key: string, data: Record<string, unknown>, label: string) => {
    setBusy(true);
    try {
      await saveSettingDoc(key, data, label);
      await onRefresh();
      onNotify('success', `${label} saved and published.`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleImageUpload = async (file: File | undefined, field: 'logoUrl' | 'coverImageUrl') => {
    if (!file) return;
    setBusy(true);
    try {
      const url = await uploadFileToStorage(file, 'branding');
      setWebsite((prev) => ({ ...prev, [field]: url }));
      onNotify('success', 'Image uploaded. Click Save Profile to publish.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setBusy(false);
    }
  };

  const inputCls = 'w-full px-3 py-2 text-sm rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-main)]';
  const labelCls = 'block text-xs font-medium text-[var(--text-secondary)] mb-1';

  if (mode === 'logs') {
    return (
      <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-hairline)] p-5">
        <h3 className="font-display text-base font-semibold text-[var(--text-main)] mb-4">Admin Activity Audit Logs</h3>
        {activities.length === 0 ? (
          <p className="text-sm text-[var(--text-secondary)]">No activities logged yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="text-[var(--text-secondary)] border-b border-[var(--border-hairline)]">
                <tr>
                  <th className="py-2 pr-4">Activity</th>
                  <th className="py-2 pr-4">Module</th>
                  <th className="py-2 pr-4">Status</th>
                  <th className="py-2">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)]">
                {activities.map((a) => (
                  <tr key={a.activityId}>
                    <td className="py-2.5 pr-4 font-medium text-[var(--text-main)]">{a.action}</td>
                    <td className="py-2.5 pr-4 text-[var(--text-secondary)]">{a.module}</td>
                    <td className="py-2.5 pr-4 capitalize">{a.status}</td>
                    <td className="py-2.5 font-mono-data text-[var(--text-secondary)]">{formatDateTime(a.timestamp)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    );
  }

  if (mode === 'profile') {
    return (
      <form
        onSubmit={(e) => {
          e.preventDefault();
          saveDoc('website', website as unknown as Record<string, unknown>, 'Store Profile');
        }}
        className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-hairline)] p-6 space-y-5"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div><label className={labelCls}>Store Name</label><input required value={website.storeName} onChange={(e) => setWebsite({ ...website, storeName: e.target.value })} className={inputCls} /></div>
          <div><label className={labelCls}>Owner / Proprietor Name</label><input value={website.ownerName} onChange={(e) => setWebsite({ ...website, ownerName: e.target.value })} className={inputCls} /></div>
          <div className="sm:col-span-2"><label className={labelCls}>Tagline</label><input required value={website.tagline} onChange={(e) => setWebsite({ ...website, tagline: e.target.value })} className={inputCls} /></div>
          <div className="sm:col-span-2"><label className={labelCls}>Store Description</label><textarea rows={3} value={website.description} onChange={(e) => setWebsite({ ...website, description: e.target.value })} className={inputCls} /></div>
          <div className="sm:col-span-2"><label className={labelCls}>Complete Address</label><input required value={website.address} onChange={(e) => setWebsite({ ...website, address: e.target.value })} className={inputCls} /></div>
          <div><label className={labelCls}>City</label><input value={website.city} onChange={(e) => setWebsite({ ...website, city: e.target.value })} className={inputCls} /></div>
          <div><label className={labelCls}>District</label><input value={website.district} onChange={(e) => setWebsite({ ...website, district: e.target.value })} className={inputCls} /></div>
          <div><label className={labelCls}>State</label><input value={website.state} onChange={(e) => setWebsite({ ...website, state: e.target.value })} className={inputCls} /></div>
          <div><label className={labelCls}>PIN Code</label><input value={website.pinCode} onChange={(e) => setWebsite({ ...website, pinCode: e.target.value })} className={inputCls} /></div>
          <div><label className={labelCls}>Establishment Year</label><input value={website.establishmentYear} onChange={(e) => setWebsite({ ...website, establishmentYear: e.target.value })} className={inputCls} /></div>
          <div>
            <label className={labelCls}>Store Logo</label>
            <label className="inline-flex items-center gap-2 px-3 py-2 text-xs rounded-lg border border-[var(--border-hairline)] cursor-pointer hover:bg-[var(--bg-subtle)]">
              <Upload className="w-3.5 h-3.5" /> Upload Logo
              <input type="file" accept="image/*" className="hidden" onChange={(e) => handleImageUpload(e.target.files?.[0], 'logoUrl')} />
            </label>
          </div>
          <div className="sm:col-span-2">
            <label className={labelCls}>Cover Image URL</label>
            <div className="flex gap-2">
              <input value={website.coverImageUrl} onChange={(e) => setWebsite({ ...website, coverImageUrl: e.target.value })} className={inputCls} />
              <label className="inline-flex items-center gap-1.5 px-3 py-2 text-xs rounded-lg border border-[var(--border-hairline)] cursor-pointer shrink-0 hover:bg-[var(--bg-subtle)]">
                <Upload className="w-3.5 h-3.5" /> Upload
                <input type="file" accept="image/*" className="hidden" onChange={(e) => handleImageUpload(e.target.files?.[0], 'coverImageUrl')} />
              </label>
            </div>
          </div>
          <div className="sm:col-span-2"><label className={labelCls}>Medicine Availability Disclaimer</label><textarea rows={2} value={website.medicineDisclaimer} onChange={(e) => setWebsite({ ...website, medicineDisclaimer: e.target.value })} className={inputCls} /></div>
          <div className="sm:col-span-2"><label className={labelCls}>Footer Note</label><input value={website.footerNote} onChange={(e) => setWebsite({ ...website, footerNote: e.target.value })} className={inputCls} /></div>
        </div>
        <button type="submit" disabled={busy} className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-lg bg-[var(--color-primary)] text-white cursor-pointer">
          <Save className="w-4 h-4" /> Save Store Profile
        </button>
      </form>
    );
  }

  if (mode === 'contact') {
    return (
      <form
        onSubmit={(e) => {
          e.preventDefault();
          saveDoc('contact', contact as unknown as Record<string, unknown>, 'Contact Settings');
        }}
        className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-hairline)] p-6 space-y-4 max-w-2xl"
      >
        <div><label className={labelCls}>Contact Phone Number</label><input required value={contact.phone} onChange={(e) => setContact({ ...contact, phone: e.target.value })} className={inputCls} /></div>
        <div><label className={labelCls}>WhatsApp Number (with country code, e.g. 919839000108)</label><input required value={contact.whatsapp} onChange={(e) => setContact({ ...contact, whatsapp: e.target.value })} className={inputCls} /></div>
        <div><label className={labelCls}>Email Address</label><input type="email" required value={contact.email} onChange={(e) => setContact({ ...contact, email: e.target.value })} className={inputCls} /></div>
        <div><label className={labelCls}>Google Maps URL</label><input value={contact.googleMapsUrl} onChange={(e) => setContact({ ...contact, googleMapsUrl: e.target.value })} className={inputCls} /></div>
        <div><label className={labelCls}>Permanent Public Website URL (used in QR Code)</label><input value={contact.websiteUrl} onChange={(e) => setContact({ ...contact, websiteUrl: e.target.value })} className={inputCls} /></div>
        <div className="pt-3 border-t border-[var(--border-hairline)] grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div><label className={labelCls}>Instagram URL</label><input placeholder="https://instagram.com/yourstore" value={contact.instagramUrl || ''} onChange={(e) => setContact({ ...contact, instagramUrl: e.target.value })} className={inputCls} /></div>
          <div><label className={labelCls}>Facebook URL</label><input placeholder="https://facebook.com/yourstore" value={contact.facebookUrl || ''} onChange={(e) => setContact({ ...contact, facebookUrl: e.target.value })} className={inputCls} /></div>
          <div><label className={labelCls}>YouTube URL</label><input placeholder="https://youtube.com/@yourstore" value={contact.youtubeUrl || ''} onChange={(e) => setContact({ ...contact, youtubeUrl: e.target.value })} className={inputCls} /></div>
          <div><label className={labelCls}>X (Twitter) URL</label><input placeholder="https://x.com/yourstore" value={contact.twitterUrl || ''} onChange={(e) => setContact({ ...contact, twitterUrl: e.target.value })} className={inputCls} /></div>
        </div>
        <button type="submit" disabled={busy} className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-lg bg-[var(--color-primary)] text-white cursor-pointer">
          <Save className="w-4 h-4" /> Save Contact Details
        </button>
      </form>
    );
  }

  if (mode === 'hours') {
    return (
      <form
        onSubmit={(e) => {
          e.preventDefault();
          saveDoc('workingHours', hours as unknown as Record<string, unknown>, 'Opening Hours');
        }}
        className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-hairline)] p-6 space-y-5"
      >
        <div className="flex flex-wrap gap-6">
          <label className="flex items-center gap-2 text-sm cursor-pointer">
            <input type="checkbox" checked={hours.isConfigured} onChange={(e) => setHours({ ...hours, isConfigured: e.target.checked })} />
            Hours Configured (show live open/closed status)
          </label>
          <label className="flex items-center gap-2 text-sm cursor-pointer">
            <input type="checkbox" checked={hours.isTemporarilyClosed} onChange={(e) => setHours({ ...hours, isTemporarilyClosed: e.target.checked })} />
            Temporarily Closed
          </label>
        </div>
        <div>
          <label className={labelCls}>Special Holiday / Closure Notice (optional)</label>
          <input value={hours.holidayNotice} onChange={(e) => setHours({ ...hours, holidayNotice: e.target.value })} placeholder="e.g. Closed on Holi" className={inputCls} />
        </div>
        <div className="space-y-3">
          {DAYS.map((day) => {
            const slot = hours.days[day];
            return (
              <div key={day} className="grid grid-cols-2 sm:grid-cols-6 gap-2 items-center text-xs border-b border-[var(--border-hairline)] pb-2.5">
                <span className="capitalize font-semibold text-sm text-[var(--text-main)]">{day}</span>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={slot.closed}
                    onChange={(e) => setHours({ ...hours, days: { ...hours.days, [day]: { ...slot, closed: e.target.checked } } })}
                  />
                  Closed
                </label>
                <input type="time" value={slot.open} disabled={slot.closed} onChange={(e) => setHours({ ...hours, days: { ...hours.days, [day]: { ...slot, open: e.target.value } } })} className={inputCls} />
                <input type="time" value={slot.close} disabled={slot.closed} onChange={(e) => setHours({ ...hours, days: { ...hours.days, [day]: { ...slot, close: e.target.value } } })} className={inputCls} />
                <input type="time" value={slot.breakStart || ''} disabled={slot.closed} placeholder="Break Start" onChange={(e) => setHours({ ...hours, days: { ...hours.days, [day]: { ...slot, breakStart: e.target.value } } })} className={inputCls} />
                <input type="time" value={slot.breakEnd || ''} disabled={slot.closed} placeholder="Break End" onChange={(e) => setHours({ ...hours, days: { ...hours.days, [day]: { ...slot, breakEnd: e.target.value } } })} className={inputCls} />
              </div>
            );
          })}
        </div>
        <button type="submit" disabled={busy} className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-lg bg-[var(--color-primary)] text-white cursor-pointer">
          <Save className="w-4 h-4" /> Save Opening Hours
        </button>
      </form>
    );
  }

  if (mode === 'branding') {
    return (
      <form
        onSubmit={(e) => {
          e.preventDefault();
          saveDoc('branding', branding as unknown as Record<string, unknown>, 'Branding Settings');
        }}
        className="grid grid-cols-1 lg:grid-cols-12 gap-6"
      >
        <div className="lg:col-span-7 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-hairline)] p-6 space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
            {([
              ['primaryColor', 'Primary Color'],
              ['secondaryColor', 'Secondary Color'],
              ['accentColor', 'Accent Color'],
            ] as const).map(([key, lbl]) => (
              <div key={key}>
                <label className={labelCls}>{lbl}</label>
                <div className="flex items-center gap-2">
                  <input type="color" value={branding[key]} onChange={(e) => setBranding({ ...branding, [key]: e.target.value })} className="w-9 h-9 rounded cursor-pointer border border-[var(--border-hairline)]" />
                  <span className="font-mono-data text-xs">{branding[key]}</span>
                </div>
              </div>
            ))}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className={labelCls}>Font Family</label>
              <select value={branding.fontFamily} onChange={(e) => setBranding({ ...branding, fontFamily: e.target.value as BrandingSettings['fontFamily'] })} className={inputCls}>
                <option value="Plus Jakarta Sans">Plus Jakarta Sans</option>
                <option value="DM Sans">DM Sans</option>
                <option value="Manrope">Manrope</option>
                <option value="Outfit">Outfit</option>
              </select>
            </div>
            <div>
              <label className={labelCls}>Card Radius (px)</label>
              <input type="number" min={0} max={32} value={branding.cardRadius} onChange={(e) => setBranding({ ...branding, cardRadius: Number(e.target.value) })} className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Button Radius (px)</label>
              <input type="number" min={0} max={24} value={branding.buttonRadius} onChange={(e) => setBranding({ ...branding, buttonRadius: Number(e.target.value) })} className={inputCls} />
            </div>
          </div>
          <button type="submit" disabled={busy} className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-lg bg-[var(--color-primary)] text-white cursor-pointer">
            <Save className="w-4 h-4" /> Save Theme &amp; Branding
          </button>
        </div>

        {/* Live Theme Preview */}
        <div className="lg:col-span-5 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-hairline)] p-6 space-y-4">
          <p className="text-xs font-medium text-[var(--text-secondary)]">Live Preview</p>
          <div className="p-5 border border-[var(--border-hairline)]" style={{ borderRadius: branding.cardRadius, fontFamily: branding.fontFamily }}>
            <h4 className="font-bold text-lg" style={{ color: branding.primaryColor }}>{bundle.website.storeName}</h4>
            <p className="text-xs text-[var(--text-secondary)] mt-1">{bundle.website.tagline}</p>
            <button type="button" className="mt-4 px-4 py-2 text-xs font-semibold text-white" style={{ backgroundColor: branding.primaryColor, borderRadius: branding.buttonRadius }}>
              Call Pharmacy
            </button>
          </div>
        </div>
      </form>
    );
  }

  if (mode === 'seo') {
    return (
      <form
        onSubmit={(e) => {
          e.preventDefault();
          saveDoc('seo', seo as unknown as Record<string, unknown>, 'SEO Settings');
        }}
        className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-hairline)] p-6 space-y-4 max-w-2xl"
      >
        <div><label className={labelCls}>Website Title (30–60 chars)</label><input value={seo.title} onChange={(e) => setSeo({ ...seo, title: e.target.value })} className={inputCls} /></div>
        <div><label className={labelCls}>Meta Description (120–160 chars)</label><textarea rows={3} value={seo.metaDescription} onChange={(e) => setSeo({ ...seo, metaDescription: e.target.value })} className={inputCls} /></div>
        <div><label className={labelCls}>Keywords</label><input value={seo.keywords} onChange={(e) => setSeo({ ...seo, keywords: e.target.value })} className={inputCls} /></div>
        <div><label className={labelCls}>Canonical URL</label><input value={seo.canonicalUrl} onChange={(e) => setSeo({ ...seo, canonicalUrl: e.target.value })} className={inputCls} /></div>
        <div><label className={labelCls}>Open Graph Title</label><input value={seo.ogTitle} onChange={(e) => setSeo({ ...seo, ogTitle: e.target.value })} className={inputCls} /></div>
        <div><label className={labelCls}>Open Graph Description</label><textarea rows={2} value={seo.ogDescription} onChange={(e) => setSeo({ ...seo, ogDescription: e.target.value })} className={inputCls} /></div>
        <button type="submit" disabled={busy} className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-lg bg-[var(--color-primary)] text-white cursor-pointer">
          <Save className="w-4 h-4" /> Save SEO Metadata
        </button>
      </form>
    );
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        saveDoc('pwa', pwa as unknown as Record<string, unknown>, 'PWA Settings');
      }}
      className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-hairline)] p-6 space-y-4 max-w-xl"
    >
      <div><label className={labelCls}>App Name</label><input value={pwa.appName} onChange={(e) => setPwa({ ...pwa, appName: e.target.value })} className={inputCls} /></div>
      <div><label className={labelCls}>Short Name (max 12 chars)</label><input maxLength={12} value={pwa.shortName} onChange={(e) => setPwa({ ...pwa, shortName: e.target.value })} className={inputCls} /></div>
      <div><label className={labelCls}>Description</label><textarea rows={2} value={pwa.description} onChange={(e) => setPwa({ ...pwa, description: e.target.value })} className={inputCls} /></div>
      <div className="grid grid-cols-2 gap-4">
        <div><label className={labelCls}>Theme Color</label><input type="color" value={pwa.themeColor} onChange={(e) => setPwa({ ...pwa, themeColor: e.target.value })} className="w-10 h-10 rounded cursor-pointer border border-[var(--border-hairline)]" /></div>
        <div><label className={labelCls}>Background Color</label><input type="color" value={pwa.backgroundColor} onChange={(e) => setPwa({ ...pwa, backgroundColor: e.target.value })} className="w-10 h-10 rounded cursor-pointer border border-[var(--border-hairline)]" /></div>
      </div>
      <button type="submit" disabled={busy} className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-lg bg-[var(--color-primary)] text-white cursor-pointer">
        <Save className="w-4 h-4" /> Save PWA Settings
      </button>
    </form>
  );
};
