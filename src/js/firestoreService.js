import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  deleteDoc,
  query,
  where,
  limit,
  orderBy,
  writeBatch,
} from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { db, auth, storage, handleFirestoreError, OperationType } from './firebase.js';
import { DEFAULT_STORE_BUNDLE } from './defaults.js';
import { computeMedicineHash, generateId } from './helpers.js';

const byOrder = (arr) => [...arr].sort((a, b) => (a.displayOrder ?? 999) - (b.displayOrder ?? 999));

export async function loadPublicStoreData() {
  try {
    const [
      websiteSnap, brandingSnap, contactSnap, seoSnap, hoursSnap, pwaSnap, stockMetaSnap,
      licencesSnap, pharmacistsSnap, medicinesSnap, categoriesSnap, manufacturersSnap,
      servicesSnap, gallerySnap, sectionsSnap, navigationSnap,
    ] = await Promise.all([
      getDoc(doc(db, 'settings', 'website')),
      getDoc(doc(db, 'settings', 'branding')),
      getDoc(doc(db, 'settings', 'contact')),
      getDoc(doc(db, 'settings', 'seo')),
      getDoc(doc(db, 'settings', 'workingHours')),
      getDoc(doc(db, 'settings', 'pwa')),
      getDoc(doc(db, 'settings', 'stockMeta')),
      getDocs(query(collection(db, 'licences'), where('publicVisibility', '==', true), limit(50))),
      getDocs(query(collection(db, 'pharmacists'), where('publicVisibility', '==', true), limit(50))),
      getDocs(query(collection(db, 'medicines'), where('publicVisibility', '==', true), limit(500))),
      getDocs(query(collection(db, 'categories'), where('publicVisibility', '==', true), limit(100))),
      getDocs(query(collection(db, 'manufacturers'), where('publicVisibility', '==', true), limit(100))),
      getDocs(query(collection(db, 'services'), where('publicVisibility', '==', true), limit(50))),
      getDocs(query(collection(db, 'gallery'), where('publicVisibility', '==', true), limit(50))),
      getDocs(query(collection(db, 'sections'), where('publicVisibility', '==', true), limit(50))),
      getDocs(query(collection(db, 'navigation'), where('publicVisibility', '==', true), limit(20))),
    ]);

    if (!websiteSnap.exists()) {
      return { bundle: DEFAULT_STORE_BUNDLE, hasLiveDb: false };
    }

    return {
      hasLiveDb: true,
      bundle: {
        website: websiteSnap.data(),
        branding: brandingSnap.exists() ? brandingSnap.data() : DEFAULT_STORE_BUNDLE.branding,
        contact: contactSnap.exists() ? contactSnap.data() : DEFAULT_STORE_BUNDLE.contact,
        seo: seoSnap.exists() ? seoSnap.data() : DEFAULT_STORE_BUNDLE.seo,
        workingHours: hoursSnap.exists() ? hoursSnap.data() : DEFAULT_STORE_BUNDLE.workingHours,
        pwa: pwaSnap.exists() ? pwaSnap.data() : DEFAULT_STORE_BUNDLE.pwa,
        stockMeta: stockMetaSnap.exists() ? stockMetaSnap.data() : DEFAULT_STORE_BUNDLE.stockMeta,
        licences: byOrder(licencesSnap.docs.map((d) => d.data())),
        pharmacists: byOrder(pharmacistsSnap.docs.map((d) => d.data())),
        medicines: medicinesSnap.docs.map((d) => d.data()).sort((a, b) => a.medicineName.localeCompare(b.medicineName)),
        categories: byOrder(categoriesSnap.docs.map((d) => d.data())),
        manufacturers: manufacturersSnap.docs.map((d) => d.data()).sort((a, b) => a.name.localeCompare(b.name)),
        services: byOrder(servicesSnap.docs.map((d) => d.data())),
        gallery: byOrder(gallerySnap.docs.map((d) => d.data())),
        sections: byOrder(sectionsSnap.docs.map((d) => d.data()).filter((s) => !s.isDraft)),
        navigation: byOrder(navigationSnap.docs.map((d) => d.data())),
      },
    };
  } catch (error) {
    console.warn('Using default preview data:', error);
    return { bundle: DEFAULT_STORE_BUNDLE, hasLiveDb: false };
  }
}

