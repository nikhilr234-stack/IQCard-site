# IQ Card production release preflight — 2 December 2026

## Source and regression checks

- Release candidate starts at production `main` commit `76a14c41819ecd2c729f4d8371c7ef990d4b05ec` and merges the latest recovery branch head `2771619`.
- Conflict resolution kept the newer production homepage, visitor analytics, and admin approval work. The merged onboarding photo upload was retained.
- Three pre-existing test assumptions were stale: Rohan is database-backed at `/rohan`; image optimizer patterns include required homepage/material assets (duplicate patterns removed); and exact-size print exports use no safety inset. The corresponding tests now check those current contracts.
- The specific commit `ad76741` could not be recovered: it is not in any local clone, fetched Git ref, reflog, unreachable commit object, or GitHub commit search result.

## Production database preflight

- Production Supabase project is `vscmmhpfuozyvangkmhq`, on the Free plan.
- The only migration file added by the recovery branch, `20261122154247_harden_paid_order_admin_helper.sql`, is already recorded in production as `20261122155018 / harden_paid_order_admin_helper`. Do not replay it. No database migration is required for this release.
- The live privilege check confirms `anon` cannot execute `public.is_current_user_admin()`, while `authenticated` and `service_role` can.
- A read-only inventory found 18 profiles (17 published, 1 draft, 10 unclaimed gifts), 14 accounts, 40 profile links, 16 profile presentations, 34 analytics events, and 0 paid orders. Rohan's `/rohan` profile is published as Rohan Biligi.
- No rows or storage objects were changed by this preflight.

## Backup and rollback

- Supabase's Free plan does not include automatic daily database backups. The connected Supabase tools do not expose a database export, and no database password or Supabase CLI is available in this workspace. A complete off-project backup was therefore not created here.
- Before any future production DDL or data migration, create and verify an off-project logical backup with the Supabase CLI using credentials entered locally (never in chat or source). Include a separate backup of Storage objects; a database dump preserves their metadata but not their bytes. Record the encrypted backup location and verify that it can be read before proceeding.
- For this source-only release, no migration is needed. If the application deployment causes a regression, roll Vercel production back to the current Ready deployment `dpl_Fm5MpQGjtTwbRKbk9cPLTCt8Kbt9` (commit `76a14c4`). No database rollback is required because this release performs no DDL or backfill.
- Production checkout remains disabled. Production has no `IQCARD_COMMERCE_ENABLED`, Razorpay, or other commerce credentials configured; do not add them as part of this release.

## Release gate

The source candidate passes the full test suite, TypeScript check, production build, and isolated PGlite payment migration rehearsal. The three focused regression tests pass. Full lint still reports two existing React effect-rule errors in `src/components/profile-vibes.tsx` and `src/features/admin/components/AdminSidebar.tsx`; those files were not changed in this release. Production promotion should wait until an off-project database backup is available.
