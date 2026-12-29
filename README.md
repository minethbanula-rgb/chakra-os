# StudioOS

Version 4.0 Alpha 1 (Developer: Mineth Banula). See [DEVELOPMENT.md](DEVELOPMENT.md) for the 4.0 plan and how to work on the code, [ARCHITECTURE.md](ARCHITECTURE.md) for how it fits together, [ENVIRONMENT_SETUP.md](ENVIRONMENT_SETUP.md) for Firebase and environment variables, and [RELEASE_CHECKLIST.md](RELEASE_CHECKLIST.md) before shipping.

Live app: https://studio.chakravisuals.com/ (the older https://minethbanula-rgb.github.io/chakra-os/ forwards there)

Studio management software for small creative studios, built to be used by any studio, not one in particular. **Today** tells each person what to do, **Projects** and **Tasks** hold the work (board, spreadsheet, calendar and timeline views), **Shelf time** shows how long each project has been sitting in its stage, **Clients** keeps relationships and a private progress portal, **Money** turns invoices into recorded income, and **Settings → Customize** makes it the studio's own.

## Shelf time

Every project records when it entered each stage (`stage_log`, `stage_entered_at`) and when it went on hold (`hold_since`). The store adds these on every stage change, so drag-and-drop, the stage menu, imports and undo all keep the history right.

- Each open stage has a limit in days (Settings → Customize → Stages and shelf time). Projects turn amber at 75% of the limit and red once past it.
- Cards, the spreadsheet and the timeline show time in stage; the project page shows the limit, idle days, where the time went and the full history.
- **Metrics → Shelf time** lists open projects by time in stage or idle time, average days per stage against the limits, lead time to delivery and what needs a push. Today shows the projects sitting too long.
- Projects created before v3 start their history at their last edit (migration 7 backfills the same in the cloud).

## Customization (white-label)

Settings → Customize, saved per studio in `workspaces.prefs`:

- **Brand**: app name, sidebar subtitle, brand colour (presets or any hex), light/dark/system, corner style, density, week start. The studio name and logo are on the Studio tab.
- **Words**: what the studio calls projects, clients and tasks (presets: Studio, Agency, Freelance, Production).
- **Stages**: rename any stage, hide Lead or Review, and set each stage's shelf limit.
- **Tasks**: rename statuses and priorities; task ID prefix (`TSK-12`).
- **Modules**: switch Money, Subscriptions, Client portal, Templates and Milestones on or off. Nothing is deleted.

A deployment can set its own product name at build time with `VITE_APP_NAME`.

It runs in two modes from the same build:

| Mode | When | Data lives |
| --- | --- | --- |
| Local | No Firebase config set | This browser only (works offline, installable) |
| Cloud | `VITE_FIREBASE_*` set in `.env.production` | Firebase (Firestore), live for the whole team, cached offline |

## Quick start

```sh
npm ci
npm run dev          # http://localhost:5173 — local mode, pick "Explore a sample studio"
```

| Command | What it does |
| --- | --- |
| `npm run build:offline` | Build without Firebase (local mode) |
| `npm run dev` | Dev server |
| `npm run typecheck` | TypeScript, strict |
| `npm test` | Unit tests: money maths, cycle dates, quick-add parsing, v1 import, store actions, undo |
| `npm run test:rules` | Runs the Firestore security-rule tests on the Firebase emulator (needs Java 21) |
| `npm run deploy:rules` | Publishes `firestore.rules` to your Firebase project (`npx firebase-tools login` first) |
| `npx playwright test` | Browser flows at 1440 px and phone size (first run, check-in + undo, quick add, invoice → cash, portal, every screen) |
| `npm run build` | Production build into `dist/` (PWA included) |

Set `CHROME_PATH` to use an installed Chrome for Playwright instead of downloading one.

## How it's built

```
src/
  app/            Shell (sidebar, phone tab bar, shortcuts), router, cloud sign-in gate
  components/ui   Buttons, fields, side panel / bottom sheet, toasts with Undo, badges
  data/
    types.ts      Every record type — one Firestore collection each
    store.ts      Zustand store: create / update / soft-delete, batching, undo
    actions.ts    Domain actions: complete task (recurrence), record payment (+ income), templates, portal links…
    backend.ts    Local backend (localStorage, cross-tab sync)
    cloud.ts      Firebase backend (Firestore listeners, offline cache, invitations, portal publishing)
    importV1.ts   Converts a v1 "Back Up Workspace" file
  features/       today · work · clients · money · settings · portal · onboarding
  lib/            Pure logic: dates & cycles, money in minor units, invoice maths, quick-add parser
firestore.rules   Who can read and write what (tests in rules/)
e2e/              Playwright flows
```

Rules the code follows:

- Money is stored as integers in minor units (cents). No floating-point totals.
- Dates are plain `YYYY-MM-DD` in the studio's calendar; "overdue" is computed, never stored.
- Nothing is hard-deleted. Deleted records go to **Settings → Data & sync → Recently deleted**; every destructive action shows **Undo**.
- Recording a payment creates the income entry. A unique index guarantees one income entry per payment.
- Project progress = tasks done ÷ tasks (milestones when a project has no tasks). There are no manual percentages.

## Branding, PDFs and icons