export async function loadAdminStoreData() {
  try {
    const [
      websiteSnap, brandingSnap, contactSnap, seoSnap, hoursSnap, pwaSnap, stockMetaSnap, sheetsSnap,
      licencesSnap, pharmacistsSnap, medicinesSnap, categoriesSnap, manufacturersSnap,
      servicesSnap, gallerySnap, sectionsSnap, navigationSnap,
      activitiesSnap, stockUpdatesSnap, syncLogsSnap, conflictsSnap,
    ] = await Promise.all([
      getDoc(doc(db, 'settings', 'website')),
      getDoc(doc(db, 'settings', 'branding')),
      getDoc(doc(db, 'settings', 'contact')),
      getDoc(doc(db, 'settings', 'seo')),
      getDoc(doc(db, 'settings', 'workingHours')),
      getDoc(doc(db, 'settings', 'pwa')),
      getDoc(doc(db, 'settings', 'stockMeta')),
      getDoc(doc(db, 'settings', 'googleSheets')),
      getDocs(query(collection(db, 'licences'), limit(100))),
      getDocs(query(collection(db, 'pharmacists'), limit(100))),
      getDocs(query(collection(db, 'medicines'), limit(1000))),
      getDocs(query(collection(db, 'categories'), limit(200))),
      getDocs(query(collection(db, 'manufacturers'), limit(200))),
      getDocs(query(collection(db, 'services'), limit(100))),
      getDocs(query(collection(db, 'gallery'), limit(100))),
      getDocs(query(collection(db, 'sections'), limit(100))),
      getDocs(query(collection(db, 'navigation'), limit(50))),
      getDocs(query(collection(db, 'activities'), orderBy('timestamp', 'desc'), limit(60))),
      getDocs(query(collection(db, 'stockUpdates'), orderBy('confirmedAt', 'desc'), limit(30))),
      getDocs(query(collection(db, 'syncLogs'), orderBy('startTime', 'desc'), limit(40))),
      getDocs(query(collection(db, 'syncConflicts'), limit(100))),
    ]);

    const hasLiveDb = websiteSnap.exists();
    const bundle = hasLiveDb
      ? {
          website: websiteSnap.data(),
          branding: brandingSnap.exists() ? brandingSnap.data() : DEFAULT_STORE_BUNDLE.branding,
          contact: contactSnap.exists() ? contactSnap.data() : DEFAULT_STORE_BUNDLE.contact,
          seo: seoSnap.exists() ? seoSnap.data() : DEFAULT_STORE_BUNDLE.seo,
          workingHours: hoursSnap.exists() ? hoursSnap.data() : DEFAULT_STORE_BUNDLE.workingHours,
          pwa: pwaSnap.exists() ? pwaSnap.data() : DEFAULT_STORE_BUNDLE.pwa,
          stockMeta: stockMetaSnap.exists() ? stockMetaSnap.data() : DEFAULT_STORE_BUNDLE.stockMeta,
          licences: byOrder(licencesSnap.docs.map((d) => d.data())),
          pharmacists: byOrder(pharmacistsSnap.docs.map((d) => d.data())),
          medicines: medicinesSnap.docs.map((d) => d.data()).sort((a, b) => a.medicineName.localeCompare(b.medicineName)),
          categories: byOrder(categoriesSnap.docs.map((d) => d.data())),
          manufacturers: manufacturersSnap.docs.map((d) => d.data()).sort((a, b) => a.name.localeCompare(b.name)),
          services: byOrder(servicesSnap.docs.map((d) => d.data())),
          gallery: byOrder(gallerySnap.docs.map((d) => d.data())),
          sections: byOrder(sectionsSnap.docs.map((d) => d.data())),
          navigation: byOrder(navigationSnap.docs.map((d) => d.data())),
        }
      : DEFAULT_STORE_BUNDLE;

    return {
      bundle,
      hasLiveDb,
      googleSheetsConfig: sheetsSnap.exists() ? sheetsSnap.data() : null,
      activities: activitiesSnap.docs.map((d) => d.data()),
      stockUpdates: stockUpdatesSnap.docs.map((d) => d.data()),
      syncLogs: syncLogsSnap.docs.map((d) => d.data()),
      syncConflicts: conflictsSnap.docs.map((d) => d.data()),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, 'admin_bundle');
  }
}

