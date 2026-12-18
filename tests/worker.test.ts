import { describe, expect, it } from 'vitest';
import { validate, verifyFirebaseToken } from '../worker/src/index';

const enc = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');
async function signed(claims: Record<string, unknown>, kid = 'k1') {
  const pair = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
  const head = enc({ alg: 'RS256', kid });
  const body = enc(claims);
  const sig = Buffer.from(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', pair.privateKey, new TextEncoder().encode(`${head}.${body}`))).toString('base64url');
  const jwk = { ...(await crypto.subtle.exportKey('jwk', pair.publicKey)), kid } as JsonWebKey & { kid: string };
  return { token: `${head}.${body}.${sig}`, jwks: { keys: [jwk] } };
}
const NOW = 1_800_000_000;
const good = { aud: 'proj', iss: 'https://securetoken.google.com/proj', sub: 'u1', iat: NOW - 10, exp: NOW + 3000, email: 'a@x.com' };

describe('mail worker', () => {
  it('accepts a valid Firebase token and rejects tampering, wrong project, expiry and unknown keys', async () => {
    const { token, jwks } = await signed(good);
    expect((await verifyFirebaseToken(token, 'proj', jwks, NOW))?.uid).toBe('u1');
    const [h, , s] = token.split('.');
    expect(await verifyFirebaseToken(`${h}.${enc({ ...good, sub: 'admin' })}.${s}`, 'proj', jwks, NOW)).toBeNull();
    expect(await verifyFirebaseToken(token, 'other', jwks, NOW)).toBeNull();
    expect(await verifyFirebaseToken(token, 'proj', jwks, NOW + 4000)).toBeNull();
    expect(await verifyFirebaseToken(token, 'proj', { keys: [{ ...jwks.keys[0], kid: 'zzz' }] }, NOW)).toBeNull();
    expect(await verifyFirebaseToken('garbage', 'proj', jwks, NOW)).toBeNull();
  });
  it('validates requests: recipients, subject injection, attachment', () => {
    const ok = { workspaceId: 'ws1', to: ['a@b.co'], subject: 'Invoice INV-1', text: 'Hello' };
    expect(validate(ok).ok).toBe(true);
    expect(validate({ ...ok, to: [] }).ok).toBe(false);
    expect(validate({ ...ok, to: Array(6).fill('a@b.co') }).ok).toBe(false);
    expect(validate({ ...ok, to: ['not-an-email'] }).ok).toBe(false);
    expect(validate({ ...ok, subject: 'Hi\r\nBcc: x@y.z' }).ok).toBe(false);
    expect(validate({ ...ok, workspaceId: '../x' }).ok).toBe(false);
    expect(validate({ ...ok, pdfBase64: 'JVBERi0=', pdfName: 'a.pdf' }).ok).toBe(true);
    expect(validate({ ...ok, pdfBase64: '<script>', pdfName: 'a.pdf' }).ok).toBe(false);
    expect(validate({ ...ok, pdfBase64: 'JVBERi0=', pdfName: '../a.exe' }).ok).toBe(false);
  });
});
