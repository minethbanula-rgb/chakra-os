# Changelog

## Unreleased

- **Invitations are actually sent.** Adding someone opens a ready-written invitation to email or copy (sent directly when the mail Worker is set up). **Send invite** on a pending person renews and resends it. A refused or expired invitation now says so instead of failing silently, and accepting one opens that studio.
- **Sign out** is in the sidebar, Settings → Profile and the first-run screen, not only in Data & sync.
- **Sign-in**: clearer errors. A problem reading invitations no longer blocks sign-in, and the confirmation email still goes out when the site's domain isn't on Firebase's list.
- Only owners and admins see team controls; only owners can choose the owner role. Setting up a cloud studio no longer lists the owner twice.
- The mail Worker and Windows app accept `studio.chakravisuals.com`.

## 4.0 RC 1 (release candidate)

### Team and security
- An owner can no longer change or remove their own role, so a studio can't be left without an owner. Hand ownership to someone, and they can then change yours.
- Invitations expire after 14 days. Saving the person again renews the invite.

### Invoices
- Invoice number format is editable (Settings → Studio), e.g. `{prefix}{year}-{seq:3}`.
- Sending an invoice settles a clashing number (two people drafting offline) and freezes the studio details and template onto it. Sent invoices keep their look.
- Email invoice button (cloud studios, when the mail Worker is configured): confirms the recipient first, attaches the PDF.

### Email Worker (`worker/`)
- Cloudflare Worker (free plan) that verifies the caller's Firebase token, checks they are an owner or admin of the studio, and sends through Resend. The Resend key lives only in Worker secrets. `TEST_RECIPIENT` routes every message to one inbox on staging.

### Windows app (`desktop/`)
- Electron shell around the hosted app, built by the `Windows app` workflow when a `v*` tag is pushed and attached to a GitHub Release.

### Invoice templates and preview
- Settings → Invoices: three built-in templates (Minimal, Studio, Corporate) and your own. Editing a built-in saves a copy; the originals never change.
- Customise typeface, accent colour, header and footer layout, table style, top bar, document title, visible columns, extra fields, business details, payment instructions, bank details, terms, signature line, signature and stamp images, footer text and page numbers.
- Live A4 preview beside the editor, using sample data, a 40-line multi-page sample, or one of your real invoices. The preview is the same PDF you download.
- Invoice page: Preview button with template picker and show/hide notes, bank details and terms; Print and Download from the preview.
- Numbering format, snapshotting finalised invoices and void/correction flow are still to come (Alpha 4).

- **Cloud saves are field-level.** Editing a task or project now sends only the fields that changed, so two people editing different fields of the same record no longer overwrite each other (same field: last writer wins). New records and portal links still write the whole document.

- **Versioned backups.** Restore (Settings and first-run) goes through one migration path: partial files are completed, files from a newer version are refused with a clear message, and nothing is deleted.
- **Export CSV** (Settings → Data & sync): clients, projects, tasks, invoices, payments, income/expenses and subscriptions, one file each. Amounts are in minor units. Cells starting with `=`, `+`, `-` or `@` are escaped.

## 4.0.0-alpha.1 — 2026-12-18 (Alpha)

First 4.0 test release: core stability and product foundation.

- **About StudioOS** (Settings → About StudioOS): logo, version, release channel, maker, what the product is, where your data is stored, and a feedback link (`VITE_FEEDBACK_URL`).
- **One version source**: the version comes from `package.json` at build time; About and backups read it. The release channel (Developer Preview, Alpha, Beta, Stable) follows the version's pre-release tag.
- **Monochrome by default**: the default brand colour is now the theme's ink (near-black in light mode, near-white in dark) instead of indigo. Studios that picked a colour keep it; indigo is still a preset.
- **Offline edits are no longer reported as "Not saved"** in cloud mode. A change made without a connection shows **Pending** until Firestore confirms it, **Offline** when there is no connection and nothing waiting, and **Sync failed** only when a write is actually refused.
- **Backups** now record the app version and export time. Restore shows what the file contains before replacing anything and fills in any missing tables.
- **Team**: "This is me" is hidden in cloud mode, where "me" is always the signed-in account.
- **Faster start**: Money, Clients, Settings, Shelf time, Calendar and the client portal load on first visit (main bundle 581 KB → 458 KB). They are still precached for offline use.
- Package version corrected (was 3.1.0 while the changelog said 3.2.0).

