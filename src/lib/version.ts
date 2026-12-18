/* App version and release channel. The version is read from package.json at build time (vite.config.ts),
   so it is set in one place: `npm version 4.0.0-alpha.2` or an edit to package.json. */

export type ReleaseChannel = 'Developer Preview' | 'Alpha' | 'Beta' | 'Stable';

const FALLBACK = '0.0.0-dev';
export const APP_VERSION: string = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : FALLBACK;

/** 4.0.0-alpha.1 → Alpha, 4.0.0-beta.2 → Beta, 4.0.0-dev.3 or -preview → Developer Preview, 4.0.0 → Stable. */
export function channelOf(version: string, override?: string): ReleaseChannel {
  const o = override?.trim().toLowerCase();
  if (o === 'alpha') return 'Alpha';
  if (o === 'beta') return 'Beta';
  if (o === 'stable') return 'Stable';
  if (o === 'dev' || o === 'preview' || o === 'developer preview') return 'Developer Preview';
  const pre = /^\d+\.\d+\.\d+-([a-z]+)/i.exec(version)?.[1]?.toLowerCase();
  if (!pre) return 'Stable';
  if (pre === 'alpha') return 'Alpha';
  if (pre === 'beta' || pre === 'rc') return 'Beta';
  return 'Developer Preview';
}

/** 4.0.0-alpha.1 → "4.0 Alpha 1", 4.0.0 → "4.0". */
export function displayVersion(version: string): string {
  const m = /^(\d+)\.(\d+)\.(\d+)(?:-([a-z]+)\.?(\d+)?)?/i.exec(version);
  if (!m) return version;
  const [, maj, min, patch, pre, n] = m;
  const base = patch === '0' ? `${maj}.${min}` : `${maj}.${min}.${patch}`;
  if (!pre) return base;
  const label = pre.toLowerCase() === 'rc' ? 'RC' : pre[0].toUpperCase() + pre.slice(1).toLowerCase();
  return `${base} ${label}${n ? ` ${n}` : ''}`;
}

export const RELEASE_CHANNEL: ReleaseChannel = channelOf(APP_VERSION, import.meta.env.VITE_RELEASE_CHANNEL);
export const FEEDBACK_URL: string = import.meta.env.VITE_FEEDBACK_URL || 'https://github.com/minethbanula-rgb/chakra-os/issues/new';