export async function logActivity(action, moduleName, status, recordId = '', details = '') {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const activityId = generateId('act');
  try {
    await setDoc(doc(db, 'activities', activityId), {
      activityId,
      action: String(action).slice(0, 160),
      module: String(moduleName).slice(0, 80),
      recordId: String(recordId || '').slice(0, 128),
      status,
      details: String(details || '').slice(0, 500),
      adminUid: uid,
      timestamp: new Date().toISOString(),
    });
  } catch (e) {
    console.warn('Activity log skipped:', e);
  }
}

export async function initializeStoreInFirestore(bundle = DEFAULT_STORE_BUNDLE) {
  const uid = auth.currentUser?.uid;
  const email = auth.currentUser?.email;
  if (!uid || !email) throw new Error('Admin sign-in required.');

  const now = new Date().toISOString();
  const batch = writeBatch(db);
  batch.set(doc(db, 'adminUsers', uid), {
    uid, email, displayName: auth.currentUser?.displayName || 'Store Admin', role: 'owner_admin', createdAt: now,
  });

  ['website', 'branding', 'contact', 'seo', 'workingHours', 'pwa', 'stockMeta'].forEach((k) => {
    batch.set(doc(db, 'settings', k), { ...bundle[k], updatedAt: now });
  });
  bundle.licences.forEach((l) => batch.set(doc(db, 'licences', l.licenceId), { ...l, updatedAt: now }));
  bundle.pharmacists.forEach((p) => batch.set(doc(db, 'pharmacists', p.pharmacistId), { ...p, updatedAt: now }));
  bundle.categories.forEach((c) => batch.set(doc(db, 'categories', c.categoryId), c));
  bundle.manufacturers.forEach((m) => batch.set(doc(db, 'manufacturers', m.manufacturerId), m));
  bundle.services.forEach((s) => batch.set(doc(db, 'services', s.serviceId), s));
  bundle.gallery.forEach((g) => batch.set(doc(db, 'gallery', g.imageId), g));
  bundle.sections.forEach((sec) => batch.set(doc(db, 'sections', sec.sectionId), sec));
  bundle.navigation.forEach((nav) => batch.set(doc(db, 'navigation', nav.navigationId), nav));
  bundle.medicines.forEach((med) =>
    batch.set(doc(db, 'medicines', med.medicineId), {
      ...med,
      lastSyncedHash: computeMedicineHash(med),
      createdAt: med.createdAt || now,
      updatedAt: now,
    })
  );

  try {
    await batch.commit();
    await logActivity('Store Database Initialized', 'System', 'success', 'store-init');
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'store_init');
  }
}

export async function saveSettingDoc(settingId, payload, moduleName) {
  try {
    await setDoc(doc(db, 'settings', settingId), { ...payload, updatedAt: new Date().toISOString() });
    await logActivity(`Updated ${moduleName}`, moduleName, 'success', settingId);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `settings/${settingId}`);
  }
}

export async function saveMedicine(med) {
  const now = new Date().toISOString();
  const payload = {
    ...med,
    medicineName: String(med.medicineName || '').slice(0, 180),
    availableQuantity: Math.max(0, Number(med.availableQuantity) || 0),
    mrp: Math.max(0, Number(med.mrp) || 0),
    ptr: Math.max(0, Number(med.ptr) || 0),
    ptc: Math.max(0, Number(med.ptc) || 0),
    updatedSource: med.updatedSource || 'Firebase_Admin',
    lastSyncedHash: med.lastSyncedHash || computeMedicineHash(med),
    createdAt: med.createdAt || now,
    updatedAt: now,
  };
  try {
    await setDoc(doc(db, 'medicines', payload.medicineId), payload);
    await logActivity(`Saved medicine ${payload.medicineName}`, 'Medicines', 'success', payload.medicineId);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `medicines/${payload.medicineId}`);
  }
}

