import { auth } from '@/data/cloud';
import { useStore } from '@/data/store';

/** Email sending needs the Cloudflare mail Worker (see worker/). Without its address the button stays hidden. */
export const MAIL_URL = import.meta.env.VITE_MAIL_WORKER_URL?.replace(/\/$/, '') ?? '';
export const mailAvailable = () => !!MAIL_URL && !!auth?.currentUser && useStore.getState().backend?.kind === 'cloud';

export interface OutgoingMail { to: string[]; subject: string; text: string; pdfBase64?: string; pdfName?: string }

/** Send through the Worker. Throws a plain-language message on failure. Only called after the person confirms. */
export async function sendMail(mail: OutgoingMail): Promise<{ testMode: boolean }> {
  const workspaceId = useStore.getState().backend?.workspaceId;
  const token = await auth?.currentUser?.getIdToken();
  if (!MAIL_URL || !workspaceId || !token) throw new Error('Email is not set up for this studio yet.');
  let res: Response;
  try {
    res = await fetch(`${MAIL_URL}/send`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, body: JSON.stringify({ workspaceId, ...mail }) });
  } catch { throw new Error('Could not reach the email service. Check your connection.'); }
  const data = (await res.json().catch(() => ({}))) as { error?: string; testMode?: boolean };
  if (!res.ok) throw new Error(data.error ?? 'The email could not be sent.');
  return { testMode: !!data.testMode };
}

export const pdfToBase64 = (buf: ArrayBuffer) => { let s = ''; const b = new Uint8Array(buf); for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(s); };
