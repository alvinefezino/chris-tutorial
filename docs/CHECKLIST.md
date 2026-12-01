# Checklist

Legend: done and built, tested = automated test exists, config = needs your accounts or settings.

## Phase 1
- Next.js, strict TypeScript, Tailwind, Montserrat, light/dark toggle: done
- Supabase clients (browser, server, admin) and session proxy: done
- Schema: roles, permissions, profiles, audit log, students, subjects, matric registry: done
- RLS and column grants: done (not yet tested against a live database)
- Email/password sign-up and sign-in, Google sign-in code, callback route: done (config: enable providers in Supabase)
- Student verification submit and staff review with audit trail: done
- Public homepage with subjects from the database: done
- CI workflow: done (runs lint, typecheck, unit tests, build)
- Unit tests: `safeNext` only

## Phase 2a (this release)
- Subject management (add, edit, open/close, approval flag), audited by trigger: done
- Registration windows with late period, late fee amount, per-subject and per-level scope: done
- Student subject registration with window, eligibility and verification checks inside one database function: done
- Staff approval queue, student records list (search, filter, pagination) and detail view: done
- Individual extensions with required reason: done
- Student academic details (type, department, programme) captured on the verification form: done
- Student self-service profile for name, phone, photo, and academic details: done (apply migration 011)
- Unit tests: `safeNext`, `lagosInputToIso`.
- Late fee is stored and shown but not charged until the payments release.

## Phase 2b (this release)
- Tutor accounts: staff grant the tutor role to an existing registered account, assign subjects, remove the role: done
- Session proposals by tutors, approval or rejection by staff with venue or meeting link: done
- Conflict detection for tutor and venue overlap, enforced by the database for approved sessions: done
- Rescheduling and cancelling with required reason (audited by trigger): done
- Student booking, capacity, waiting list with automatic promotion, cancellation cutoff from settings: done
- Compulsory sessions auto-enrol students whose registration is approved at the time of approval: done
- Attendance: tutor-opened 6-digit check-in code, configurable window, lockout after wrong codes, duplicate prevention, manual marking, corrections with reason and log: done
- Student attendance history page: done. Tutor roster per session: done
- Digital student ID with opaque, short-lived QR token, staff scan page, revocation (reissue or staff revoke): done
- Settings table for cancellation cutoff, check-in window, lateness, lockout and token lifetime (edit via SQL for now): done
- Database coverage for sessions and attendance is included in the 127-check flow suite, passing on scratch Postgres 16 with a Supabase shim. Not yet run on Supabase itself.

## Phase 3 Finance (this release)
- Packages: single, multiple, bundle, custom carryover (per-subject pricing), discount percent, duration, level and carryover rules, subject mapping, audited edits: done
- Student Finance Centre: status per registered subject (active, expiring, expired, not subscribed), packages, payment history with clear status labels, receipt downloads, refund status: done
- Checkout with included subjects, current and new end dates, price breakdown, total payable: done
- Manual bank transfers: database-priced pending orders; students submit a bank reference and a private receipt image; billing staff confirm or reject; confirmation creates subscriptions and a receipt: built (apply migration 014 and verify on Supabase)
- Payment confirmation: only the staff-confirmation RPC can confirm a submitted bank transfer and grant access. Legacy payment records remain intact.
- Subscriptions are per subject. Expiry locks only that subject. Renewal stacks from the current end date. Booking checks the subscription in the database: done
- PDF receipts generated on the server and limited to the owner and billing staff: done
- Refunds: student request inside a configurable window, one open request per payment, staff approve or reject with reason, then record the external bank reference after sending the refund; subscriptions end when staff record completion: built
- Existing dispute records remain available; new dispute updates require an external process.
- Pending-payment cleanup: staff can mark bank transfers older than 24 hours as not completed: built
- Admin pages: packages, payments with revenue total and filter, refunds and disputes: done
- Public homepage shows available packages and prices from the database: done
- Database tests: all 129 checks in `supabase/tests/flows.sql` pass on scratch Postgres 18, including student photo upsert access, eligibility, staff-confirmed transfers, private receipt access, refunds and RLS. Supabase deployment still needs verification.
- Unit tests: price rules, receipt generation, and other application helpers.

## Public tutors page (this release)
- Public "Meet your tutors" page at `/tutors`, linked from the homepage header and footer: done
- Tutors write their own name, headline and bio at `/tutor/profile`. Editing a published profile hides it until an admin approves it again: done
- Admins can add or edit tutor names, headlines, bios, upload profile photos, and approve or hide profiles. The public page shows only name, headline, bio, photo and subjects. No emails, phone numbers or ids: done
- Admin Tutors page can promote an existing account or invite a new tutor by email; invitees set their password through `/set-password`: done (requires server-side `SUPABASE_SERVICE_ROLE_KEY` and the callback URL in Supabase Auth redirect URLs)
- Site name changed to "Chris Tutorial": done
- Public tutor visibility rules are included in the 127-check flow suite; migrations 007 and 010 are included.
- Tutor photos use the public `tutor-photos` Supabase Storage bucket and require migration 010 to be applied.

## Phase 4 Exams and results
- Admin exam management: create scheduled multiple-choice exams, add four-option questions, set correct answers and points, and publish: built (migration 012)
- Student exam access: verified students with approved subject registration and an active subject subscription can start during the scheduled window: built
- Timed one-attempt exams with auto-saved answers, server-enforced deadlines, and automatic scoring: built
- Result scores remain private until a staff member with `results.publish` publishes after exam close: built
- Admin result review and student published-results pages: built
- Exam Terminal blocks copy/cut/paste/context-menu actions, enters fullscreen where supported, and immediately auto-submits/logs a detected clipboard, tab, blur, fullscreen-exit, or page-exit event: built (browser best-effort; apply migrations through 013)
- Browser controls cannot prevent operating-system/app switching, screenshots, disabled JavaScript, or guarantee a violation beacon during page closure; do not treat Exam Terminal as proctoring or tamper-proof exam software.
- Exam eligibility, access control, and publication timing are covered by the 127-check flow suite, passing on scratch Postgres 16; Supabase deployment still needs verification.

## Needs your accounts or live checking
- Supabase: configure the bank account at `/admin/bank-transfer`, test student transfer submission and staff confirmation in a staging project, and set `SUPABASE_SERVICE_ROLE_KEY` on the server (Vercel) only for tutor invitations.
- Existing payments: manually reconcile any pending gateway transactions created before migration 014; historical records remain in the database.

## Known gaps in Finance
- Emailed receipts and expiry reminders wait for the messaging release (Phase 5). The Finance Centre shows an expiry warning meanwhile.
- Late registration fees are stored but not charged.
- Outstanding balances and manual transaction adjustments are not built.
- Revenue reports by date range and exports come with the Reporting Centre (Phase 6).
- A refund ends only the subscription periods created by that payment.
- Session meeting links are visible to registered students even without a subscription. Booking is what the subscription gates.

## Known gaps in Phase 2
- No notifications. Cancelled or rescheduled sessions are not messaged to students until Phase 5.
- Students who register after a compulsory session is approved are not auto-enrolled.
- No in-app QR scanner (staff use the phone camera), no settings screen.
- Tutor attendance analytics and reports come with the Reporting Centre.

## Pending
- Phase 5 Communication and AI, Phase 6 Admin and reporting, Phase 7 Reliability and production
- Two-factor authentication, password reset page, session management, app-level rate limits
- Matric registry import and auto-matching
- Integration and end-to-end tests