## 3.2.0 — 2026-12-10

- **Simpler screens**: removed the dashboard widgets from Projects, Tasks and Today; projects show straight away (Board or List). Tasks: List, Board or Calendar.
- **Simpler sidebar**: Today, Projects, Tasks, Clients, Money and Settings. Money's sections are tabs on the Money pages.
- **Project pictures**: click the tile on a project to add a small picture or icon (PNG, JPG, WebP or SVG, cropped square to a 128 px PNG). It shows on cards, the list and task cards.
- Project cards are compact: picture, name, client, time in stage, due date and progress. Projects that sit past their stage limit show as a single "sitting too long" button.

## 3.1.0 — 2026-12-10

- **Cloud moves from Supabase to Firebase** (free Spark plan, never pauses): Firebase Auth with email + password and Google, Cloud Firestore with live updates and offline cache. Security is in `firestore.rules`, with emulator tests in `rules/` run by CI.
- Invitations: owners/admins add people by email; the person joins by signing in with Google or a confirmed email/password account, and gets exactly the invited role.
- Client portal pages are published as client-safe copies keyed by the link's fingerprint.
- Firebase loads only in cloud builds; local builds stay light.
- Removed: Supabase migrations, the scheduled email function and the digest/auto-reminder settings (they need a paid plan on Firebase).

## 3.0.0 — 2026-12-10

- **Standalone product**: renamed to Studio OS with no studio-specific branding; default mark uses the studio's initial and brand colour; `VITE_APP_NAME` sets the product name per deployment.
- **Shelf time**: stage history, time in stage, hold time and idle days for every project; per-stage limits with amber/red flags; new Metrics → Shelf time page; shelf widgets on Today and Projects; history on the project page. Migration 7 adds `projects.stage_log`, `stage_entered_at`, `hold_since`.
- **Customize** (Settings → Customize, stored in `workspaces.prefs`): brand colour, theme, corners, density, app name, words for projects/clients/tasks, stage and status names, priority names, hidden stages, shelf limits, task ID prefix, and modules on/off.
- **New design language**: framed light layout with a nested sidebar and counts, breadcrumbs, widget cards, and Spreadsheet / Board / Calendar / Timeline views for projects; List / Spreadsheet / Board / Calendar for tasks with task IDs, priority flags, due pills and a burndown chart. New Calendar page. Light theme by default; dark still available.
- Fix: changing a project's stage from its page can now be undone.

## 2.2.0 — 2026-11-23

- Team accounts: production build connects to the Supabase project `chakra-os-v2`; sign in with an email link.
- Profile photos: upload yours in Settings → Profile (cropped and resized automatically); owners can set teammates' photos from Team. Photos show on tasks, boards and the top bar.
- Cloud mode can import v1 data found in the browser.
- Security hardening: no logged-out access to sign-in functions; no delete rights for app users.

## 2.1.0 — 2026-11-23

- Minimal design: flat charcoal panels, neutral greys, grouped sidebar (Main menu · Money · Account), top bar with search.
- New Chakra logo mark; upload your own logo on the welcome screen or in Settings.
- Real PDF export for invoices and reports, with your logo.
- Subscriptions and clients show website favicons automatically; subscriptions can have an uploaded logo.

## 2.0.0 — 2026-11-23

Full rebuild. See README for details.

- New Today screen: my overdue / today / this week, milestones, money alerts, weekly review and month-close prompts, all-clear state.
- Navigation reduced from 10 pages to 5: Today, Work, Clients, Money, Settings. Quick add (N) with natural-language parsing and a ⌘K command palette.
- Records open in a side panel (bottom sheet on phones). Swipe right to complete, left to snooze. Undo on every change.
- Recurring tasks, checklists, project templates with dated milestones and tasks.
- Invoices: payments create income automatically; Partially paid / Paid / Overdue handled for you; void instead of delete; print to PDF; pre-written send and reminder emails.
- Progress is computed from tasks; manual percentages removed.
- Dark mode, installable PWA, works offline.
- Data: one table per record type with row-level security, realtime sync, soft deletes, offline queue. Members cannot see money.
- Client portal links stored as SHA-256 fingerprints; portal returns client-safe fields only.
- Daily digest emails and opt-in invoice reminders (Supabase Edge Function + pg_cron).
- v1 backups import directly.
- React + TypeScript + Vite + Tailwind; unit, database and browser tests in CI; Vercel previews; migrations applied by CI.
