import React, { useMemo, useState } from 'react';
import {
  MapPin,
  UserPlus,
  Share2,
  QrCode,
  Clock,
  Sun,
  Moon,
  X,
  ExternalLink,
  ChevronDown,
  Home,
  Pill,
  FileCheck2,
  PhoneCall,
  ZoomIn,
  ShieldCheck,
} from 'lucide-react';
import { StoreBundle, WeekdayKey } from '../../types/pharmacy';
import {
  computeStoreOpenStatus,
  downloadVCard,
  formatShortDate,
  isExpiredDate,
  sanitizeUrl,
} from '../../utils/helpers';
import { PWAInstallButton } from '../PWAInstallButton';
import { ImageWithFallback } from '../CommonUI';
import { MedicineDirectory } from './MedicineDirectory';
import { QRStandeeStudio } from './QRStandeeStudio';
import {
  FacebookIcon,
  GmailBrandIcon,
  GoogleMapsIcon,
  InstagramIcon,
  PhoneBrandIcon,
  TwitterXIcon,
  WhatsAppIcon,
  YouTubeIcon,
} from './OfficialIcons';

interface PublicWebsiteProps {
  bundle: StoreBundle;
  hasLiveDb: boolean;
  isOffline: boolean;
  darkMode: boolean;
  onToggleDark: () => void;
  onNotify: (type: 'success' | 'error' | 'warning' | 'info', text: string) => void;
}

const WEEK_ORDER: WeekdayKey[] = [
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
  'sunday',
];

