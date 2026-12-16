# Product spec: Gear Tracker v1

## 1. Problem
A camera rental company records gear going out and coming back by hand in a diary. When it is busy, staff cannot tell what went with which client, whether a set came back complete, or who collected it. Items go missing and nobody can prove where.

## 2. Goal
At any moment, anyone in the office can see: what is out, with which client, on which shoot, collected by whom, due when, and what has not come back. Check-out and check-in take seconds and cannot be skipped silently.

## 3. Users
- **Counter staff** (many, not technical): scan gear out and in on a phone.
- **Admin / owner** (few): manage items, kits, clients, labels, see reports.

## 4. Principles
Fast over fancy. Works with bad signal. Hard to do the wrong thing. Everything is recorded: who, what, when.

## 5. Scope v1
In: login and roles, items, kits, clients, jobs (shoots), check-out by scan, check-in by scan, missing/overdue list, scan history, label printing (QR), NFC tag linking and reading, offline queue, photos on return for damage, CSV import of items.
Out (later): GPS trackers, UHF RFID readers, online booking by customers, invoicing/GST, payments, e-signature, maintenance scheduling.

## 6. Identifiers and labels
- Every item has an `asset_tag` like `GR-000123` (unique, never reused).
- QR codes encode only the asset tag (`GR-000123`), not a URL.
- Labels also print the tag as readable text, plus the item name.
- An item may also have an `nfc_uid`. Scanning either finds the same item.
- Serial number and photo are stored per item as a fallback if a label is removed.
- Kits: a kit is a named group of items that are sent together (e.g. "Camera Set A"). Scanning the kit QR (`KIT-0001`) adds all member items to the job, and check-in shows which members are not yet scanned.

## 7. Roles
- `admin`: everything.
- `staff`: view all, create/update jobs, scan out and in, add photos. Cannot delete items or clients, cannot edit scan history.

## 8. Screens (mobile)
1. **Login.**
2. **Home:** three big buttons: Send out, Check in, What's out. Small badge for overdue.
3. **Send out:**
   a. Pick or create client; enter shoot name, collector name and phone, due date.
   b. Scan items or kits (camera or NFC). Show running list with count.
   c. Scanning an item already out shows a clear error naming the client who has it.
   d. Review screen, then Confirm. Show a summary that can be shared (text) to the client.
4. **Check in:** pick the open job (or scan any item from it). Show list: green = returned, red = still out. Scan to tick off. Tap an item to mark Damaged (photo + note) or Missing. Close job only when every item is returned or marked missing.
5. **What's out:** list of open jobs, with overdue first. Tap a job to see its items and what is outstanding. Search by client, item or tag.
6. **Item detail:** status, current job, history of scans.

## 9. Screens (web admin)
Dashboard (out now, overdue, missing), Items (table, add, edit, import CSV, photo upload), Kits, Clients, Jobs (with full item list and history), Label printing (select items, generate a PDF sheet of QR labels sized for a label printer; support 50x25mm and 40x20mm), Reports (utilisation per item, items missing, jobs per client), Users.

## 10. Rules
- One open job per item (database unique index).
- Check-out requires client, shoot name, collector name, phone, due date.
- A job is `closed` only when every job_item is `returned` or `missing`.
- Marking an item `missing` sets its item status to `lost` and requires a note.
- Every scan is written to `scan_log` with user, time, method (qr, nfc, manual), and `client_event_id`.
- Manual (no scan) check-in is allowed but logged as `manual` and highlighted in reports.

## 11. Offline
Mobile caches items, kits, clients and open jobs locally. Scans and job changes are stored in a local queue and synced when online. Sync is idempotent via `client_event_id`. If two phones conflict (same item sent out twice offline), the first synced event wins; the second is flagged for admin review and the user is told.

All data access goes through the Next.js API in `apps/web`. The API checks the Neon Auth session and the user's `admin` or `staff` role on every protected route. The mobile app and web admin never connect to Postgres directly; database credentials stay server-side. Database constraints enforce invariants such as one open job per item.

Photo access is behind a small server-side storage interface with `createUploadUrl` and `getViewUrl`. The storage provider will be selected at Task 5.

## 12. Non-functional
Scan to confirmation under 1 second offline. Works on iOS 16+ and Android 10+. English UI for v1, strings kept in one place so Hindi can be added.

## 13. Acceptance test (whole product)
Send 5 cameras, 5 mattebox and 5 follow focus to Client A, with one phone in airplane mode. Return 14 of the 15 items. The system must show exactly which item is still out, with Client A, shoot, collector name and phone, and due date, and must refuse to send that item to Client B.