export async function batchSaveMedicines(meds, sourceLabel) {
  const chunkSize = 400;
  for (let i = 0; i < meds.length; i += chunkSize) {
    const chunk = meds.slice(i, i + chunkSize);
    const batch = writeBatch(db);
    const now = new Date().toISOString();
    chunk.forEach((m) => {
      batch.set(doc(db, 'medicines', m.medicineId), {
        ...m,
        availableQuantity: Math.max(0, Number(m.availableQuantity) || 0),
        mrp: Math.max(0, Number(m.mrp) || 0),
        ptr: Math.max(0, Number(m.ptr) || 0),
        ptc: Math.max(0, Number(m.ptc) || 0),
        createdAt: m.createdAt || now,
        updatedAt: now,
      });
    });
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'medicines/batch');
    }
  }
  await logActivity(`${sourceLabel}: ${meds.length} medicine(s)`, 'Medicines', 'success');
}

export async function saveEntityDoc(collectionName, id, data, label) {
  try {
    await setDoc(doc(db, collectionName, id), data);
    await logActivity(`Saved ${label}`, collectionName, 'success', id);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${collectionName}/${id}`);
  }
}

export async function deleteEntityDoc(collectionName, id, label) {
  try {
    await deleteDoc(doc(db, collectionName, id));
    await logActivity(`Deleted ${label}`, collectionName, 'warning', id);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `${collectionName}/${id}`);
  }
}

export async function confirmStockReview(summary, itemsUpdated, nextReviewDays) {
  const uid = auth.currentUser?.uid || 'unknown';
  const now = new Date();
  const next = new Date(now.getTime() + Number(nextReviewDays) * 86400000);
  try {
    const existingSnap = await getDoc(doc(db, 'settings', 'stockMeta'));
    const merged = {
      ...(existingSnap.exists() ? existingSnap.data() : DEFAULT_STORE_BUNDLE.stockMeta),
      lastStockUpdatedAt: now.toISOString(),
      nextReviewDate: next.toISOString().slice(0, 10),
      reviewFrequencyDays: Number(nextReviewDays),
      updatedAt: now.toISOString(),
    };
    await setDoc(doc(db, 'settings', 'stockMeta'), merged);
    const updateId = generateId('stk');
    await setDoc(doc(db, 'stockUpdates', updateId), {
      updateId,
      summary: String(summary).slice(0, 400),
      itemsUpdated: Number(itemsUpdated) || 0,
      adminUid: uid,
      confirmedAt: now.toISOString(),
    });
    await logActivity('Stock Review Confirmed', 'Stock Management', 'success', updateId, summary);
    return merged;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'stockUpdates');
  }
}

export async function recordSyncLog(log) {
  const syncId = generateId('sync');
  const full = {
    ...log,
    syncId,
    adminUid: auth.currentUser?.uid || 'unknown',
    errorDetails: String(log.errorDetails || '').slice(0, 1000),
  };
  try {
    await setDoc(doc(db, 'syncLogs', syncId), full);
    return full;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'syncLogs');
  }
}

export async function saveSyncConflict(conflict) {
  try {
    await setDoc(doc(db, 'syncConflicts', conflict.conflictId), conflict);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `syncConflicts/${conflict.conflictId}`);
  }
}

export async function deleteSyncConflict(conflictId) {
  try {
    await deleteDoc(doc(db, 'syncConflicts', conflictId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `syncConflicts/${conflictId}`);
  }
}

export async function uploadFileToStorage(file, folder) {
  const safeName = `${Date.now()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
  const path = folder === 'licences' ? `private/licences/${safeName}` : `public/${folder}/${safeName}`;
  const storageRef = ref(storage, path);
  await uploadBytes(storageRef, file);
  const url = await getDownloadURL(storageRef);
  await logActivity(`Uploaded file ${file.name}`, folder, 'success', safeName);
  return url;
}
