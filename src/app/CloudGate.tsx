import * as React from 'react';
import {
  GoogleAuthProvider, createUserWithEmailAndPassword, onAuthStateChanged, sendEmailVerification, sendPasswordResetEmail,
  getRedirectResult, signInWithEmailAndPassword, signInWithPopup, signInWithRedirect, signOut, updateProfile, type User,
} from 'firebase/auth';
import { Loader2, MailCheck } from 'lucide-react';
import { AppMark } from '@/components/Brand';
import { BUILD_APP_NAME } from '@/lib/prefs';
import { auth, cloudBackend, createStudio, myStudios, publishPortals } from '@/data/cloud';
import { initStore, useStore } from '@/data/store';
import { Button, Field, Input, Segmented } from '@/components/ui';

type Phase = { kind: 'loading' } | { kind: 'signin' } | { kind: 'create'; problem: string } | { kind: 'ready' } | { kind: 'error'; message: string };

/** Friendly words for the Firebase Auth errors people actually hit. */
export function authMessage(e: unknown): string {
  const code = (e as { code?: string })?.code ?? '';
  const map: Record<string, string> = {
    'auth/invalid-credential': 'That email and password don\'t match. Try again or reset your password.',
    'auth/wrong-password': 'That email and password don\'t match. Try again or reset your password.',
    'auth/user-not-found': 'No account with that email yet. Create one instead.',
    'auth/email-already-in-use': 'An account with this email already exists. Sign in instead.',
    'auth/weak-password': 'Use at least 8 characters for your password.',
    'auth/invalid-email': 'That email address doesn\'t look right.',
    'auth/too-many-requests': 'Too many attempts. Wait a few minutes and try again.',
    'auth/network-request-failed': 'Can\'t reach the server. Check your connection.',
    'auth/popup-closed-by-user': 'Google sign-in was closed before it finished.',
    'auth/unauthorized-domain': 'Google sign-in isn\'t allowed from ' + location.hostname + ' yet. Studio owner: add it in Firebase → Authentication → Settings → Authorized domains.',
    'auth/operation-not-allowed': 'This sign-in method is turned off. Enable it in Firebase → Authentication → Sign-in method.',
    'auth/account-exists-with-different-credential': 'This email already has an account that uses a password. Sign in with your email and password instead (use "Forgot password?" if needed).',
    'auth/popup-blocked': 'Your browser blocked the Google window. Allow pop-ups for this site, or open it in Chrome, Edge or Safari instead of an in-app browser.',
    'auth/web-storage-unsupported': 'This browser blocks the storage sign-in needs. Turn off private mode or "block all cookies", or use another browser.',
    'auth/user-disabled': 'This account has been disabled. Ask the studio owner.',
    'auth/internal-error': 'Sign-in hit a temporary problem. Try again in a moment.',
    'auth/requires-recent-login': 'Please sign in again.',
    'auth/invalid-api-key': 'This build is set up with the wrong Firebase key. Tell the studio owner.',
    'permission-denied': 'You don\'t have access to that studio.',
    'unavailable': 'Can\'t reach the server right now. Check your connection and try again.',
  };
  if (map[code]) return map[code];
  const raw = e instanceof Error ? e.message : String(e);
  // Unknown error: say what it was so it can be reported, instead of leaving people guessing.
  return code ? `Sign-in problem (${code}). ${raw.replace(/^Firebase: /, '').replace(/\s*\(auth\/[^)]+\)\.?/, '')}`.trim() : raw;
}

/** Send the confirmation email. Firebase refuses a return link to a domain that isn't on its list; the email
    matters more than the link back, so send it without one. */
export async function sendConfirmation(user: User) {
  try { await sendEmailVerification(user, { url: location.href.split('#')[0] }); }
  catch (e) {
    const code = (e as { code?: string }).code;
    if (code !== 'auth/unauthorized-continue-uri' && code !== 'auth/invalid-continue-uri') throw e;
    await sendEmailVerification(user);
  }
}

