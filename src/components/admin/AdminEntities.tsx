import React, { useState } from 'react';
import { Plus, Pencil, Trash2, Upload, Copy, ArrowUp, ArrowDown, X } from 'lucide-react';
import {
  GalleryItem,
  Licence,
  NavigationItem,
  Pharmacist,
  ServiceItem,
  WebsiteSection,
} from '../../types/pharmacy';
import {
  deleteEntityDoc,
  saveEntityDoc,
  uploadFileToStorage,
} from '../../services/firestoreService';
import { generateId } from '../../utils/helpers';
import { ConfirmModal } from '../CommonUI';

interface AdminEntitiesProps {
  mode: 'licences' | 'pharmacists' | 'services' | 'gallery' | 'sections' | 'navigation';
  licences: Licence[];
  pharmacists: Pharmacist[];
  services: ServiceItem[];
  gallery: GalleryItem[];
  sections: WebsiteSection[];
  navigation: NavigationItem[];
  onRefresh: () => Promise<void>;
  onNotify: (type: 'success' | 'error' | 'warning' | 'info', text: string) => void;
}

export const AdminEntities: React.FC<AdminEntitiesProps> = ({
  mode,
  licences,
  pharmacists,
  services,
  gallery,
  sections,
  navigation,
  onRefresh,
  onNotify,
}) => {
  const [busy, setBusy] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{ col: string; id: string; label: string } | null>(null);
  const [licForm, setLicForm] = useState<Licence | null>(null);
  const [phForm, setPhForm] = useState<Pharmacist | null>(null);
  const [srvForm, setSrvForm] = useState<ServiceItem | null>(null);
  const [galForm, setGalForm] = useState<GalleryItem | null>(null);
  const [secForm, setSecForm] = useState<WebsiteSection | null>(null);
  const [navForm, setNavForm] = useState<NavigationItem | null>(null);

  const handleUpload = async (
    file: File | undefined,
    folder: 'licences' | 'pharmacists' | 'services' | 'gallery',
    onUrl: (url: string) => void
  ) => {
    if (!file) return;
    setBusy(true);
    try {
      const url = await uploadFileToStorage(file, folder);
      onUrl(url);
      onNotify('success', 'File uploaded to Firebase Storage.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setBusy(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      await deleteEntityDoc(deleteTarget.col, deleteTarget.id, deleteTarget.label);
      setDeleteTarget(null);
      await onRefresh();
      onNotify('success', `Deleted ${deleteTarget.label}.`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Delete failed.');
    } finally {
      setBusy(false);
    }
  };

  const saveRecord = async (col: string, id: string, data: Record<string, unknown>, label: string, close: () => void) => {
    setBusy(true);
    try {
      await saveEntityDoc(col, id, data, label);
      close();
      await onRefresh();
      onNotify('success', `Saved ${label}.`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setBusy(false);
    }
  };

  const reorderSection = async (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= sections.length) return;
    const a = sections[idx];
    const b = sections[target];
    setBusy(true);
    try {
      await saveEntityDoc('sections', a.sectionId, { ...a, displayOrder: b.displayOrder }, a.title);
      await saveEntityDoc('sections', b.sectionId, { ...b, displayOrder: a.displayOrder }, b.title);
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const fieldClass = 'w-full px-3 py-2 text-sm rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-main)]';

  return (
    <div className="space-y-5">
      {/* LICENCES */}
      {mode === 'licences' && (
        <>
          <div className="flex justify-between items-center">
            <p className="text-xs text-[var(--text-secondary)]">Uploaded licence documents are stored privately in Firebase Storage (admin access only).</p>
            <button
              type="button"
              onClick={() =>
                setLicForm({
                  licenceId: generateId('lic'),
                  licenceNumber: '',
                  licenceType: 'Retail Drug Licence',
                  formNumber: 'Form 20',
                  holderName: '',
                  issuingAuthority: 'Food Safety & Drug Administration (FSDA), Uttar Pradesh',
                  issueDate: '',
                  expiryDate: '',
                  premisesAddress: '',
                  verificationStatus: 'pending_review',
                  publicVisibility: true,
                  displayOrder: licences.length + 1,
                  updatedAt: new Date().toISOString(),
                })
              }
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[var(--color-primary)] text-white cursor-pointer shrink-0"
            >
              <Plus className="w-3.5 h-3.5" /> Add Licence
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {licences.map((lic) => (
              <div key={lic.licenceId} className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-hairline)] p-5 space-y-2">
                <div className="flex justify-between items-start gap-2">
                  <div>
                    <span className="text-xs font-semibold text-[var(--color-primary)]">{lic.formNumber}</span>
                    <h4 className="font-display text-sm font-semibold text-[var(--text-main)]">{lic.licenceType}</h4>
                    <p className="font-mono-data text-xs text-[var(--text-main)] mt-1">{lic.licenceNumber}</p>
                  </div>
                  <div className="flex gap-1">
                    <button type="button" onClick={() => setLicForm({ ...lic })} className="p-1.5 text-[var(--color-primary)] hover:bg-[var(--bg-subtle)] rounded cursor-pointer"><Pencil className="w-4 h-4" /></button>
                    <button type="button" onClick={() => setDeleteTarget({ col: 'licences', id: lic.licenceId, label: lic.licenceNumber })} className="p-1.5 text-red-600 hover:bg-red-50 rounded cursor-pointer"><Trash2 className="w-4 h-4" /></button>
                  </div>
                </div>
                <p className="text-xs text-[var(--text-secondary)]">
                  {lic.publicVisibility ? 'Published publicly' : 'Hidden from public'} · {lic.verificationStatus}
                </p>
              </div>
            ))}
          </div>
          {licForm && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  saveRecord('licences', licForm.licenceId, { ...licForm, updatedAt: new Date().toISOString() }, licForm.licenceNumber, () => setLicForm(null));
                }}
                className="w-full max-w-lg rounded-2xl bg-[var(--bg-card)] border border-[var(--border-hairline)] p-6 max-h-[90vh] overflow-y-auto space-y-3"
              >
                <div className="flex justify-between items-center">
                  <h3 className="font-display font-bold">Drug Licence</h3>
                  <button type="button" onClick={() => setLicForm(null)} className="cursor-pointer"><X className="w-5 h-5" /></button>
                </div>
                <input required placeholder="Licence Number" value={licForm.licenceNumber} onChange={(e) => setLicForm({ ...licForm, licenceNumber: e.target.value })} className={fieldClass} />
                <div className="grid grid-cols-2 gap-3">
                  <input required placeholder="Form Number (e.g. Form 20)" value={licForm.formNumber} onChange={(e) => setLicForm({ ...licForm, formNumber: e.target.value })} className={fieldClass} />
                  <select value={licForm.verificationStatus || 'pending_review'} onChange={(e) => setLicForm({ ...licForm, verificationStatus: e.target.value as Licence['verificationStatus'] })} className={fieldClass}>
                    <option value="pending_review">Pending Review</option>
                    <option value="admin_verified">Admin Verified</option>
                    <option value="renewal_due">Renewal Due</option>
                  </select>
                </div>
                <input required placeholder="Licence Type" value={licForm.licenceType} onChange={(e) => setLicForm({ ...licForm, licenceType: e.target.value })} className={fieldClass} />
                <input placeholder="Licence Holder Name" value={licForm.holderName || ''} onChange={(e) => setLicForm({ ...licForm, holderName: e.target.value })} className={fieldClass} />
                <input placeholder="Issuing Authority" value={licForm.issuingAuthority || ''} onChange={(e) => setLicForm({ ...licForm, issuingAuthority: e.target.value })} className={fieldClass} />
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs text-[var(--text-secondary)]">Issue Date</label>
                    <input type="date" value={licForm.issueDate || ''} onChange={(e) => setLicForm({ ...licForm, issueDate: e.target.value })} className={fieldClass} />
                  </div>
                  <div>
                    <label className="text-xs text-[var(--text-secondary)]">Expiry Date</label>
                    <input type="date" value={licForm.expiryDate || ''} onChange={(e) => setLicForm({ ...licForm, expiryDate: e.target.value })} className={fieldClass} />
                  </div>
                </div>
                <input placeholder="Licensed Premises Address" value={licForm.premisesAddress || ''} onChange={(e) => setLicForm({ ...licForm, premisesAddress: e.target.value })} className={fieldClass} />
                <input placeholder="Licence Image URL (optional)" value={licForm.imageUrl || ''} onChange={(e) => setLicForm({ ...licForm, imageUrl: e.target.value })} className={fieldClass} />
                <div className="flex flex-wrap gap-4">
                  <label className="flex items-center gap-2 text-xs text-[var(--color-primary)] font-medium cursor-pointer">
                    <Upload className="w-4 h-4" /> Upload Licence Image (JPG/PNG)
                    <input type="file" accept="image/*" className="hidden" onChange={(e) => handleUpload(e.target.files?.[0], 'gallery', (url) => setLicForm({ ...licForm, imageUrl: url }))} />
                  </label>
                  <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)] cursor-pointer">
                    <Upload className="w-4 h-4" /> Upload Private PDF Document
                    <input type="file" accept=".pdf,image/*" className="hidden" onChange={(e) => handleUpload(e.target.files?.[0], 'licences', (url) => setLicForm({ ...licForm, documentUrl: url }))} />
                  </label>
                </div>
                <label className="flex items-center gap-2 text-sm cursor-pointer">
                  <input type="checkbox" checked={licForm.publicVisibility} onChange={(e) => setLicForm({ ...licForm, publicVisibility: e.target.checked })} />
                  Display on public website
                </label>
                <div className="flex justify-end gap-2 pt-2">
                  <button type="button" onClick={() => setLicForm(null)} className="px-4 py-2 text-sm rounded-lg border border-[var(--border-hairline)] cursor-pointer">Cancel</button>
                  <button type="submit" disabled={busy} className="px-4 py-2 text-sm font-semibold rounded-lg bg-[var(--color-primary)] text-white cursor-pointer">Save Licence</button>
                </div>
              </form>
            </div>
          )}
        </>
      )}

      {/* PHARMACISTS */}
      {mode === 'pharmacists' && (
        <>
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() =>
                setPhForm({
                  pharmacistId: generateId('ph'),
                  fullName: '',
                  registrationNumber: '',
                  registrationCouncil: 'Uttar Pradesh Pharmacy Council',
                  qualification: 'B.Pharm',
                  workingStatus: 'Active',
                  description: '',
                  publicVisibility: true,
                  displayOrder: pharmacists.length + 1,
                  updatedAt: new Date().toISOString(),
                })
              }
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[var(--color-primary)] text-white cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Add Pharmacist
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {pharmacists.map((ph) => (
              <div key={ph.pharmacistId} className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-hairline)] p-5 flex justify-between gap-3">
                <div>
                  <h4 className="font-display font-semibold text-[var(--text-main)]">{ph.fullName}</h4>
                  <p className="font-mono-data text-xs text-[var(--color-primary)]">{ph.registrationNumber}</p>
                  <p className="text-xs text-[var(--text-secondary)] mt-1">{ph.qualification} · {ph.workingStatus}</p>
                </div>
                <div className="flex gap-1 self-start">
                  <button type="button" onClick={() => setPhForm({ ...ph })} className="p-1.5 text-[var(--color-primary)] hover:bg-[var(--bg-subtle)] rounded cursor-pointer"><Pencil className="w-4 h-4" /></button>
                  <button type="button" onClick={() => setDeleteTarget({ col: 'pharmacists', id: ph.pharmacistId, label: ph.fullName })} className="p-1.5 text-red-600 hover:bg-red-50 rounded cursor-pointer"><Trash2 className="w-4 h-4" /></button>
                </div>
              </div>
            ))}
          </div>
          {phForm && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  saveRecord('pharmacists', phForm.pharmacistId, { ...phForm, updatedAt: new Date().toISOString() }, phForm.fullName, () => setPhForm(null));
                }}
                className="w-full max-w-lg rounded-2xl bg-[var(--bg-card)] border border-[var(--border-hairline)] p-6 space-y-3"
              >
                <div className="flex justify-between items-center"><h3 className="font-display font-bold">Pharmacist Profile</h3><button type="button" onClick={() => setPhForm(null)} className="cursor-pointer"><X className="w-5 h-5" /></button></div>
                <input required placeholder="Full Name" value={phForm.fullName} onChange={(e) => setPhForm({ ...phForm, fullName: e.target.value })} className={fieldClass} />
                <input required placeholder="Registration Number" value={phForm.registrationNumber} onChange={(e) => setPhForm({ ...phForm, registrationNumber: e.target.value })} className={fieldClass} />
                <input placeholder="Registration Council" value={phForm.registrationCouncil || ''} onChange={(e) => setPhForm({ ...phForm, registrationCouncil: e.target.value })} className={fieldClass} />
                <div className="grid grid-cols-2 gap-3">
                  <input placeholder="Qualification" value={phForm.qualification || ''} onChange={(e) => setPhForm({ ...phForm, qualification: e.target.value })} className={fieldClass} />
                  <select value={phForm.workingStatus || 'Active'} onChange={(e) => setPhForm({ ...phForm, workingStatus: e.target.value as Pharmacist['workingStatus'] })} className={fieldClass}>
                    <option value="Active">Active</option>
                    <option value="On Leave">On Leave</option>
                    <option value="Inactive">Inactive</option>
                  </select>
                </div>
                <textarea rows={3} placeholder="Professional description" value={phForm.description || ''} onChange={(e) => setPhForm({ ...phForm, description: e.target.value })} className={fieldClass} />
                <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)] cursor-pointer">
                  <Upload className="w-4 h-4" /> Upload Profile Photo
                  <input type="file" accept="image/*" className="hidden" onChange={(e) => handleUpload(e.target.files?.[0], 'pharmacists', (url) => setPhForm({ ...phForm, photoUrl: url }))} />
                </label>
                <label className="flex items-center gap-2 text-sm cursor-pointer">
                  <input type="checkbox" checked={phForm.publicVisibility} onChange={(e) => setPhForm({ ...phForm, publicVisibility: e.target.checked })} />
                  Public Visibility
                </label>
                <div className="flex justify-end gap-2 pt-2">
                  <button type="button" onClick={() => setPhForm(null)} className="px-4 py-2 text-sm rounded-lg border border-[var(--border-hairline)] cursor-pointer">Cancel</button>
                  <button type="submit" disabled={busy} className="px-4 py-2 text-sm font-semibold rounded-lg bg-[var(--color-primary)] text-white cursor-pointer">Save</button>
                </div>
              </form>
            </div>
          )}
        </>
      )}

      {/* SERVICES */}
      {mode === 'services' && (
        <>
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() =>
                setSrvForm({
                  serviceId: generateId('srv'),
                  title: '',
                  description: '',
                  icon: 'HeartPulse',
                  publicVisibility: true,
                  displayOrder: services.length + 1,
                })
              }
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[var(--color-primary)] text-white cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Add Service
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {services.map((srv) => (
              <div key={srv.serviceId} className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-hairline)] p-5 flex justify-between gap-3">
                <div>
                  <h4 className="font-display font-semibold text-[var(--text-main)]">{srv.title}</h4>
                  <p className="text-xs text-[var(--text-secondary)] mt-1">{srv.description}</p>
                </div>
                <div className="flex gap-1 self-start">
                  <button type="button" onClick={() => setSrvForm({ ...srv })} className="p-1.5 text-[var(--color-primary)] hover:bg-[var(--bg-subtle)] rounded cursor-pointer"><Pencil className="w-4 h-4" /></button>
                  <button type="button" onClick={() => setDeleteTarget({ col: 'services', id: srv.serviceId, label: srv.title })} className="p-1.5 text-red-600 hover:bg-red-50 rounded cursor-pointer"><Trash2 className="w-4 h-4" /></button>
                </div>
              </div>
            ))}
          </div>
          {srvForm && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  saveRecord('services', srvForm.serviceId, srvForm as unknown as Record<string, unknown>, srvForm.title, () => setSrvForm(null));
                }}
                className="w-full max-w-lg rounded-2xl bg-[var(--bg-card)] border border-[var(--border-hairline)] p-6 space-y-3"
              >
                <h3 className="font-display font-bold">Pharmacy Service</h3>
                <input required placeholder="Service Title" value={srvForm.title} onChange={(e) => setSrvForm({ ...srvForm, title: e.target.value })} className={fieldClass} />
                <textarea required rows={3} placeholder="Description" value={srvForm.description} onChange={(e) => setSrvForm({ ...srvForm, description: e.target.value })} className={fieldClass} />
                <select value={srvForm.icon || 'HeartPulse'} onChange={(e) => setSrvForm({ ...srvForm, icon: e.target.value })} className={fieldClass}>
                  <option value="ClipboardList">Prescription</option>
                  <option value="HeartPulse">OTC &amp; First-Aid</option>
                  <option value="ShieldCheck">Wellness</option>
                  <option value="Activity">Devices</option>
                  <option value="Stethoscope">Consultation</option>
                </select>
                <label className="flex items-center gap-2 text-sm cursor-pointer">
                  <input type="checkbox" checked={srvForm.publicVisibility} onChange={(e) => setSrvForm({ ...srvForm, publicVisibility: e.target.checked })} />
                  Public Visibility
                </label>
                <div className="flex justify-end gap-2 pt-2">
                  <button type="button" onClick={() => setSrvForm(null)} className="px-4 py-2 text-sm rounded-lg border border-[var(--border-hairline)] cursor-pointer">Cancel</button>
                  <button type="submit" disabled={busy} className="px-4 py-2 text-sm font-semibold rounded-lg bg-[var(--color-primary)] text-white cursor-pointer">Save</button>
                </div>
              </form>
            </div>
          )}
        </>
      )}

      {/* GALLERY */}
      {mode === 'gallery' && (
        <>
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() =>
                setGalForm({
                  imageId: generateId('gal'),
                  title: '',
                  description: '',
                  category: 'Interior',
                  imageUrl: '',
                  publicVisibility: true,
                  displayOrder: gallery.length + 1,
                })
              }
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[var(--color-primary)] text-white cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Add Image
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {gallery.map((g) => (
              <div key={g.imageId} className="rounded-2xl overflow-hidden bg-[var(--bg-card)] border border-[var(--border-hairline)]">
                <img src={g.imageUrl} alt={g.title} referrerPolicy="no-referrer" className="w-full h-40 object-cover bg-[var(--bg-subtle)]" />
                <div className="p-4 flex justify-between items-center gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold truncate">{g.title}</p>
                    <p className="text-xs text-[var(--text-secondary)]">{g.category}</p>
                  </div>
                  <button type="button" onClick={() => setDeleteTarget({ col: 'gallery', id: g.imageId, label: g.title })} className="p-1.5 text-red-600 hover:bg-red-50 rounded cursor-pointer"><Trash2 className="w-4 h-4" /></button>
                </div>
              </div>
            ))}
          </div>
          {galForm && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  saveRecord('gallery', galForm.imageId, galForm as unknown as Record<string, unknown>, galForm.title, () => setGalForm(null));
                }}
                className="w-full max-w-lg rounded-2xl bg-[var(--bg-card)] border border-[var(--border-hairline)] p-6 space-y-3"
              >
                <h3 className="font-display font-bold">Gallery Image</h3>
                <input required placeholder="Image Title" value={galForm.title} onChange={(e) => setGalForm({ ...galForm, title: e.target.value })} className={fieldClass} />
                <input placeholder="Category (Interior, Exterior, Counter)" value={galForm.category || ''} onChange={(e) => setGalForm({ ...galForm, category: e.target.value })} className={fieldClass} />
                <input required placeholder="Image URL or upload below" value={galForm.imageUrl} onChange={(e) => setGalForm({ ...galForm, imageUrl: e.target.value })} className={fieldClass} />
                <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)] cursor-pointer">
                  <Upload className="w-4 h-4" /> Upload Image to Firebase Storage
                  <input type="file" accept="image/*" className="hidden" onChange={(e) => handleUpload(e.target.files?.[0], 'gallery', (url) => setGalForm({ ...galForm, imageUrl: url }))} />
                </label>
                <div className="flex justify-end gap-2 pt-2">
                  <button type="button" onClick={() => setGalForm(null)} className="px-4 py-2 text-sm rounded-lg border border-[var(--border-hairline)] cursor-pointer">Cancel</button>
                  <button type="submit" disabled={busy} className="px-4 py-2 text-sm font-semibold rounded-lg bg-[var(--color-primary)] text-white cursor-pointer">Save</button>
                </div>
              </form>
            </div>
          )}
        </>
      )}

      {/* DYNAMIC WEBSITE SECTIONS BUILDER */}
      {mode === 'sections' && (
        <>
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() =>
                setSecForm({
                  sectionId: generateId('sec'),
                  title: '',
                  subtitle: '',
                  description: '',
                  layoutType: 'centered',
                  publicVisibility: true,
                  isDraft: false,
                  displayOrder: sections.length + 1,
                })
              }
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[var(--color-primary)] text-white cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Add Section
            </button>
          </div>
          <div className="space-y-3">
            {sections.map((sec, idx) => (
              <div key={sec.sectionId} className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-hairline)] p-4 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <p className="font-display text-sm font-semibold text-[var(--text-main)] truncate">{sec.title}</p>
                  <p className="text-xs text-[var(--text-secondary)]">
                    Layout: {sec.layoutType} · {sec.isDraft ? 'Draft' : sec.publicVisibility ? 'Published' : 'Hidden'}
                  </p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button type="button" onClick={() => reorderSection(idx, -1)} className="p-1.5 hover:bg-[var(--bg-subtle)] rounded cursor-pointer" aria-label="Move up"><ArrowUp className="w-4 h-4" /></button>
                  <button type="button" onClick={() => reorderSection(idx, 1)} className="p-1.5 hover:bg-[var(--bg-subtle)] rounded cursor-pointer" aria-label="Move down"><ArrowDown className="w-4 h-4" /></button>
                  <button
                    type="button"
                    onClick={() => {
                      const id = generateId('sec');
                      saveRecord('sections', id, { ...sec, sectionId: id, title: `${sec.title} (Copy)`, displayOrder: sections.length + 1 }, 'Duplicated section', () => {});
                    }}
                    className="p-1.5 hover:bg-[var(--bg-subtle)] rounded cursor-pointer"
                    aria-label="Duplicate"
                  >
                    <Copy className="w-4 h-4" />
                  </button>
                  <button type="button" onClick={() => setSecForm({ ...sec })} className="p-1.5 text-[var(--color-primary)] hover:bg-[var(--bg-subtle)] rounded cursor-pointer"><Pencil className="w-4 h-4" /></button>
                  <button type="button" onClick={() => setDeleteTarget({ col: 'sections', id: sec.sectionId, label: sec.title })} className="p-1.5 text-red-600 hover:bg-red-50 rounded cursor-pointer"><Trash2 className="w-4 h-4" /></button>
                </div>
              </div>
            ))}
          </div>
          {secForm && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  saveRecord('sections', secForm.sectionId, secForm as unknown as Record<string, unknown>, secForm.title, () => setSecForm(null));
                }}
                className="w-full max-w-lg rounded-2xl bg-[var(--bg-card)] border border-[var(--border-hairline)] p-6 space-y-3 max-h-[90vh] overflow-y-auto"
              >
                <h3 className="font-display font-bold">Custom Website Section</h3>
                <input required placeholder="Section Title" value={secForm.title} onChange={(e) => setSecForm({ ...secForm, title: e.target.value })} className={fieldClass} />
                <input placeholder="Subtitle" value={secForm.subtitle || ''} onChange={(e) => setSecForm({ ...secForm, subtitle: e.target.value })} className={fieldClass} />
                <textarea rows={3} placeholder="Description" value={secForm.description || ''} onChange={(e) => setSecForm({ ...secForm, description: e.target.value })} className={fieldClass} />
                <select value={secForm.layoutType} onChange={(e) => setSecForm({ ...secForm, layoutType: e.target.value as WebsiteSection['layoutType'] })} className={fieldClass}>
                  <option value="centered">Centered</option>
                  <option value="split-left">Image Left / Text Right</option>
                  <option value="split-right">Text Left / Image Right</option>
                  <option value="banner">Banner</option>
                </select>
                <div className="grid grid-cols-2 gap-3">
                  <input placeholder="Button Text" value={secForm.buttonText || ''} onChange={(e) => setSecForm({ ...secForm, buttonText: e.target.value })} className={fieldClass} />
                  <input placeholder="Button URL (#contact)" value={secForm.buttonUrl || ''} onChange={(e) => setSecForm({ ...secForm, buttonUrl: e.target.value })} className={fieldClass} />
                </div>
                <input placeholder="Image URL (optional)" value={secForm.imageUrl || ''} onChange={(e) => setSecForm({ ...secForm, imageUrl: e.target.value })} className={fieldClass} />
                <div className="flex gap-5">
                  <label className="flex items-center gap-2 text-sm cursor-pointer">
                    <input type="checkbox" checked={secForm.publicVisibility} onChange={(e) => setSecForm({ ...secForm, publicVisibility: e.target.checked })} />
                    Visible
                  </label>
                  <label className="flex items-center gap-2 text-sm cursor-pointer">
                    <input type="checkbox" checked={Boolean(secForm.isDraft)} onChange={(e) => setSecForm({ ...secForm, isDraft: e.target.checked })} />
                    Save as Draft
                  </label>
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button type="button" onClick={() => setSecForm(null)} className="px-4 py-2 text-sm rounded-lg border border-[var(--border-hairline)] cursor-pointer">Cancel</button>
                  <button type="submit" disabled={busy} className="px-4 py-2 text-sm font-semibold rounded-lg bg-[var(--color-primary)] text-white cursor-pointer">Save &amp; Publish</button>
                </div>
              </form>
            </div>
          )}
        </>
      )}

      {/* NAVIGATION */}
      {mode === 'navigation' && (
        <>
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() =>
                setNavForm({
                  navigationId: generateId('nav'),
                  label: '',
                  href: '#medicines',
                  displayOrder: navigation.length + 1,
                  publicVisibility: true,
                })
              }
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[var(--color-primary)] text-white cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Add Nav Link
            </button>
          </div>
          <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-hairline)] divide-y divide-[var(--border-hairline)]">
            {navigation.map((n) => (
              <div key={n.navigationId} className="px-5 py-3 flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-medium">{n.label}</p>
                  <p className="text-xs font-mono-data text-[var(--text-secondary)]">{n.href}</p>
                </div>
                <div className="flex gap-1">
                  <button type="button" onClick={() => setNavForm({ ...n })} className="p-1.5 text-[var(--color-primary)] hover:bg-[var(--bg-subtle)] rounded cursor-pointer"><Pencil className="w-4 h-4" /></button>
                  <button type="button" onClick={() => setDeleteTarget({ col: 'navigation', id: n.navigationId, label: n.label })} className="p-1.5 text-red-600 hover:bg-red-50 rounded cursor-pointer"><Trash2 className="w-4 h-4" /></button>
                </div>
              </div>
            ))}
          </div>
          {navForm && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  saveRecord('navigation', navForm.navigationId, navForm as unknown as Record<string, unknown>, navForm.label, () => setNavForm(null));
                }}
                className="w-full max-w-md rounded-2xl bg-[var(--bg-card)] border border-[var(--border-hairline)] p-6 space-y-3"
              >
                <h3 className="font-display font-bold">Navigation Link</h3>
                <input required placeholder="Label (1–2 words)" value={navForm.label} onChange={(e) => setNavForm({ ...navForm, label: e.target.value })} className={fieldClass} />
                <input required placeholder="Target (#medicines or https://...)" value={navForm.href} onChange={(e) => setNavForm({ ...navForm, href: e.target.value })} className={fieldClass} />
                <input type="number" placeholder="Order" value={navForm.displayOrder} onChange={(e) => setNavForm({ ...navForm, displayOrder: Number(e.target.value) })} className={fieldClass} />
                <div className="flex justify-end gap-2 pt-2">
                  <button type="button" onClick={() => setNavForm(null)} className="px-4 py-2 text-sm rounded-lg border border-[var(--border-hairline)] cursor-pointer">Cancel</button>
                  <button type="submit" disabled={busy} className="px-4 py-2 text-sm font-semibold rounded-lg bg-[var(--color-primary)] text-white cursor-pointer">Save</button>
                </div>
              </form>
            </div>
          )}
        </>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Confirm Delete"
        description={`Delete "${deleteTarget?.label}" permanently from Firestore?`}
        destructive
        busy={busy}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
