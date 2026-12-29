/**
 * Mail Worker: sends invoice and reminder emails through Resend on behalf of a signed-in studio manager.
 *
 * Every request carries the caller's Firebase ID token. The Worker verifies it, then reads the caller's role
 * document from Firestore *with that same token*, so Firestore's own rules decide who may send for a studio.
 * The Resend key exists only as a Worker secret.
 */
export interface Env {
  RESEND_API_KEY: string;
  FIREBASE_PROJECT_ID: string;
  /** One or more site addresses, separated by commas. */
  ALLOWED_ORIGIN: string;
  FROM_ADDRESS: string;
  TEST_RECIPIENT?: string;
}

export interface SendRequest { workspaceId: string; to: string[]; subject: string; text: string; pdfBase64?: string; pdfName?: string }

const EMAIL = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/;
const MAX_PDF_BASE64 = 6_000_000; // about 4.5 MB of PDF

export function validate(body: unknown): { ok: true; value: SendRequest } | { ok: false; error: string } {
  const b = body as Partial<SendRequest> | null;
  if (!b || typeof b !== 'object') return { ok: false, error: 'Invalid request' };
  if (typeof b.workspaceId !== 'string' || !/^[\w-]{1,80}$/.test(b.workspaceId)) return { ok: false, error: 'Invalid studio' };
  if (!Array.isArray(b.to) || b.to.length < 1 || b.to.length > 5 || !b.to.every((x) => typeof x === 'string' && EMAIL.test(x) && x.length <= 254)) return { ok: false, error: 'Between 1 and 5 valid recipients are required' };
  if (typeof b.subject !== 'string' || !b.subject.trim() || b.subject.length > 200 || /[\r\n]/.test(b.subject)) return { ok: false, error: 'Invalid subject' };
  if (typeof b.text !== 'string' || !b.text.trim() || b.text.length > 20_000) return { ok: false, error: 'Invalid message' };
  if (b.pdfBase64 !== undefined && (typeof b.pdfBase64 !== 'string' || b.pdfBase64.length > MAX_PDF_BASE64 || !/^[A-Za-z0-9+/=]+$/.test(b.pdfBase64))) return { ok: false, error: 'Invalid attachment' };
  if (b.pdfName !== undefined && (typeof b.pdfName !== 'string' || !/^[\w .-]{1,100}\.pdf$/i.test(b.pdfName))) return { ok: false, error: 'Invalid attachment name' };
  return { ok: true, value: { workspaceId: b.workspaceId, to: b.to.map((x) => x.trim()), subject: b.subject.trim(), text: b.text, pdfBase64: b.pdfBase64, pdfName: b.pdfName } };
}

const b64url = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const json = (o: unknown, status = 200, extra: Record<string, string> = {}) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json', ...extra } });

export type Jwks = { keys: (JsonWebKey & { kid: string })[] };

/** Verify a Firebase ID token (RS256) against Google's published keys. Returns the user id. */
export async function verifyFirebaseToken(token: string, projectId: string, jwks: Jwks, nowSec = Math.floor(Date.now() / 1000)): Promise<{ uid: string; email?: string } | null> {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  try {
    const header = JSON.parse(new TextDecoder().decode(b64url(parts[0])));
    const claims = JSON.parse(new TextDecoder().decode(b64url(parts[1])));
    if (header.alg !== 'RS256') return null;
    const jwk = jwks.keys.find((k) => k.kid === header.kid);
    if (!jwk) return null;
    const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
    const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64url(parts[2]), new TextEncoder().encode(`${parts[0]}.${parts[1]}`));
    if (!ok) return null;
    if (claims.aud !== projectId || claims.iss !== `https://securetoken.google.com/${projectId}`) return null;
    if (typeof claims.exp !== 'number' || claims.exp < nowSec || typeof claims.iat !== 'number' || claims.iat > nowSec + 300) return null;
    if (typeof claims.sub !== 'string' || !claims.sub) return null;
    return { uid: claims.sub, email: claims.email };
  } catch { return null; }
}

async function googleKeys(): Promise<Jwks> {
  const res = await fetch('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com', { cf: { cacheTtl: 3600, cacheEverything: true } } as RequestInit);
  return res.json();
}

/** Is the caller an owner or admin of this studio? Asked of Firestore with their own token, so its rules decide. */
async function isManager(env: Env, token: string, workspaceId: string, uid: string): Promise<boolean> {
  const url = `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents/workspaces/${workspaceId}/roles/${uid}`;
  const res = await fetch(url, { headers: { authorization: `Bearer ${token}` } });
  if (!res.ok) return false;
  const doc = (await res.json()) as { fields?: { role?: { stringValue?: string } } };
  const role = doc.fields?.role?.stringValue;
  return role === 'owner' || role === 'admin';
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const origin = req.headers.get('origin') ?? '';
    const origins = env.ALLOWED_ORIGIN.split(',').map((o) => o.trim()).filter(Boolean);
    const originOk = origins.includes(origin) || /^http:\/\/localhost(:\d+)?$/.test(origin);
    const cors = { 'access-control-allow-origin': originOk ? origin : origins[0] ?? '', 'access-control-allow-headers': 'authorization, content-type', 'access-control-allow-methods': 'POST, OPTIONS', vary: 'origin' };
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (req.method !== 'POST' || new URL(req.url).pathname !== '/send') return json({ error: 'Not found' }, 404, cors);
    if (!originOk) return json({ error: 'Origin not allowed' }, 403, cors);

    const token = (req.headers.get('authorization') ?? '').replace(/^Bearer /i, '');
    const user = token ? await verifyFirebaseToken(token, env.FIREBASE_PROJECT_ID, await googleKeys()) : null;
    if (!user) return json({ error: 'Sign in again' }, 401, cors);

    let body: unknown;
    try { body = await req.json(); } catch { return json({ error: 'Invalid request' }, 400, cors); }
    const v = validate(body);
    if (!v.ok) return json({ error: v.error }, 400, cors);
    if (!(await isManager(env, token, v.value.workspaceId, user.uid))) return json({ error: 'Only owners and admins can send email' }, 403, cors);

    const test = env.TEST_RECIPIENT?.trim();
    const payload = {
      from: env.FROM_ADDRESS,
      to: test ? [test] : v.value.to,
      subject: test ? `[TEST for ${v.value.to.join(', ')}] ${v.value.subject}` : v.value.subject,
      text: v.value.text,
      attachments: v.value.pdfBase64 ? [{ filename: v.value.pdfName ?? 'invoice.pdf', content: v.value.pdfBase64 }] : undefined,
    };
    const res = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, 'content-type': 'application/json' }, body: JSON.stringify(payload) });
    if (res.status === 429) return json({ error: 'The free sending limit was reached. Try again tomorrow.' }, 429, cors);
    if (!res.ok) return json({ error: 'The email service refused the message' }, 502, cors);
    return json({ ok: true, testMode: !!test }, 200, cors);
  },
};