export const PublicWebsite: React.FC<PublicWebsiteProps> = ({
  bundle,
  isOffline,
  darkMode,
  onToggleDark,
  onNotify,
}) => {
  const {
    website,
    contact,
    workingHours,
    stockMeta,
    licences,
    pharmacists,
    medicines,
    categories,
    gallery,
  } = bundle;

  const [showQrModal, setShowQrModal] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [lightboxImage, setLightboxImage] = useState<{ title: string; description?: string; url: string } | null>(null);
  const [openPolicy, setOpenPolicy] = useState<string | null>(null);

  const openStatus = useMemo(() => computeStoreOpenStatus(workingHours), [workingHours]);
  const whatsappNum = contact.whatsapp.replace(/[^0-9]/g, '');
  const fullAddress = `${website.address}, ${website.city}, ${website.district}, ${website.state} – ${website.pinCode}`;

  const visibleLicences = licences.filter((l) => l.publicVisibility !== false);
  const visiblePharmacists = pharmacists.filter((p) => p.publicVisibility !== false);
  const visibleCategories = categories.filter((c) => c.publicVisibility !== false);
  const visibleMedicines = medicines.filter((m) => m.publicVisibility !== false);
  const visibleGallery = gallery.filter((g) => g.publicVisibility !== false);

  // Group sample products by category for the "Products Category-Wise" section
  const categoryGroups = useMemo(() => {
    const groups = new Map<string, typeof visibleMedicines>();
    visibleMedicines.forEach((med) => {
      const key = med.category || 'General';
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key)!.push(med);
    });
    return Array.from(groups.entries()).slice(0, 6);
  }, [visibleMedicines]);

  const handleShare = async () => {
    const shareUrl = contact.websiteUrl || window.location.href;
    if (navigator.share) {
      try {
        await navigator.share({
          title: website.storeName,
          text: `${website.storeName} — ${website.tagline}`,
          url: shareUrl,
        });
        return;
      } catch {
        // User cancelled
      }
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      onNotify('success', 'Pharmacy link copied to clipboard.');
    } catch {
      onNotify('info', `Share URL: ${shareUrl}`);
    }
  };

  const handleSaveContact = () => {
    downloadVCard(website, contact);
    onNotify('success', 'Contact card (.vcf) downloaded.');
  };

  const jumpToCategory = (catName: string) => {
    setSelectedCategory(catName);
    const el = document.getElementById('medicines');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const statusTone =
    openStatus.status === 'open'
      ? 'text-emerald-700 dark:text-emerald-400'
      : openStatus.status === 'break'
        ? 'text-amber-700 dark:text-amber-400'
        : openStatus.status === 'closed'
          ? 'text-red-700 dark:text-red-400'
          : 'text-[var(--text-secondary)]';

  const socialCards = [
    {
      label: 'Call Now',
      sub: contact.phone,
      href: `tel:${contact.phone.replace(/\s+/g, '')}`,
      icon: <PhoneBrandIcon className="w-9 h-9" />,
      external: false,
    },
    {
      label: 'WhatsApp',
      sub: 'Chat & Check Stock',
      href: `https://wa.me/${whatsappNum}?text=${encodeURIComponent(`Hello ${website.storeName}, I would like to check medicine availability.`)}`,
      icon: <WhatsAppIcon className="w-9 h-9" />,
      external: true,
    },
    {
      label: 'Google Maps',
      sub: 'Get Directions',
      href: sanitizeUrl(contact.googleMapsUrl),
      icon: <GoogleMapsIcon className="w-9 h-9" />,
      external: true,
    },
    {
      label: 'Email',
      sub: contact.email,
      href: `mailto:${contact.email}`,
      icon: <GmailBrandIcon className="w-9 h-9" />,
      external: false,
    },
    ...(contact.instagramUrl
      ? [{ label: 'Instagram', sub: 'Follow Store Updates', href: sanitizeUrl(contact.instagramUrl), icon: <InstagramIcon className="w-9 h-9" />, external: true }]
      : []),
    ...(contact.facebookUrl
      ? [{ label: 'Facebook', sub: 'Official Store Page', href: sanitizeUrl(contact.facebookUrl), icon: <FacebookIcon className="w-9 h-9" />, external: true }]
      : []),
    ...(contact.youtubeUrl
      ? [{ label: 'YouTube', sub: 'Health Awareness', href: sanitizeUrl(contact.youtubeUrl), icon: <YouTubeIcon className="w-9 h-9" />, external: true }]
      : []),
    ...(contact.twitterUrl
      ? [{ label: 'X (Twitter)', sub: 'Announcements', href: sanitizeUrl(contact.twitterUrl), icon: <TwitterXIcon className="w-9 h-9" />, external: true }]
      : []),
  ];

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-main)] pb-20 md:pb-0">
      {isOffline && (
        <div className="bg-amber-600 text-white text-sm font-medium py-2.5 px-4 text-center">
          Offline Mode – Medicine Stock Information May Be Outdated.
        </div>
      )}

      {/* Clean Single-Row Header */}
      <header className="sticky top-0 z-40 h-16 bg-[var(--bg-card)]/95 backdrop-blur-md border-b border-[var(--border-hairline)] no-print">
        <div className="max-w-6xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-6">
          <a
            href="#top"
            className="font-display text-lg font-bold text-[var(--text-main)] whitespace-nowrap shrink-0 truncate max-w-[220px]"
          >
            {website.storeName}
          </a>

          <nav className="hidden md:flex items-center gap-7 text-[15px] font-medium text-[var(--text-secondary)]">
            <a href="#contact-social" className="hover:text-[var(--color-primary)] transition-colors whitespace-nowrap shrink-0">Contact</a>
            <a href="#licences" className="hover:text-[var(--color-primary)] transition-colors whitespace-nowrap shrink-0">Licences</a>
            <a href="#categories" className="hover:text-[var(--color-primary)] transition-colors whitespace-nowrap shrink-0">Categories</a>
            <a href="#medicines" className="hover:text-[var(--color-primary)] transition-colors whitespace-nowrap shrink-0">Medicines</a>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <a
              href={`https://wa.me/${whatsappNum}?text=${encodeURIComponent(`Hello ${website.storeName}, I would like to check medicine availability.`)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-semibold rounded-xl bg-[var(--color-primary)] text-white hover:opacity-90 whitespace-nowrap"
            >
              <WhatsAppIcon className="w-4 h-4" />
              <span className="hidden sm:inline">WhatsApp</span>
              <span className="sm:hidden">Chat</span>
            </a>
          </div>
        </div>
      </header>

      <main id="top">
        {/* 1. HERO BANNER (Sabse Pehle) */}
        <section className="relative w-full h-[300px] sm:h-[400px] lg:h-[450px] overflow-hidden bg-slate-900">
          <ImageWithFallback
            src={website.coverImageUrl}
            alt={`${website.storeName} storefront banner`}
            className="w-full h-full object-cover object-center"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-slate-950/35 to-slate-950/15" />
          <div className="absolute inset-0 flex items-center justify-center text-center px-4 sm:px-6 pb-12">
            <div className="max-w-3xl text-white">
              <p className="text-sm sm:text-base font-semibold text-white">
                {website.city}, {website.state} · Est. {website.establishmentYear}
              </p>
              <h1 className="mt-2 font-display text-3xl sm:text-5xl font-extrabold tracking-tight leading-tight">
                {website.storeName}
              </h1>
              <p className="mt-3 text-base sm:text-xl font-medium text-white leading-relaxed max-w-2xl mx-auto">
                {website.tagline}
              </p>
            </div>
          </div>
        </section>

        {/* 2. PHARMACY LOGO & IDENTITY CARD */}
        <section className="relative z-10 -mt-16 sm:-mt-20 pb-10">
          <div className="max-w-5xl mx-auto px-4 sm:px-6">
            <div className="rounded-3xl bg-[var(--bg-card)] border border-[var(--border-hairline)] shadow-card-elevated px-6 sm:px-10 pt-4 pb-8 text-center">
              <div className="-mt-16 sm:-mt-20 inline-flex rounded-3xl bg-white p-2.5 border-4 border-[var(--bg-card)] shadow-lg">
                <ImageWithFallback
                  src={website.logoUrl}
                  alt={`${website.storeName} logo`}
                  className="w-24 h-24 sm:w-28 sm:h-28 rounded-2xl object-contain bg-white"
                />
              </div>

              <div className="mt-4">
                <p className="text-sm sm:text-base font-medium text-[var(--text-secondary)]">
                  <span className={`font-bold ${statusTone}`}>{openStatus.label}</span>
                  <span aria-hidden="true" className="mx-2">·</span>
                  <span>{openStatus.detail}</span>
                </p>
                <h2 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-[var(--text-main)]">
                  {website.storeName}
                </h2>
                <p className="mt-2 text-base font-medium text-[var(--text-main)] max-w-2xl mx-auto leading-relaxed">
                  {fullAddress}
                </p>
                <p className="mt-1 text-sm font-medium text-[var(--text-secondary)]">
                  Proprietor: <strong className="font-bold text-[var(--text-main)]">{website.ownerName}</strong>
                </p>
              </div>

              <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={handleSaveContact}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-xl bg-[var(--color-primary)] text-white hover:opacity-90 cursor-pointer min-h-[44px]"
                >
                  <UserPlus className="w-4 h-4" />
                  Save Contact
                </button>
                <button
                  type="button"
                  onClick={handleShare}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-main)] hover:bg-[var(--bg-subtle)] cursor-pointer min-h-[44px]"
                >
                  <Share2 className="w-4 h-4 text-[var(--color-primary)]" />
                  Share Card
                </button>
                <button
                  type="button"
                  onClick={() => setShowQrModal(true)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-main)] hover:bg-[var(--bg-subtle)] cursor-pointer min-h-[44px]"
                >
                  <QrCode className="w-4 h-4 text-[var(--color-primary)]" />
                  QR Code
                </button>
                <PWAInstallButton variant="secondary" />
                <button
                  type="button"
                  onClick={onToggleDark}
                  className="inline-flex items-center justify-center p-2.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-main)] hover:bg-[var(--bg-subtle)] cursor-pointer min-h-[44px] min-w-[44px]"
                  aria-label="Toggle dark mode"
                >
                  {darkMode ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* 3. ALL SOCIAL MEDIA & CONTACT DETAILS WITH OFFICIAL ICONS */}
        <section id="contact-social" className="scroll-mt-20 py-12 sm:py-14">
          <div className="max-w-6xl mx-auto px-4 sm:px-6">
            <div className="text-center max-w-2xl mx-auto mb-8">
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-[var(--text-main)]">
                Contact &amp; Social Media
              </h2>
              <p className="mt-2 text-base font-medium text-[var(--text-secondary)]">
                Connect with {website.storeName} directly on phone, WhatsApp, email, maps, or our official social channels.
              </p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
              {socialCards.map((item) => (
                <a
                  key={item.label}
                  href={item.href}
                  target={item.external ? '_blank' : undefined}
                  rel={item.external ? 'noopener noreferrer' : undefined}
                  className="group rounded-2xl bg-[var(--bg-card)] border border-[var(--border-hairline)] p-5 flex items-center gap-4 hover:border-[var(--color-primary)]/60 shadow-card-soft transition-colors min-h-[84px]"
                >
                  <div className="shrink-0 group-hover:scale-105 transition-transform">{item.icon}</div>
                  <div className="min-w-0">
                    <p className="font-display text-base font-bold text-[var(--text-main)] truncate">
                      {item.label}
                    </p>
                    <p className="text-sm font-medium text-[var(--text-secondary)] truncate">{item.sub}</p>
                  </div>
                </a>
              ))}
            </div>
          </div>
        </section>

        {/* 4. PHARMACY LICENCE DETAILS (Licence No. + Licence Image) */}
        <section id="licences" className="scroll-mt-20 py-14 sm:py-16 bg-[var(--bg-card)] border-y border-[var(--border-hairline)]">
          <div className="max-w-6xl mx-auto px-4 sm:px-6">
            <div className="max-w-3xl mb-8">
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-[var(--text-main)]">
                Pharmacy Drug Licence Details
              </h2>
              <p className="mt-2 text-base font-medium text-[var(--text-secondary)]">
                Licence numbers and document previews uploaded by the pharmacy proprietor. Click any licence image to view full size.
              </p>
            </div>

            {visibleLicences.length === 0 ? (
              <p className="text-base text-[var(--text-secondary)]">No licence records published yet.</p>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {visibleLicences.map((lic) => (
                  <div
                    key={lic.licenceId}
                    className="rounded-2xl bg-[var(--bg-canvas)] border border-[var(--border-hairline)] overflow-hidden grid grid-cols-1 sm:grid-cols-12 items-stretch"
                  >
                    {/* Licence Image */}
                    <button
                      type="button"
                      onClick={() =>
                        lic.imageUrl &&
                        setLightboxImage({
                          title: `${lic.formNumber} — ${lic.licenceNumber}`,
                          description: lic.licenceType,
                          url: lic.imageUrl,
                        })
                      }
                      className="sm:col-span-5 relative bg-[var(--bg-subtle)] min-h-[220px] sm:min-h-full overflow-hidden group cursor-pointer"
                    >
                      <ImageWithFallback
                        src={lic.imageUrl}
                        alt={`${lic.formNumber} drug licence document preview`}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        fallbackLabel="Licence document preview"
                      />
                      {lic.imageUrl && (
                        <div className="absolute bottom-3 right-3 inline-flex items-center gap-1 rounded-lg bg-slate-950/75 text-white text-xs font-medium px-2.5 py-1.5">
                          <ZoomIn className="w-3.5 h-3.5" /> Zoom
                        </div>
                      )}
                    </button>

                    {/* Licence Details */}
                    <div className="sm:col-span-7 p-6 flex flex-col justify-between gap-4">
                      <div>
                        <p className="text-sm font-semibold text-[var(--color-primary)]">
                          {lic.formNumber} · {lic.verificationStatus === 'admin_verified' ? 'Store Reviewed' : lic.verificationStatus === 'renewal_due' ? 'Renewal Due' : 'Sample Placeholder'}
                        </p>
                        <h3 className="mt-1 font-display text-xl font-bold text-[var(--text-main)] leading-snug">
                          {lic.licenceType}
                        </h3>
                        <div className="mt-3 rounded-xl bg-[var(--bg-card)] border border-[var(--border-hairline)] px-4 py-3">
                          <p className="text-sm font-semibold text-[var(--text-secondary)]">Licence Number</p>
                          <p className="font-mono-data text-base font-bold text-[var(--text-main)] mt-0.5 break-all">
                            {lic.licenceNumber}
                          </p>
                        </div>
                      </div>

                      <dl className="space-y-2 text-[15px]">
                        <div className="flex justify-between gap-3">
                          <dt className="font-semibold text-[var(--text-secondary)]">Holder:</dt>
                          <dd className="font-semibold text-[var(--text-main)] text-right">{lic.holderName || website.storeName}</dd>
                        </div>
                        <div className="flex justify-between gap-3">
                          <dt className="font-semibold text-[var(--text-secondary)]">Valid Till:</dt>
                          <dd className="font-mono-data font-bold text-[var(--text-main)]">{formatShortDate(lic.expiryDate)}</dd>
                        </div>
                        <p className="pt-2 border-t border-[var(--border-hairline)] text-sm font-medium text-[var(--text-secondary)]">
                          {lic.issuingAuthority}
                        </p>
                      </dl>
                    </div>
                  </div>
                ))}
              </div>
            )}
            <p className="mt-5 text-sm font-medium text-[var(--text-secondary)]">
              Note: Displaying licence details here is informational only and is not equivalent to official government verification.
            </p>
          </div>
        </section>

        {/* 5. REGISTERED PHARMACIST NAME & PHOTO */}
        <section className="py-14 sm:py-16">
          <div className="max-w-6xl mx-auto px-4 sm:px-6">
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[var(--text-main)] mb-8">
              Registered Pharmacist
            </h2>
            {visiblePharmacists.length === 0 ? (
              <p className="text-base text-[var(--text-secondary)]">No pharmacist profile published yet.</p>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {visiblePharmacists.map((ph) => (
                  <div
                    key={ph.pharmacistId}
                    className="rounded-3xl bg-[var(--bg-card)] border border-[var(--border-hairline)] p-6 sm:p-7 flex flex-col sm:flex-row items-center sm:items-start gap-6 shadow-card-soft"
                  >
                    <ImageWithFallback
                      src={ph.photoUrl}
                      alt={ph.fullName}
                      className="w-32 h-32 sm:w-36 sm:h-36 rounded-2xl object-cover object-top shrink-0 border border-[var(--border-hairline)]"
                    />
                    <div className="text-center sm:text-left">
                      <p className="text-sm font-semibold text-[var(--color-primary)]">
                        {ph.qualification || 'Registered Pharmacist'} · {ph.workingStatus || 'Active'}
                      </p>
                      <h3 className="mt-1 font-display text-2xl font-bold text-[var(--text-main)]">
                        {ph.fullName}
                      </h3>
                      <p className="mt-1.5 font-mono-data text-sm font-semibold text-[var(--text-main)]">
                        Reg. No: {ph.registrationNumber}
                      </p>
                      {ph.registrationCouncil && (
                        <p className="text-sm font-medium text-[var(--text-secondary)] mt-0.5">{ph.registrationCouncil}</p>
                      )}
                      {ph.description && (
                        <p className="mt-3 text-base font-medium text-[var(--text-secondary)] leading-relaxed">
                          {ph.description}
                        </p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* 6. MEDICINE CATEGORIES */}
        <section id="categories" className="scroll-mt-20 py-14 sm:py-16 bg-[var(--bg-card)] border-y border-[var(--border-hairline)]">
          <div className="max-w-6xl mx-auto px-4 sm:px-6">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
              <div>
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-[var(--text-main)]">
                  Medicine Categories
                </h2>
                <p className="mt-2 text-base font-medium text-[var(--text-secondary)]">
                  Tap any category to filter the medicine list below.
                </p>
              </div>
              <button
                type="button"
                onClick={() => jumpToCategory('All')}
                className="text-sm font-semibold text-[var(--color-primary)] hover:underline cursor-pointer self-start"
              >
                Show All Medicines →
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
              {visibleCategories.map((cat) => {
                const count = visibleMedicines.filter((m) => m.category === cat.name).length;
                return (
                  <button
                    key={cat.categoryId}
                    type="button"
                    onClick={() => jumpToCategory(cat.name)}
                    className="group text-left rounded-2xl overflow-hidden bg-[var(--bg-canvas)] border border-[var(--border-hairline)] hover:border-[var(--color-primary)]/60 transition-colors cursor-pointer"
                  >
                    <div className="aspect-[4/3] bg-[var(--bg-subtle)] overflow-hidden">
                      <ImageWithFallback
                        src={cat.imageUrl}
                        alt={cat.name}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    </div>
                    <div className="p-3.5">
                      <h3 className="font-display text-sm font-bold text-[var(--text-main)] leading-snug">
                        {cat.name}
                      </h3>
                      <p className="mt-1 text-sm font-medium font-mono-data text-[var(--text-secondary)]">
                        {count} item{count === 1 ? '' : 's'}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* 7. SOME PRODUCTS CATEGORY-WISE */}
        <section className="py-14 sm:py-16">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-10">
            <div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-[var(--text-main)]">
                Products by Category
              </h2>
              <p className="mt-2 text-base font-medium text-[var(--text-secondary)]">
                Popular items grouped category-wise for quick browsing.
              </p>
            </div>

            {categoryGroups.map(([catName, items]) => (
              <div key={catName} className="space-y-4">
                <div className="flex items-center justify-between gap-4 pb-2 border-b border-[var(--border-hairline)]">
                  <h3 className="font-display text-xl font-bold text-[var(--text-main)]">{catName}</h3>
                  <button
                    type="button"
                    onClick={() => jumpToCategory(catName)}
                    className="text-sm font-semibold text-[var(--color-primary)] hover:underline cursor-pointer"
                  >
                    View all ({items.length})
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  {items.slice(0, 4).map((med) => {
                    const expired = isExpiredDate(med.expiryDate);
                    const statusLabel = expired
                      ? 'Expired'
                      : med.availableQuantity <= 0
                        ? 'Out of Stock'
                        : med.availableQuantity <= (stockMeta.lowStockThreshold ?? 10)
                          ? 'Limited Stock'
                          : 'Available';
                    const tone =
                      statusLabel === 'Available'
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : statusLabel === 'Limited Stock'
                          ? 'text-amber-700 dark:text-amber-400'
                          : 'text-red-700 dark:text-red-400';

                    return (
                      <div
                        key={med.medicineId}
                        className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-hairline)] p-5 flex flex-col justify-between gap-4"
                      >
                        <div>
                          <p className="text-sm font-medium text-[var(--text-secondary)]">
                            {med.manufacturer || '—'}
                            {med.prescriptionRequired ? ' · Rx' : ''}
                          </p>
                          <h4 className="mt-1 font-display text-base font-bold text-[var(--text-main)] leading-snug">
                            {med.medicineName}
                          </h4>
                          <p className="mt-1 text-sm font-medium text-[var(--text-secondary)] line-clamp-2">
                            {med.composition || med.genericName || med.packSize || ''}
                          </p>
                        </div>

                        <div className="pt-3 border-t border-[var(--border-hairline)] flex items-end justify-between gap-2">
                          <div>
                            <p className={`text-sm font-semibold ${tone}`}>{statusLabel}</p>
                            <p className="font-mono-data text-base font-bold text-[var(--text-main)] mt-0.5">
                              {med.mrp ? `₹${Number(med.mrp).toFixed(2)}` : 'Ask MRP'}
                            </p>
                          </div>
                          <a
                            href={`https://wa.me/${whatsappNum}?text=${encodeURIComponent(`Hello, please confirm stock for ${med.medicineName}.`)}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[var(--bg-subtle)] text-sm font-semibold text-[var(--text-main)] hover:opacity-90"
                            aria-label={`Ask about ${med.medicineName} on WhatsApp`}
                          >
                            <WhatsAppIcon className="w-4 h-4" />
                            Ask
                          </a>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* 8. COMPLETE SEARCHABLE MEDICINE LIST */}
        <MedicineDirectory
          medicines={medicines}
          stockMeta={stockMeta}
          contact={contact}
          disclaimer={website.medicineDisclaimer}
          initialCategory={selectedCategory}
        />

        {/* Store Gallery (Compact visual strip) */}
        {visibleGallery.length > 0 && (
          <section className="py-14 sm:py-16">
            <div className="max-w-6xl mx-auto px-4 sm:px-6">
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-[var(--text-main)] mb-6">
                Store Gallery
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
                {visibleGallery.map((img) => (
                  <button
                    key={img.imageId}
                    type="button"
                    onClick={() => setLightboxImage({ title: img.title, description: img.description, url: img.imageUrl })}
                    className="text-left rounded-2xl overflow-hidden bg-[var(--bg-card)] border border-[var(--border-hairline)] cursor-pointer group"
                  >
                    <div className="aspect-[4/3] overflow-hidden bg-[var(--bg-subtle)]">
                      <ImageWithFallback
                        src={img.imageUrl}
                        alt={img.title}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    </div>
                    <p className="p-4 font-display text-base font-semibold text-[var(--text-main)]">{img.title}</p>
                  </button>
                ))}
              </div>
            </div>
          </section>
        )}
      </main>

      {/* 9. CLEAN, SUPER-READABLE FOOTER */}
      <footer className="bg-[var(--bg-card)] border-t border-[var(--border-hairline)] pt-14 pb-8">
        <div className="max-w-6xl mx-auto px-4 sm:px-6">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-10 pb-10 border-b border-[var(--border-hairline)]">
            {/* Store Summary */}
            <div className="md:col-span-5 space-y-4">
              <div className="flex items-center gap-3">
                <ImageWithFallback
                  src={website.logoUrl}
                  alt={website.storeName}
                  className="w-12 h-12 rounded-xl object-contain bg-white border border-[var(--border-hairline)] p-1"
                />
                <h3 className="font-display text-xl font-bold text-[var(--text-main)]">{website.storeName}</h3>
              </div>
              <p className="text-[15px] font-medium text-[var(--text-secondary)] leading-relaxed">{website.description}</p>
              <div className="flex items-center flex-wrap gap-3 pt-1">
                <a href={`tel:${contact.phone.replace(/\s+/g, '')}`} aria-label="Call"><PhoneBrandIcon className="w-7 h-7" /></a>
                <a href={`https://wa.me/${whatsappNum}`} target="_blank" rel="noopener noreferrer" aria-label="WhatsApp"><WhatsAppIcon className="w-7 h-7" /></a>
                <a href={`mailto:${contact.email}`} aria-label="Email"><GmailBrandIcon className="w-7 h-7" /></a>
                {contact.instagramUrl && <a href={sanitizeUrl(contact.instagramUrl)} target="_blank" rel="noopener noreferrer" aria-label="Instagram"><InstagramIcon className="w-7 h-7" /></a>}
                {contact.facebookUrl && <a href={sanitizeUrl(contact.facebookUrl)} target="_blank" rel="noopener noreferrer" aria-label="Facebook"><FacebookIcon className="w-7 h-7" /></a>}
                {contact.youtubeUrl && <a href={sanitizeUrl(contact.youtubeUrl)} target="_blank" rel="noopener noreferrer" aria-label="YouTube"><YouTubeIcon className="w-7 h-7" /></a>}
                {contact.twitterUrl && <a href={sanitizeUrl(contact.twitterUrl)} target="_blank" rel="noopener noreferrer" aria-label="X (Twitter)"><TwitterXIcon className="w-7 h-7" /></a>}
                <a href={sanitizeUrl(contact.googleMapsUrl)} target="_blank" rel="noopener noreferrer" aria-label="Google Maps"><GoogleMapsIcon className="w-7 h-7" /></a>
              </div>
            </div>

            {/* Opening Hours */}
            <div className="md:col-span-4">
              <h4 className="font-display text-base font-bold text-[var(--text-main)] flex items-center gap-2 mb-4">
                <Clock className="w-4 h-4 text-[var(--color-primary)]" />
                Opening Hours
              </h4>
              <dl className="space-y-1.5 text-sm">
                {WEEK_ORDER.map((day) => {
                  const slot = workingHours.days?.[day];
                  return (
                    <div key={day} className="flex justify-between gap-3">
                      <dt className="capitalize text-[var(--text-main)]">{day}</dt>
                      <dd className="font-mono-data text-[var(--text-secondary)]">
                        {!workingHours.isConfigured || !slot
                          ? 'Not set'
                          : slot.closed
                            ? 'Closed'
                            : `${slot.open} – ${slot.close}`}
                      </dd>
                    </div>
                  );
                })}
              </dl>
            </div>

            {/* Contact Info */}
            <div className="md:col-span-3 space-y-3 text-[15px]">
              <h4 className="font-display text-base font-bold text-[var(--text-main)] mb-4">Address &amp; Contact</h4>
              <p className="font-medium text-[var(--text-secondary)] leading-relaxed flex items-start gap-2">
                <MapPin className="w-4 h-4 text-[var(--color-primary)] shrink-0 mt-1" />
                <span>{fullAddress}</span>
              </p>
              <p className="font-mono-data font-bold text-[var(--text-main)]">{contact.phone}</p>
              <p className="font-medium text-[var(--text-secondary)] break-all">{contact.email}</p>
              <a
                href={sanitizeUrl(contact.googleMapsUrl)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[var(--color-primary)] font-semibold hover:underline"
              >
                Open Google Maps <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>

          {/* Policies Accordion */}
          <div className="py-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              { key: 'rx', title: 'Prescription Policy', body: website.prescriptionDisclaimer },
              { key: 'med', title: 'Stock Disclaimer', body: website.medicineDisclaimer },
              { key: 'privacy', title: 'Privacy Policy', body: website.privacyPolicy },
              { key: 'terms', title: 'Terms & Conditions', body: website.termsConditions },
            ].map((pol) => {
              const isOpen = openPolicy === pol.key;
              return (
                <div key={pol.key} className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)]">
                  <button
                    type="button"
                    onClick={() => setOpenPolicy(isOpen ? null : pol.key)}
                    className="w-full px-4 py-2.5 flex items-center justify-between text-sm font-medium text-[var(--text-main)] cursor-pointer"
                  >
                    <span>{pol.title}</span>
                    <ChevronDown className={`w-4 h-4 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                  </button>
                  {isOpen && (
                    <p className="px-4 pb-3.5 pt-2.5 border-t border-[var(--border-hairline)] text-sm font-medium text-[var(--text-secondary)] leading-relaxed">
                      {pol.body}
                    </p>
                  )}
                </div>
              );
            })}
          </div>

          <div className="pt-6 border-t border-[var(--border-hairline)] flex flex-col sm:flex-row items-center justify-between gap-3 text-sm font-medium text-[var(--text-secondary)]">
            <p className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[var(--color-primary)]" />
              <span>© {new Date().getFullYear()} {website.storeName}. All rights reserved.</span>
            </p>
            <span>{website.city}, {website.state}</span>
          </div>
        </div>
      </footer>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-16 pb-safe bg-[var(--bg-card)]/95 backdrop-blur-md border-t border-[var(--border-hairline)] grid grid-cols-4 no-print"
      >
        <a href="#top" className="flex flex-col items-center justify-center gap-1 text-[11px] font-semibold text-[var(--text-main)]">
          <Home className="w-5 h-5 text-[var(--color-primary)]" /> Home
        </a>
        <a href="#contact-social" className="flex flex-col items-center justify-center gap-1 text-[11px] font-medium text-[var(--text-secondary)]">
          <PhoneCall className="w-5 h-5" /> Contact
        </a>
        <a href="#licences" className="flex flex-col items-center justify-center gap-1 text-[11px] font-medium text-[var(--text-secondary)]">
          <FileCheck2 className="w-5 h-5" /> Licences
        </a>
        <a href="#medicines" className="flex flex-col items-center justify-center gap-1 text-[11px] font-medium text-[var(--text-secondary)]">
          <Pill className="w-5 h-5" /> Medicines
        </a>
      </nav>

      {/* QR Code Modal */}
      {showQrModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setShowQrModal(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-[var(--bg-card)] border border-[var(--border-hairline)] p-6 shadow-2xl max-h-[92vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display text-lg font-bold text-[var(--text-main)]">Store QR Code</h3>
              <button type="button" onClick={() => setShowQrModal(false)} className="p-2 rounded-lg hover:bg-[var(--bg-subtle)] cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <QRStandeeStudio website={website} contact={contact} compact />
          </div>
        </div>
      )}

      {/* Lightbox for Licence Image & Gallery */}
      {lightboxImage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setLightboxImage(null)}
        >
          <div
            className="max-w-3xl w-full rounded-2xl overflow-hidden bg-[var(--bg-card)] border border-[var(--border-hairline)] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="relative bg-slate-950">
              <img
                src={lightboxImage.url}
                alt={lightboxImage.title}
                referrerPolicy="no-referrer"
                className="w-full max-h-[75vh] object-contain"
              />
              <button
                type="button"
                onClick={() => setLightboxImage(null)}
                className="absolute top-3 right-3 p-2 rounded-full bg-black/70 text-white hover:bg-black cursor-pointer"
                aria-label="Close image"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4">
              <h4 className="font-display text-lg font-bold text-[var(--text-main)]">{lightboxImage.title}</h4>
              {lightboxImage.description && (
                <p className="mt-1 text-sm text-[var(--text-secondary)]">{lightboxImage.description}</p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
