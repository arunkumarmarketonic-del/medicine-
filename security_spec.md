# Security Specification — Single-Store Medical Store Digital V-Card

## 1. Data Invariants
1. Only the single verified administrator (`arunkumarmarketonic@gmail.com` with `email_verified == true` OR listed in `/adminUsers/{uid}`) may create, update, or delete any document in Firestore.
2. Public visitors can ONLY read public settings (`website`, `branding`, `contact`, `seo`, `workingHours`, `pwa`, `stockMeta`) and documents where `publicVisibility == true`.
3. Admin-only private records (`settings/googleSheets`, `adminUsers`, `activities`, `stockUpdates`, `syncLogs`, `syncConflicts`) are strictly forbidden for public or non-admin users.
4. Google OAuth access tokens are NEVER written to Firestore, `localStorage`, or `sessionStorage`.
5. Every string field is bounded with `.size()` and every document ID path variable is guarded by `isValidId()`.
6. Medicine records never permit negative `availableQuantity` or negative `mrp`.

## 2. Adversarial "Dirty Dozen" Payloads (All Rejected with PERMISSION_DENIED)
1. Unauthenticated `create` on `/medicines/med-hack`
2. Authenticated non-admin `update` on `/settings/website`
3. Email spoof (`email: 'arunkumarmarketonic@gmail.com'`, `email_verified: false`) writing `/medicines/med-1`
4. Public `get` on `/settings/googleSheets`
5. Public `list` on `/medicines` without `where('publicVisibility', '==', true)`
6. Public `list` on `/activities`
7. Public `create` on `/adminUsers/attacker` claiming `role: 'owner_admin'`
8. Admin `create` on `/medicines/med-bad` with shadow field `isRoot: true`
9. Admin `create` on `/medicines/med-bad` with negative `availableQuantity: -5`
10. Admin `create` on `/medicines/bad$id/path` failing `isValidId()`
11. Admin `create` on `/medicines/med-huge` with `medicineName` > 180 chars
12. Public `delete` on `/licences/lic-1`
