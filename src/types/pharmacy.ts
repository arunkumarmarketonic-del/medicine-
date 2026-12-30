export type StockStatus = 'Available' | 'Limited Stock' | 'Out of Stock' | 'Expired';
export type UpdatedSource = 'Firebase_Admin' | 'Google_Sheets' | 'Bulk_Import';

export interface WebsiteSettings {
  storeName: string;
  tagline: string;
  ownerName: string;
  description: string;
  establishmentYear: string;
  address: string;
  city: string;
  district: string;
  state: string;
  pinCode: string;
  logoUrl: string;
  coverImageUrl: string;
  aboutTitle: string;
  aboutText: string;
  medicineDisclaimer: string;
  prescriptionDisclaimer: string;
  privacyPolicy: string;
  termsConditions: string;
  footerNote: string;
  headerLayout: 'classic' | 'minimal' | 'centered';
  footerLayout: 'standard' | 'compact';
  publicVisibility: boolean;
  updatedAt: string;
}

export interface BrandingSettings {
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  backgroundColor: string;
  cardColor: string;
  textColor: string;
  secondaryTextColor: string;
  fontFamily: 'Plus Jakarta Sans' | 'DM Sans' | 'Manrope' | 'Outfit';
  cardRadius: number;
  buttonRadius: number;
  shadowStyle: 'none' | 'soft' | 'elevated';
  defaultDarkMode: boolean;
  updatedAt: string;
}

export interface ContactSettings {
  phone: string;
  whatsapp: string;
  email: string;
  googleMapsUrl: string;
  websiteUrl: string;
  instagramUrl?: string;
  facebookUrl?: string;
  youtubeUrl?: string;
  twitterUrl?: string;
  updatedAt: string;
}

export interface SeoSettings {
  title: string;
  metaDescription: string;
  keywords: string;
  canonicalUrl: string;
  ogTitle: string;
  ogDescription: string;
  ogImage: string;
  businessName: string;
  updatedAt: string;
}

export interface DayHours {
  open: string;
  close: string;
  breakStart?: string;
  breakEnd?: string;
  closed: boolean;
}

export type WeekdayKey =
  | 'monday'
  | 'tuesday'
  | 'wednesday'
  | 'thursday'
  | 'friday'
  | 'saturday'
  | 'sunday';

export interface WorkingHoursSettings {
  timezone: string;
  isConfigured: boolean;
  isTemporarilyClosed: boolean;
  holidayNotice: string;
  days: Record<WeekdayKey, DayHours>;
  updatedAt: string;
}

export interface PwaSettings {
  appName: string;
  shortName: string;
  description: string;
  themeColor: string;
  backgroundColor: string;
  updatedAt: string;
}

export interface StockMetaSettings {
  lastStockUpdatedAt: string;
  nextReviewDate: string;
  reviewFrequencyDays: number;
  lowStockThreshold: number;
  showBatchPublicly: boolean;
  showCommercialRatesPublicly: boolean;
  updatedAt: string;
}

export interface GoogleSheetsConfig {
  spreadsheetId: string;
  spreadsheetName: string;
  spreadsheetUrl: string;
  sheetName: string;
  connectedEmail: string;
  lastSyncedAt: string;
  syncStatus: 'connected' | 'disconnected' | 'error';
  syncSchedule: 'manual' | 'daily' | 'weekly';
  nextScheduledSync: string;
  updatedAt: string;
}

export interface Licence {
  licenceId: string;
  licenceNumber: string;
  licenceType: string;
  formNumber: string;
  holderName?: string;
  issuingAuthority?: string;
  issueDate?: string;
  expiryDate?: string;
  premisesAddress?: string;
  documentUrl?: string;
  imageUrl?: string;
  verificationStatus?: 'pending_review' | 'admin_verified' | 'renewal_due';
  publicVisibility: boolean;
  displayOrder?: number;
  updatedAt: string;
}