- **Logo**: upload one on the welcome screen or in Settings → Studio (PNG, JPG, SVG or WebP, under 400 KB). It appears in the top bar, on invoices, in PDFs and on the client portal. Without one, the monochrome StudioOS product mark is used.
- **PDF export**: invoices (Download PDF on the invoice, or the icon in the invoice list) and reports (Money → Reports → Export PDF) download as real A4 PDF files built in the browser with jsPDF, which loads only when you export.
- **Website icons**: subscriptions and clients show their website's favicon automatically (Google's favicon service, then DuckDuckGo, then the site itself), with the first letter as a fallback. A subscription can also have an uploaded logo.

## Keyboard

`N` new task · `⌘K` / `Ctrl K` or `/` search & commands · `G` then `T` `W` `C` `M` `S` jump to Today / Work / Clients / Money / Settings · `Esc` close.

## Cloud setup (team use) — Firebase

Cloud mode uses Firebase on the free **Spark** plan: Firebase Auth (email + password and Google) and Cloud Firestore. Firebase never pauses idle projects. Without a Firebase config the app runs in local mode, saving to the browser only.

1. **Create a project** at console.firebase.google.com (Analytics optional). Stay on Spark.
2. **Authentication → Sign-in method:** enable **Email/Password** and **Google**. Under **Settings → Authorized domains**, add every address the app is opened from: `studio.chakravisuals.com` and `minethbanula-rgb.github.io`. A missing one breaks Google sign-in with `auth/unauthorized-domain`. In GitHub → Settings → Pages, wait for the domain's certificate and turn on **Enforce HTTPS**.
3. **Firestore Database → Create database** in production mode, in a region near you (e.g. `asia-south1`).
4. **Register a web app** (Project settings → Your apps → `</>`), then copy its config into `.env.production`:
   `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_MESSAGING_SENDER_ID`, `VITE_FIREBASE_APP_ID`. These are public by design; `firestore.rules` protects the data.
5. **Publish the security rules** once: `npx firebase-tools login`, then `npm run deploy:rules -- --project <project-id>`. To have CI publish them on every merge to `main`, add the repo variable `FIREBASE_PROJECT_ID` and the secret `FIREBASE_SERVICE_ACCOUNT` (a service-account JSON key with the *Firebase Rules Admin* role).
6. **First sign-in** asks you to create your studio; you become its owner. In **Settings → Team**, add people by email and role, then send them the invitation from the window that opens (your own email app, a copied message, or sent directly once the mail Worker is set up; Firebase itself sends no invitations). They join by signing in with Google, or by creating an account with that email and confirming it from the email Firebase sends.

Free-plan limits worth knowing: 50,000 reads and 20,000 writes a day, 1 GB stored. That's plenty for a small studio. Firebase's free plan sends only 5 sign-in-link emails a day, so the app uses passwords and Google instead of email links.

How the data is laid out (see `firestore.rules`):

| Path | Who |
| --- | --- |
| `workspaces/{id}` | Studio settings. Members read; owners/admins edit |
| `workspaces/{id}/roles/{uid}` | Who belongs, and their role. Only owners/admins change roles; nobody can give themselves a role |
| `workspaces/{id}/{projects, tasks, clients, …}` | Members read and write |
| `workspaces/{id}/{invoices, payments, transactions, subscriptions, portalLinks, invoiceItems}` | Owners/admins only |
| `invites/{studio}_{email}` | Readable only by that verified email; accepting gives exactly the invited role |
| `portals/{sha256(link)}` | The client-safe portal page; anyone with the link can open it, nobody can list them |

### Roles

| Role | Can |
| --- | --- |
| Owner | Everything, including managing other owners |
| Admin | Everything except changing owners |
| Member | Projects, tasks, clients, milestones. No money (enforced by the security rules, hidden in the UI) |

### Client portal

**Clients → Client portal → Create portal link** makes a random 256-bit link. Only its SHA-256 fingerprint is stored in the cloud; the link is shown once to copy, and **Replace link** turns the old one off. While an owner or admin has the app open, it keeps a public copy of the portal at `portals/{fingerprint}`. The copy holds only the studio name and logo, the client's active and delivered projects, client-visible milestones, task counts and the files link. Invoices, contacts, notes and task titles are never written there (`tests/cloud.test.ts` checks this).

## Moving from v1

v2 is served at the same address as v1, so when someone opens it in a browser that used v1, the welcome screen offers **Import my v1 data** in one click (the v1 copy is left untouched). Otherwise:

1. In v1, click **Back Up Workspace** and keep the JSON file.
2. Open v2 → **Import from v1 or a backup** on the welcome screen (or Settings → Data & sync → Restore or import v1).
3. The import shows counts and income/expense totals before replacing anything. Statuses map to the new vocabulary (Backlog → To do, In Progress → Doing, On Hold → In progress + On hold flag, Portfolio Queue → Delivered). Assignee names become team members. Paid v1 invoices get one payment record so balances are right, without adding income twice (v1 income was entered by hand).
4. In cloud mode, sign in and use **Settings → Data & sync → Upload this browser's data**. People are matched by email and never removed.
5. Keep v1 read-only for 30 days, then switch it off and rotate its publishable key.

Retired meeting records from v1 are not imported; they stay in your v1 backup file. v1's annual revenue target becomes a monthly target (÷ 12).

## Not included (by design)

- Online payment links: "Send" downloads the invoice PDF and opens your mail app with the email pre-written.
- Meeting or calendar sync.
- Scheduled emails (daily digests, automatic invoice reminders): these would need Cloud Functions, which require Firebase's paid plan.
- Not yet: time tracking, multiple studios per login (the schema is already workspace-scoped).
