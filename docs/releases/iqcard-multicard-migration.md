# IQ Card multi-card release and rollback

## Production release gate

1. Create and verify a manual Supabase database backup and a separate copy of Storage files before applying migrations.
2. Confirm the Vercel production environment still has checkout and order emails disabled.
3. Apply the owned-card collection migration, then verify both new tables, their owner-only read policies, gift and paid-order triggers, and the historical backfills.
4. Deploy the verified application to production.
5. Check account dashboards, saved designs, profile status and public profile destinations before considering checkout separately.

The migration only adds collection tables, indexes, policies and triggers. It preserves the original registration, order, gift and profile rows. Do not run a destructive down migration.

## Rollback

If the new application has a production issue, use Vercel to roll back to the last known-good production deployment. Leave the additive database tables and rows in place; the prior app does not depend on them, and keeping them preserves customer card/order history for a later fix-forward deployment.

Restore the database or Storage backup only if data has actually been lost or corrupted and the restore has been reviewed against writes made after the backup. A full restore can replace newer customer data, so it is not the routine application rollback.