/** Cloud mode: sign in, find (or create) the studio, then load it. */
export function CloudGate({ children }: { children: React.ReactNode }) {
  const [user, setUser] = React.useState<User | null | undefined>(undefined);
  const [phase, setPhase] = React.useState<Phase>({ kind: 'loading' });
  React.useEffect(() => onAuthStateChanged(auth!, setUser), []);
  // After a Google sign-in by redirect, an error comes back here instead of from the button.
  React.useEffect(() => { getRedirectResult(auth!).catch((e) => { setPhase({ kind: 'error', message: authMessage(e) }); }); }, []);

  const open = React.useCallback(async (u: User) => {
    setPhase({ kind: 'loading' });
    try {
      const { studios, joined, problem } = await myStudios(u);
      if (!studios.length) return setPhase({ kind: 'create', problem });
      // Someone who just accepted an invitation goes to that studio, even if they have one of their own.
      const preferred = joined ?? localStorage.getItem('chakra-workspace');
      const pick = studios.find((s) => s.workspaceId === preferred) ?? studios[0];
      localStorage.setItem('chakra-workspace', pick.workspaceId);
      await initStore(cloudBackend(pick.workspaceId, u.uid, pick.role));
      setPhase({ kind: 'ready' });
      // Owners and admins keep their clients' portal pages up to date.
      if (pick.role !== 'member') {
        let timer: ReturnType<typeof setTimeout> | undefined;
        const publish = () => { clearTimeout(timer); timer = setTimeout(() => { const s = useStore.getState(); void publishPortals({ schema: 2, workspace: s.workspace, tables: s.tables, meId: s.meId }, pick.workspaceId); }, 2500); };
        publish();
        useStore.subscribe((s, prev) => { if (s.tables !== prev.tables || s.workspace !== prev.workspace) publish(); });
      }
    } catch (e) {
      setPhase({ kind: 'error', message: authMessage(e) });
    }
  }, []);

  // Firebase reports the same account more than once (initial state, token refresh). Open the studio once per account.
  const openedFor = React.useRef<string | null>(null);
  React.useEffect(() => {
    if (user === undefined) return;
    if (!user) { openedFor.current = null; setPhase({ kind: 'signin' }); return; }
    if (openedFor.current === user.uid) return;
    openedFor.current = user.uid;
    void open(user);
  }, [user, open]);

  const retry = async () => {
    if (!user) return location.reload();
    try { await user.reload(); await user.getIdToken(true); } catch (e) { return setPhase({ kind: 'error', message: authMessage(e) }); }
    void open(auth!.currentUser!);
  };

  if (phase.kind === 'ready') return <>{children}</>;
  return (
    <div className="grid min-h-dvh place-items-center bg-bg px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex items-center gap-3"><AppMark size={40} letter={BUILD_APP_NAME} /><div><div className="text-lg font-semibold">{BUILD_APP_NAME}</div><div className="text-[13px] text-muted">Projects, clients and money for creative studios</div></div></div>
        {phase.kind === 'loading' && <div className="flex items-center gap-2 text-muted"><Loader2 className="animate-spin" size={18} />Loading your studio…</div>}
        {phase.kind === 'signin' && <SignIn />}
        {phase.kind === 'create' && user && <CreateStudio user={user} problem={phase.problem} onDone={() => open(user)} onRecheck={retry} />}
        {phase.kind === 'error' && (
          <div className="grid gap-3 rounded-xl border border-bad/30 bg-bad-soft p-4 text-sm text-bad">
            <p>{phase.message}</p>
            <div className="flex gap-2"><Button size="sm" onClick={retry}>Try again</Button><Button size="sm" variant="ghost" onClick={() => signOut(auth!)}>Sign out</Button></div>
          </div>
        )}
      </div>
    </div>
  );
}

