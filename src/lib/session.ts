import { useStore } from '@/data/store';

const toast = (text: string) => window.dispatchEvent(new CustomEvent('chakra:toast', { detail: { text, tone: 'danger' } }));

/** Sign out of the cloud studio on this device and return to the sign-in screen. */
export async function signOutHere() {
  const { status } = useStore.getState().sync;
  if ((status === 'pending' || status === 'saving') && !window.confirm('Some changes on this device have not synced yet. Sign out anyway?')) return;
  try {
    const [{ signOut }, { auth }] = await Promise.all([import('firebase/auth'), import('@/data/cloud')]);
    if (!auth) return;
    await signOut(auth);
    localStorage.removeItem('chakra-workspace');
    // A fresh page drops the studio's data and live listeners from memory. Start the next person on Today.
    history.replaceState(null, '', location.pathname + location.search);
    location.reload();
  } catch (e) {
    toast(`Could not sign out: ${e instanceof Error ? e.message : String(e)}`);
  }
}
