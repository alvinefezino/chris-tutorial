# Chris Tutorial

Tutorial administration portal (not an LMS) for 100-level and carryover students. Next.js App Router, strict TypeScript, Tailwind CSS, Supabase (Postgres, Auth, RLS).

## Status

Phases 1 to 3 (foundation, student records, registration, tutors, scheduling, attendance, digital ID, packages, subscriptions, manual bank transfers, receipts and refunds). See `docs/CHECKLIST.md` for what is implemented, tested and pending.

## Run locally

1. Create a Supabase project. Copy `.env.example` to `.env.local` and fill in the values.
2. `npm install`
3. `npx supabase login`, `npx supabase link --project-ref YOUR_REF`, `npx supabase db push`
4. In Supabase Auth settings: enable email confirmation, enable the Google provider if you want Google sign-in, and add `http://localhost:3000/auth/callback` to the redirect URLs.
5. `npm run dev`, sign up, confirm your email.
6. Make yourself super admin by running `docs/BOOTSTRAP_ADMIN.sql` once in the SQL editor.

## Security model

- Authorization lives in the database. RLS policies call `has_permission()` and `has_role()`.
- Students cannot change `verification_status`, `matric_no`, email, roles or `is_active`. Column grants block it and only the `submit_verification` and `review_verification` functions change those fields.
- `audit_logs` is append-only (trigger) and readable only with `audit.view`.
- The service-role client (`src/lib/supabase/admin.ts`) is `server-only`. Never import it in client code.
- `src/proxy.ts` refreshes sessions and redirects signed-out users. Pages and RLS still enforce access on their own.

## Layout

- `supabase/migrations` schema, RLS, seed roles and permissions
- `src/lib` env, auth helpers, Supabase clients
- `src/app` routes: `/`, `/login`, `/register`, `/dashboard`, `/admin/verification`, `/tutor`
- `docs/ARCHITECTURE.md` authority table and decisions
- `supabase/tests` database tests (see its README)

## Tutor profiles

Staff first grant the tutor role to a registered account in `/admin/tutors`. They can then edit the public name, headline and bio, upload a JPEG, PNG or WebP profile photo (up to 5 MB), and publish or hide that profile. Apply all pending Supabase migrations, including `20261122000010_tutor_photos.sql`, to create the private photo bucket and its access policies. Photos are only readable when a tutor profile is published or by authorized tutor managers.

## Manual bank transfers

1. Apply all pending migrations, including `20261201000014_manual_bank_transfers.sql`.
2. A staff member with `admin.actions` configures the receiving account at `/admin/bank-transfer`.
3. Verified, registered students choose a package, transfer the exact amount, and submit the bank reference plus a JPEG, PNG, or WebP receipt image (maximum 5 MB).
4. Billing staff review the private receipt image and confirm or reject the submission at `/admin/payments`. A subscription and receipt are created only after staff confirmation.
5. Refunds are sent manually by staff; record the bank reference only after the refund transfer is complete.

Existing payment, subscription, receipt, refund, and dispute records are preserved. Review any older pending payments manually; the removed automatic payment callback and webhook no longer process them.
