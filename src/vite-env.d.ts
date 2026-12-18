/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />
interface ImportMetaEnv {
  readonly VITE_FIREBASE_API_KEY?: string;
  readonly VITE_FIREBASE_AUTH_DOMAIN?: string;
  readonly VITE_FIREBASE_PROJECT_ID?: string;
  readonly VITE_FIREBASE_STORAGE_BUCKET?: string;
  readonly VITE_FIREBASE_MESSAGING_SENDER_ID?: string;
  readonly VITE_FIREBASE_APP_ID?: string;
  readonly VITE_APP_NAME?: string;
  /** Where "Send feedback" in About points. Defaults to the repository's GitHub issues. */
  readonly VITE_FEEDBACK_URL?: string;
  readonly VITE_MAIL_WORKER_URL?: string;
  /** Overrides the release channel shown in About (otherwise read from the version). */
  readonly VITE_RELEASE_CHANNEL?: string;
}

/** From package.json at build time (vite.config.ts). */
declare const __APP_VERSION__: string;
