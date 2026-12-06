# Roadmap

## Current security and error review
- [ ] Update vulnerable production dependencies and rerun dependency checks.
- [ ] Prevent concurrent passkey challenge replay and verify regressions.
- [ ] Exercise authenticated navigation and run the existing tests.
- [ ] Review deep security scan results (waiting for the asynchronous scan).

## Security corrections (current request)
- [x] Enforce caller permissions on certificate search, deny anonymous directory access, and isolate passkey challenges; verified 9 live database assertions and 5 WebAuthn tests. Owner can open employees; actual certificate contents remain untested because no certificates exist.

## Phase 1 (core)
- [x] Spare parts, stock movements, purchase orders
- [x] Employees & certificates with auto status
- [x] Dashboard + alerts
- [x] Email/password login + roles (admin / storekeeper / viewer)
- [x] Rename app to "E-store"

- [x] Barcode scanning for parts (find part + quick movements)
- [x] Admin can add / delete users (email+password or phone) and delete anything
- [x] Phone number + OTP (SMS) sign-in
- [x] AI-generated product photo per part; show on part pages, purchase orders and issue screen
- [x] AI across the whole app: chat assistant, invoice reading, purchase suggestions, daily smart summary
- [x] Cashier-style sales invoice: scan/select parts, customer, VAT % (default 14) + discount %, print/download, deducts stock via the ledger
- [x] Protected immutable owner admin account (`sapet1980@gmail.com`) + Fingerprint / Face ID (WebAuthn Passkey) sign-in
- [x] Per-item variable discount % on sales invoices (cart, summary, DB calculation, print view)
- [x] Employee certificates as PDF or Word (.docx/.doc) with deep search outside and inside file contents
- [x] In-app notepad & reminders (with optional day/date or without date)
- [x] Landing page at `/` (app overview + sign-in call to action) instead of a bare redirect to the dashboard
- [ ] Internal team chat between employees inside the app
- [ ] WhatsApp Business integration: connect WhatsApp number, map employee WhatsApp numbers, and receive orders/requests inside the app

## Open (Phase 1)
- [ ] Employee folder polish: show photo avatar in the list + profile, and "download all as one PDF" (AI cert reading + photo upload are done; pdf-lib is installed but unused)
- [ ] Barcode scan session for in/out of warehouse: scan many items, +/- quantities
- [ ] Review Google / AI search appearance, fix issues, report realistic ranking opportunities (needs publishing first)
- [ ] Connect Shopify so catalog, cart, checkout and orders run through Shopify

## Phase 2 (later)
- [ ] Daily 8 AM check + email summary to admin (needs email domain setup)
- [ ] Audit log for every change