function SignIn() {
  const [mode, setMode] = React.useState<'signin' | 'signup'>('signin');
  const [name, setName] = React.useState('');
  const [email, setEmail] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [err, setErr] = React.useState('');
  const [note, setNote] = React.useState('');

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setErr(''); setNote('');
    const mail = email.trim().toLowerCase();
    try {
      if (mode === 'signup') {
        if (password.length < 8) throw Object.assign(new Error(''), { code: 'auth/weak-password' });
        const cred = await createUserWithEmailAndPassword(auth!, mail, password);
        if (name.trim()) await updateProfile(cred.user, { displayName: name.trim() });
        await sendConfirmation(cred.user).catch(() => undefined); // can be resent from the next screen
      } else {
        await signInWithEmailAndPassword(auth!, mail, password);
      }
    } catch (e2) { setErr(authMessage(e2)); }
    setBusy(false);
  };
  const google = async () => {
    setErr('');
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    try { await signInWithPopup(auth!, provider); }
    catch (e2) {
      const code = (e2 as { code?: string }).code;
      if (code === 'auth/cancelled-popup-request') return; // a second click while the first window was open
      // Not for a blocked popup: browsers that separate storage per site lose a redirect sign-in without an error.
      if (code === 'auth/operation-not-supported-in-this-environment') {
        try { await signInWithRedirect(auth!, provider); } catch (e3) { setErr(authMessage(e3)); }
      } else setErr(authMessage(e2));
    }
  };
  const reset = async () => {
    setErr(''); setNote('');
    if (!email.trim()) return setErr('Type your email above first.');
    try { await sendPasswordResetEmail(auth!, email.trim().toLowerCase()); setNote(`If ${email.trim()} has an account, a reset link is on its way.`); }
    catch (e2) { setErr(authMessage(e2)); }
  };

  return (
    <div className="glass grid gap-4 rounded-2xl p-5">
      <Button onClick={google} className="w-full">
        <svg width="16" height="16" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.2-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.2-.1-2.4-.4-3.5z"/></svg>
        Continue with Google
      </Button>
      <div className="flex items-center gap-3 text-xs text-faint"><span className="h-px flex-1 bg-line" />or with email<span className="h-px flex-1 bg-line" /></div>
      <Segmented value={mode} onChange={(m) => { setMode(m); setErr(''); setNote(''); }} options={[{ value: 'signin', label: 'Sign in' }, { value: 'signup', label: 'Create account' }]} className="w-full [&>button]:flex-1" />
      <form onSubmit={submit} className="grid gap-3">
        {mode === 'signup' && <Field label="Your name"><Input autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} /></Field>}
        <Field label="Email"><Input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@studio.com" /></Field>
        <Field label="Password" hint={mode === 'signup' ? 'At least 8 characters.' : undefined}>
          <Input type="password" autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} required minLength={mode === 'signup' ? 8 : undefined} value={password} onChange={(e) => setPassword(e.target.value)} />
        </Field>
        {err && <p role="alert" className="text-[13px] text-bad">{err}</p>}
        {note && <p className="text-[13px] text-good">{note}</p>}
        <Button type="submit" variant="primary" disabled={busy}>{busy ? 'One moment…' : mode === 'signup' ? 'Create account' : 'Sign in'}</Button>
        {mode === 'signin' && <button type="button" onClick={reset} className="justify-self-start text-[12.5px] text-muted hover:text-ink">Forgot password?</button>}
      </form>
      <p className="text-xs text-faint">Invited by your studio? Use the email they invited. With email and password you'll confirm the address once before you can join.</p>
    </div>
  );
}

function CreateStudio({ user, problem, onDone, onRecheck }: { user: User; problem: string; onDone: () => void; onRecheck: () => void }) {
  const [name, setName] = React.useState('');
  const [owner, setOwner] = React.useState(user.displayName ?? '');
  const [busy, setBusy] = React.useState(false);
  const [err, setErr] = React.useState('');
  const [sent, setSent] = React.useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setErr('');
    try {
      const id = await createStudio(user, name.trim(), owner.trim());
      localStorage.setItem('chakra-workspace', id);
      onDone();
    } catch (e2) { setErr(authMessage(e2)); setBusy(false); }
  };
  return (
    <div className="grid gap-3">
      {problem && (
        <div role="alert" className="grid gap-2 rounded-xl border border-bad/30 bg-bad-soft p-4 text-[13px] text-bad">
          <p>{problem}</p><Button size="sm" className="justify-self-start" onClick={onRecheck}>Try again</Button>
        </div>
      )}
      {!user.emailVerified && (
        <div className="glass grid gap-2 rounded-2xl p-4 text-[13px]">
          <div className="flex items-center gap-2 font-medium"><MailCheck size={16} className="text-accent" />Confirm {user.email}</div>
          <p className="text-muted">If your studio invited you, open the confirmation link we emailed, then press "I've confirmed". Not invited? Create your studio below.</p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="primary" onClick={onRecheck}>I've confirmed</Button>
            <Button size="sm" disabled={sent} onClick={async () => { try { await sendConfirmation(user); setSent(true); } catch (e2) { setErr(authMessage(e2)); } }}>{sent ? 'Sent' : 'Resend email'}</Button>
          </div>
        </div>
      )}
      <form onSubmit={submit} className="glass grid gap-3 rounded-2xl p-5">
        <p className="text-sm text-muted">{user.emailVerified ? 'You\'re not part of a studio yet. Create one, or ask your studio owner to invite ' + (user.email ?? 'this email') + '.' : 'Start a new studio'}</p>
        <Field label="Studio name"><Input required value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <Field label="Your name"><Input value={owner} onChange={(e) => setOwner(e.target.value)} /></Field>
        {err && <p role="alert" className="text-[13px] text-bad">{err}</p>}
        <Button type="submit" variant="primary" disabled={busy || !name.trim()}>{busy ? 'Creating…' : 'Create studio'}</Button>
        <Button type="button" variant="ghost" size="sm" onClick={() => signOut(auth!)}>Sign out ({user.email})</Button>
      </form>
    </div>
  );
}
