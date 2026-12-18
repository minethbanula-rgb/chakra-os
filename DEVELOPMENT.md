# Developing StudioOS

## Local setup

```sh
npm ci
npm run dev            # http://localhost:5173, local mode → "Explore a sample studio"
npm run typecheck
npm test               # unit tests (money maths, invoice maths, cycles, store, version…)
npx playwright test    # browser flows, desktop + phone (set CHROME_PATH to use an installed Chrome)
npm run test:rules     # Firestore rules on the emulator (needs Java 21)
```

Work on a feature branch (`stage-N/...` or `fix/...`), open a PR into `main`, and let CI pass. `main` deploys to GitHub Pages.

## Versioning

The version lives only in `package.json`. Bump it with `npm version 4.0.0-alpha.2 --no-git-tag-version`.
The pre-release tag sets the channel shown in About: `-dev.N` → Developer Preview, `-alpha.N` → Alpha,
`-beta.N` / `-rc.N` → Beta, none → Stable. Add a `CHANGELOG.md` entry with every bump.

## Rules of the code

- Money is integers in minor units. Dates are `YYYY-MM-DD` in the studio's calendar.
- Nothing is hard-deleted; every destructive action can be undone or restored.
- Hiding a button is not authorization: anything that matters is enforced in `firestore.rules` (and, from Alpha 2, Cloud Functions).
- Keep the existing layout, navigation order and components. Change look through the tokens in `src/index.css`.
- Critical tests stay green: authentication, workspace isolation, financial maths, invoice numbering, permissions, sync, rules, migrations.

## 4.0 plan

| Release | Stage | Status |
| --- | --- | --- |
| 4.0 Alpha 1 | Core stability and product foundation | Built |
| 4.0 Alpha 2 | Cloud sync and data reliability | Built (field-level saves, offline states, migrations). Conflict-detected state not built |
| 4.0 Alpha 3 | Team management and permissions | Partly built: last-owner and invite expiry. Per-field member limits and transactional role sync not built |
| 4.0 Alpha 4 | Financial documents and invoice templates | Built: templates, preview, number format, clash renumbering on send, frozen details. Counter transaction not built |
| 4.0 Beta 1 | Transactional email (Resend) | Worker and button built; not deployed or tried with real email |
| 4.0 Beta 2 | Client portal | Existing portal only. Portal refresh while nobody is signed in is not built |
| 4.0 Beta 3 | Windows desktop app (Electron) | Shell and release workflow built; installer not yet built or run |
| 4.0 Stable | Production release | Waiting for the RC 1 sign-off in RELEASE_CHECKLIST.md |

### Stage 1 — Alpha 1 checklist

- [x] Baseline: typecheck, 35 unit tests, 24 browser flows and the production build pass on `main` (PRs #12–#14 merged).
- [x] One version source and release channel; About StudioOS dialog.
- [x] Monochrome default accent (brand); tokens match the 4.0 light/dark spec.
- [x] Offline edits shown as pending, not failed; sync badge: Synced / Saving / Pending / Offline / Sync failed.
- [x] Safer backup restore (preview counts, missing tables filled); backups carry the app version.
- [x] Cloud mode can't impersonate another member through "This is me".
- [x] Route-level code splitting.
- [x] Every screen renders without errors at desktop and phone size, light and dark.
- [ ] Connect the production build to Firebase (needs your decision, see open questions).
- [ ] Staging Firebase project + preview deployment.

### Known risks carried into later stages

| Risk | Where | Fixed in |
| --- | --- | --- |
| Invoice numbers are picked in the browser; two people creating invoices at once can get the same number | `lib/domain.ts nextInvoiceNumber` | RC 1 reduced it: a clash is renumbered when the invoice is sent. A Firestore counter transaction would remove it fully (later) |
| Every save writes the whole record (last writer wins, no conflict detection); undo can overwrite a teammate's newer edit | `data/cloud.ts saveRecords`, `store.undo` | Alpha 2 |
| Role changes, removals and invitations are synced best-effort from the browser after the member record is saved | `cloud.ts syncPeople` | Alpha 3 |
| ~~Rules allow removing or demoting the last owner; invitations never expire~~ | `firestore.rules` | Fixed in RC 1 (two owners removing each other at the same instant is still possible) |
| Any member can write any field of projects, tasks, clients and activity | `firestore.rules` | Alpha 3 |
| The client portal copy is only refreshed while an owner/admin has the app open | `cloud.ts publishPortals` | Beta 2 |
| Images (logos, avatars, project pictures) are stored as data URLs inside Firestore documents (1 MB document limit) | settings, members, projects | Kept small and compressed; files are linked (Google Drive etc.), see Zero-cost plan |

## Zero-cost plan (decided 2026-12-18)

StudioOS stays on Firebase's free **Spark** plan. No Cloud Functions and no Firebase Storage (both need Blaze).

| Need | Free approach |
| --- | --- |
| Atomic invoice numbers, payments, role changes, removals | Firestore **transactions** from the app, with `firestore.rules` checking every field (counter goes up by exactly one, number matches, last owner can't be removed). Rules are the server-side guard. |
| Sending email on demand (invites, invoices) | A small **Cloudflare Worker** (free plan) that verifies the Firebase ID token, checks the role in Firestore and calls Resend. The Resend key lives only in the Worker's secrets. |
| Scheduled reminders and digests | **Cloudflare Worker Cron Trigger** (or a scheduled GitHub Actions workflow as a fallback), working in the studio's timezone. Runs with every app closed. |
| Email | **Resend free**: 100 emails/day, 3,000/month, one verified domain. Sending pauses (no charge) if the cap is hit. |
| File uploads | No native uploads. Deliverables and design files are **linked** (Google Drive, Dropbox, Figma); logos and avatars stay as small compressed images. |
| Windows app and updates | Electron + electron-builder, updates via **GitHub Releases**. Unsigned builds show a SmartScreen warning; code signing has a cost and is decided before Stable. |
| Error monitoring | Sentry free developer plan, no client data in events. |
