# StudioOS architecture

One React + TypeScript app (Vite, Tailwind, Zustand, React Router, Radix) runs in two modes from the same build:

| Mode | When | Data |
| --- | --- | --- |
| Local | No `VITE_FIREBASE_*` config | `localStorage` in this browser (`data/backend.ts`) |
| Cloud | Firebase config present | Cloud Firestore with its persistent offline cache (`data/cloud.ts`) |

The Windows app (Beta 3) will wrap this same build in Electron; there is no second frontend.

## Data flow

```
UI (features/*) → actions.ts (domain rules) → store.ts (Zustand: create/update/soft-delete, batch, undo)
                                              → Backend.saveRecords / saveWorkspace
Backend.subscribe (Firestore listeners) → store tables → UI
```

- `data/types.ts`: every record type; one Firestore collection each under `workspaces/{ws}/`.
- `data/store.ts`: optimistic local state, undo stack, sync status (`idle · saving · pending · offline · error`).
- `data/cloud.ts`: load, listeners, batched writes (≤400 per batch), invitations, portal publishing.
- `firestore.rules`: who can read and write what; tested in `rules/` against the emulator.
- `lib/`: pure logic (money in minor units, invoice maths, dates and cycles, quick-add parser, prefs, version).

## Security model (today)

- Membership is `workspaces/{ws}/roles/{uid}`; roles are owner, admin, member.
- Members read/write work collections; only owners/admins read/write money collections and portal links.
- Portal pages are client-safe copies at `portals/{sha256(token)}`; the token never leaves the browser.
- Roles 4.0 adds (Project Manager, Finance, Creative, Freelancer, Viewer) and all critical writes (invoice numbers,
  payments, role changes, removals) move to Cloud Functions in Alpha 2–4.

## Versioning

`package.json` → `vite.config.ts` (`__APP_VERSION__`) → `lib/version.ts` → About dialog, backups.