export interface Pharmacist {
  pharmacistId: string;
  fullName: string;
  photoUrl?: string;
  registrationNumber: string;
  registrationCouncil?: string;
  qualification?: string;
  workingStatus?: 'Active' | 'On Leave' | 'Inactive';
  description?: string;
  publicVisibility: boolean;
  displayOrder?: number;
  updatedAt: string;
}

export interface Medicine {
  medicineId: string;
  medicineName: string;
  brandName?: string;
  genericName?: string;
  composition?: string;
  manufacturer?: string;
  category?: string;
  strength?: string;
  dosageForm?: string;
  packSize?: string;
  availableQuantity: number;
  stockUnit?: string;
  availabilityStatus: StockStatus;
  mrp?: number;
  batchNumber?: string;
  expiryDate?: string;
  ptr?: number;
  ptc?: number;
  prescriptionRequired?: boolean;
  publicVisibility: boolean;
  updatedSource?: UpdatedSource;
  lastSyncedAt?: string;
  lastSyncedHash?: string;
  createdAt?: string;
  updatedAt: string;
}

export interface Category {
  categoryId: string;
  name: string;
  description?: string;
  imageUrl?: string;
  displayOrder?: number;
  publicVisibility: boolean;
}

export interface Manufacturer {
  manufacturerId: string;
  name: string;
  country?: string;
  publicVisibility: boolean;
}

export interface ServiceItem {
  serviceId: string;
  title: string;
  description: string;
  icon?: string;
  imageUrl?: string;
  buttonText?: string;
  buttonUrl?: string;
  publicVisibility: boolean;
  displayOrder: number;
}

export interface GalleryItem {
  imageId: string;
  title: string;
  description?: string;
  category?: string;
  imageUrl: string;
  publicVisibility: boolean;
  displayOrder: number;
}

export interface WebsiteSection {
  sectionId: string;
  title: string;
  subtitle?: string;
  description?: string;
  imageUrl?: string;
  icon?: string;
  buttonText?: string;
  buttonUrl?: string;
  backgroundColor?: string;
  textColor?: string;
  layoutType: 'centered' | 'split-left' | 'split-right' | 'banner';
  publicVisibility: boolean;
  displayOrder: number;
  isDraft?: boolean;
}

export interface NavigationItem {
  navigationId: string;
  label: string;
  href: string;
  displayOrder: number;
  publicVisibility: boolean;
}

export interface ActivityLog {
  activityId: string;
  action: string;
  module: string;
  recordId?: string;
  status: 'success' | 'warning' | 'failed';
  details?: string;
  adminUid: string;
  timestamp: string;
}

export interface StockUpdateLog {
  updateId: string;
  summary: string;
  itemsUpdated: number;
  adminUid: string;
  confirmedAt: string;
}

export interface SyncLog {
  syncId: string;
  operationType: 'import' | 'export' | 'two_way' | 'create_sheet' | 'bulk_csv' | 'bulk_xlsx';
  startTime: string;
  endTime: string;
  totalRecords: number;
  successfulRecords: number;
  failedRecords: number;
  status: 'success' | 'partial' | 'failed';
  errorDetails?: string;
  adminUid: string;
}

export interface SyncConflict {
  conflictId: string;
  medicineId: string;
  medicineName: string;
  firestoreSnapshot: Partial<Medicine>;
  sheetSnapshot: Partial<Medicine>;
  status: 'pending' | 'resolved_sheet' | 'resolved_firestore';
  detectedAt: string;
}

export interface StoreBundle {
  website: WebsiteSettings;
  branding: BrandingSettings;
  contact: ContactSettings;
  seo: SeoSettings;
  workingHours: WorkingHoursSettings;
  pwa: PwaSettings;
  stockMeta: StockMetaSettings;
  licences: Licence[];
  pharmacists: Pharmacist[];
  medicines: Medicine[];
  categories: Category[];
  manufacturers: Manufacturer[];
  services: ServiceItem[];
  gallery: GalleryItem[];
  sections: WebsiteSection[];
  navigation: NavigationItem[];
}
