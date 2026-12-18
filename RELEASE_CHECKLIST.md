# Release checklist

Before tagging any 4.0 release:

1. Version bumped in `package.json` (and lockfile), with a `CHANGELOG.md` entry listing changes that affect existing users.
2. CI green: typecheck, unit tests, build, Firestore rules tests, Playwright desktop + phone.
3. Manual pass on staging with a fictional studio (the stage's test-run checklist below).
4. Backup downloaded from production before any change to rules, data shape or migrations.
5. Firestore rules changes reviewed and deployed to staging first; production only with explicit approval.
6. No secrets in the diff (`git diff main -- '*.env*'`, search for keys).
7. Merge to `main` → GitHub Pages deploys. Check the live About dialog shows the new version.
8. Rollback: revert the merge commit on `main`; Pages redeploys the previous build. Rules: redeploy the previous `firestore.rules`.

## Alpha 1 manual test run

- [ ] Open the app, explore the sample studio, visit every screen in light and dark mode, desktop and phone.
- [ ] Settings → About StudioOS: version 4.0 Alpha 1, Alpha badge, Mineth Banula, data storage line, feedback link opens.
- [ ] Customize → Brand colour: Monochrome is selected by default; pick a colour, reload, it stays; pick Monochrome again.
- [ ] Create a project, a task, a client and an invoice; record a part payment; check the Money totals.
- [ ] Data & sync → Download backup, then Restore it: the confirmation shows counts and version.
- [ ] (Cloud build) Turn the network off, edit a task: the badge shows Pending, no "Not saved" error; reconnect: Synced.


## 4.0 RC 1 sign-off (before tagging 4.0.0)

- [ ] Merge PR #15 into main; wait for the Pages deploy.
- [ ] Production rules published in `studio-os-30c75` (firestore.rules from this release: last-owner and invite-expiry changes).
- [ ] CI green, including the Firestore rules emulator tests.
- [ ] Two-computer sync test on staging (edit offline on A, reconnect, see it on B).
- [ ] Invite a second account: accept, check an expired invite is refused.
- [ ] Back up, then "Upload this browser's data" to the cloud studio.
- [ ] Invoice: draft, preview, send, check the PDF keeps its look after changing the template.
- [ ] Mail Worker (if used): send to your own address on staging with `TEST_RECIPIENT` set.
- [ ] Tag `v4.0.0` (no suffix) to publish the Windows installer.
