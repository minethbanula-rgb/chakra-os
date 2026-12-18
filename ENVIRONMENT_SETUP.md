# Environment setup

StudioOS uses three environments. Each has its own Firebase project so tests never touch real studio data.

| Environment | Firebase project | Web build | Who uses it |
| --- | --- | --- | --- |
| Development | none (local mode) or the Firestore emulator | `npm run dev` | Developer |
| Staging | a separate project, e.g. `studioos-staging` | preview deployment | Testing with fictional studios and test recipients |
| Production | the live project | GitHub Pages (`main`) | Chakra Visuals and other studios |

## Environment variables

See `.env.example`. Everything prefixed `VITE_` is compiled into the browser bundle, so only public values go there
(the Firebase web config is public by design). Server secrets (Resend API key, service accounts) go in Firebase's
secret manager or GitHub Actions secrets, never in `.env*` files, the browser or the Electron app.

| Variable | Purpose |
| --- | --- |
| `VITE_FIREBASE_*` | Firebase web config. Empty → local mode |
| `VITE_APP_NAME` | Product name for a white-label build |
| `VITE_FEEDBACK_URL` | "Send feedback" link in About |
| `VITE_RELEASE_CHANNEL` | Override the channel read from the version |

Use `.env.development.local` / `.env.staging` for non-production values; `vite build --mode staging` reads `.env.staging`.

## Firebase

Step-by-step setup (Auth, Firestore, authorized domains, deploying rules) is in the README under **Cloud setup**.
Firestore rules deploy with `npm run deploy:rules -- --project <id>`. Production rules are deployed only with explicit approval.

Coming with later stages (each documented when it lands): Cloud Functions and Storage (need the Blaze plan),
Resend sending domain with SPF/DKIM/DMARC, Electron build and update signing.
