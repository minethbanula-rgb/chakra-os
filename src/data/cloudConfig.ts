/** Whether this build has a Firebase project. Kept apart from cloud.ts so local builds never load Firebase. */
const env = import.meta.env;
export const cloudConfigured = !!(env.VITE_FIREBASE_API_KEY && env.VITE_FIREBASE_PROJECT_ID && env.VITE_FIREBASE_APP_ID);
