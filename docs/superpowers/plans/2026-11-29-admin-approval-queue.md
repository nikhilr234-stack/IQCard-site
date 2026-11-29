# Admin Approval Queue Implementation Plan

**Goal:** Put submitted profiles and approval controls above Add a client.
**Architecture:** Filter canonical clients by Review; delegate publishing to the existing server action. Add an authenticated preview route and private media endpoint using stored profile references.
**Tech Stack:** Next.js App Router, React, Supabase, Vitest.
**Spec:** docs/superpowers/specs/2026-11-29-admin-approval-queue-design.md

## Global Constraints

Recovery Preview branch only; no production deployment or database changes.

## Review Focus

- Old submissions must stay visible regardless of directory filters.
- Failed approvals stay actionable and display an error.
- Repeated clicks cannot publish twice while pending.
- Non-administrators cannot load draft previews or draft media.
- Missing profiles and media must fail closed.

## Task 1: Queue and approval feedback

- [x] Add behavior tests to AdminDashboard.test.tsx for order, filtering, pending, errors and server updates.
- [x] Run tests and observe missing queue failures.
- [x] Add ApprovalQueue.tsx, mount above AddClientPanel and style with existing palette variables.
- [x] Run dashboard tests.

## Task 2: Private review preview

- [x] Test protected loading, missing profiles, draft presentation and media authorization.
- [x] Add lib/admin/profile-preview.ts, admin/clients/[clientId]/preview/page.tsx and api/admin/profile-media/route.ts.
- [x] Allow only the new internal media URL through existing rendering helpers and disable image optimization for private admin images.
- [x] Run focused tests, TypeScript, full suite and production build with placeholder public environment when needed.
- [ ] Commit and push recovery branch; verify Preview deployment and report any signed-in verification limit.

## Verification record

- Queue: tests failed before implementation, then passed for order, old submissions, duplicate clicks, failure/retry and server updates.
- Private preview/media: 12 tests pass, including non-admin denial and foreign-owner media path rejection.
- Focused tests: 28 passed. TypeScript, targeted ESLint and production build passed.
- Full suite: 1,149 passed, 3 failed. Reproduced the same three failures on pristine commit 18e7c0f in a separate temporary baseline: next-config image localPatterns; founding-profiles rohan restoration; print/preflight warning count. These are outside this change.
- No database migrations or production settings changed. Signed-in browser approval is not yet verified.

- Independent review found ambiguous storage object keys, cover-only portrait overrides on other templates, and concurrent queue/directory approvals. Added reproducing tests, observed all fail, then corrected them. All 28 focused tests now pass; full suite retains only the same 3 baseline failures. Final TypeScript, targeted ESLint and production build pass.
