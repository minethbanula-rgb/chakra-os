/* Firebase backend: Firestore documents under workspaces/{ws}/{collection}/{id}, live listeners,
   Firestore's own offline cache and write queue, and Firebase Auth. Security lives in firestore.rules. */
import { initializeApp, type FirebaseApp } from 'firebase/app';
import { getAuth, type Auth, type User } from 'firebase/auth';
import {
  arrayUnion, collection, deleteDoc, deleteField, doc, getDoc, getDocs, initializeFirestore, onSnapshot, persistentLocalCache,
  persistentMultipleTabManager, query, setDoc, where, writeBatch, type Firestore, type WriteBatch,
} from 'firebase/firestore';
import type { Backend, RecordWrite } from './backend';
import type { CollectionName, Collections, ID, Member, PortalLink, Role, Snapshot, Workspace } from './types';
import { COLLECTIONS } from './types';
import { defaultWorkspace, emptyTables, uid } from './store';
import { buildPortal, sha256Hex, type PortalData } from '@/lib/portal';
import { cloudConfigured } from './cloudConfig';
import { changedFields } from '@/lib/diff';
import { INVITE_DAYS } from './invites';

export type { PortalData };
export { sha256Hex };

const env = import.meta.env;
const config = {
  apiKey: env.VITE_FIREBASE_API_KEY as string | undefined,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN as string | undefined,
  projectId: env.VITE_FIREBASE_PROJECT_ID as string | undefined,
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET as string | undefined,
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID as string | undefined,
  appId: env.VITE_FIREBASE_APP_ID as string | undefined,
};
export { cloudConfigured };
export const app: FirebaseApp | null = cloudConfigured ? initializeApp(config) : null;
export const auth: Auth | null = app ? getAuth(app) : null;
export const db: Firestore | null = app
  ? initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }), ignoreUndefinedProperties: true })
  : null;

export const MONEY: CollectionName[] = ['invoices', 'invoiceItems', 'payments', 'transactions', 'subscriptions', 'portalLinks'];
const isManagerRole = (r: Role) => r === 'owner' || r === 'admin';
type StoredLink = PortalLink & { tokenHash?: string };
type StoredMember = Member & { userId?: string };

/** Firestore takes plain JSON. Portal tokens never leave the browser, only their SHA-256 hash. */
async function toDoc(col: CollectionName, rec: Collections[CollectionName], prev?: Collections[CollectionName]) {
  const out = JSON.parse(JSON.stringify(rec)) as Record<string, unknown>;
  if (col === 'portalLinks') {
    const link = rec as StoredLink;
    out.tokenHash = link.token ? await sha256Hex(link.token) : (link.tokenHash ?? (prev as StoredLink | undefined)?.tokenHash ?? '');
    out.token = '';
  }
  return out;
}
function fromDoc(col: CollectionName, data: Record<string, unknown>) {
  const rec = { ...data };
  if (col === 'members') delete rec.userId;
  if (col === 'portalLinks') rec.token = '';
  return rec as unknown as Collections[CollectionName];
}
function wsFromDoc(id: ID, data: Record<string, unknown>): Workspace {
  const rest = { ...data };
  delete rest.createdBy;
  return { ...defaultWorkspace(), ...rest, id } as Workspace;
}
function wsToDoc(ws: Workspace) {
  const rest = JSON.parse(JSON.stringify(ws)) as Record<string, unknown>;
  delete rest.id;
  delete rest.createdBy;
  return rest;
}

/** Commit, but don't hang the app while offline: Firestore keeps the write in its local queue and sends it on
    reconnect. The store is told the write is pending (not failed), and again once the server confirms it. */
async function commit(batch: WriteBatch) {
  const done = batch.commit();
  const res = await Promise.race([done.then(() => 'ok' as const), new Promise<'slow'>((r) => setTimeout(() => r('slow'), 6000))]);
  if (res === 'slow' && !navigator.onLine) {
    window.dispatchEvent(new CustomEvent('studio:sync', { detail: 'pending' }));
    done.then(
      () => window.dispatchEvent(new CustomEvent('studio:sync', { detail: 'confirmed' })),
      (e: unknown) => window.dispatchEvent(new CustomEvent('studio:sync', { detail: e instanceof Error ? e.message : 'failed' })),
    );
    return;
  }
  if (res === 'slow') await done;
}

async function writeAll(fs: Firestore, ops: ((b: WriteBatch) => void)[]) {
  for (let i = 0; i < ops.length; i += 400) {
    const b = writeBatch(fs);
    for (const op of ops.slice(i, i + 400)) op(b);
    await commit(b);
  }
}

export function cloudBackend(workspaceId: ID, userId: ID, role: Role, fs: Firestore | null = db): Backend {
  const store = fs!;
  const manager = isManagerRole(role);
  const collections = manager ? COLLECTIONS : COLLECTIONS.filter((c) => !MONEY.includes(c));
  const wsRef = doc(store, 'workspaces', workspaceId);
  const colRef = (c: CollectionName) => collection(store, 'workspaces', workspaceId, c);
  let cache: Snapshot | null = null;
  /** Server copies of people (with their account link) and portal links (with their hash). */
  const people = new Map<ID, StoredMember>();
  const links = new Map<ID, StoredLink>();

  /** Invitations, role changes and removals ride along with people records (owners/admins only).
      The person record is already saved, so a failure here is reported rather than thrown. */
  async function syncPeople(changed: Member[]) {
    if (!manager) return;
    for (const m of changed) {
      const prev = people.get(m.id);
      const email = m.email.trim().toLowerCase();
      try {
        if (email && m.status === 'Invited') {
          const ref = doc(store, 'invites', `${workspaceId}_${email}`);
          if (!m.deletedAt) await setDoc(ref, { workspaceId, email, role: m.role, memberId: m.id, studioName: cache?.workspace.name ?? '', invitedAt: new Date().toISOString(), expiresAt: new Date(Date.now() + INVITE_DAYS * 864e5).toISOString() });
          else await deleteDoc(ref);
        }
        const linked = prev?.userId;
        if (linked && m.deletedAt && !prev?.deletedAt) await deleteDoc(doc(store, 'workspaces', workspaceId, 'roles', linked));
        else if (linked && !m.deletedAt && prev && prev.role !== m.role) await setDoc(doc(store, 'workspaces', workspaceId, 'roles', linked), { role: m.role }, { merge: true });
      } catch (e) {
        const why = (e as { code?: string }).code === 'permission-denied' ? 'the server refused it. Check your role, and that the latest security rules are published' : e instanceof Error ? e.message : String(e);
        const what = m.status === 'Invited' && !m.deletedAt ? `The invitation for ${m.name} was not saved` : `Access for ${m.name} was not updated`;
        window.dispatchEvent(new CustomEvent('chakra:toast', { detail: { text: `${what}: ${why}.`, tone: 'danger' } }));
      }
    }
  }

  return {
    kind: 'cloud',
    workspaceId,
    role,
    async load() {
      const wsSnap = await getDoc(wsRef);
      if (!wsSnap.exists()) throw new Error('This studio no longer exists or you were removed from it.');
      const tables = emptyTables();
      let meId: ID | null = null;
      await Promise.all(collections.map(async (col) => {
        const snap = await getDocs(colRef(col));
        const map = tables[col] as Record<ID, Collections[CollectionName]>;
        snap.forEach((d) => {
          const data = d.data();
          if (col === 'members') {
            people.set(d.id, data as StoredMember);
            if (data.userId === userId && !data.deletedAt) meId = d.id;
          }
          if (col === 'portalLinks') links.set(d.id, data as StoredLink);
          map[d.id] = fromDoc(col, data);
        });
      }));
      cache = { schema: 2, workspace: wsFromDoc(workspaceId, wsSnap.data()), tables, meId };
      return cache;
    },
    async saveRecords(writes) {
      if (cache) for (const w of writes) (cache.tables[w.col] as Record<ID, unknown>)[w.rec.id] = w.rec;
      const latest = new Map<string, RecordWrite>();
      for (const w of writes) latest.set(`${w.col}:${w.rec.id}`, w);
      const docs = await Promise.all([...latest.values()].map(async (w) => ({ w, data: await toDoc(w.col, w.rec, w.col === 'portalLinks' ? links.get(w.rec.id) : undefined) })));
      for (const { w, data } of docs) if (w.col === 'members') { const u = people.get(w.rec.id)?.userId; if (u) data.userId = u; }
      await writeAll(store, docs.map(({ w, data }) => (b) => {
        const ref = doc(colRef(w.col), w.rec.id);
        // Existing records: send only the fields that changed. New records and portal links: the whole document.
        if (!w.before || w.col === 'portalLinks') return void b.set(ref, data);
        const before = JSON.parse(JSON.stringify(w.before)) as Record<string, unknown>;
        const { set, removed } = changedFields(before, data);
        const patch: Record<string, unknown> = { ...set, updatedAt: data.updatedAt };
        for (const k of removed) patch[k] = deleteField();
        b.set(ref, patch, { mergeFields: Object.keys(patch) });
      }));
      // A replaced portal link: the old public copy stops working.
      for (const { w, data } of docs) {
        if (w.col !== 'portalLinks') continue;
        const old = links.get(w.rec.id)?.tokenHash;
        if (old && old !== data.tokenHash) await deleteDoc(doc(store, 'portals', old)).catch(() => undefined);
        links.set(w.rec.id, data as unknown as StoredLink);
      }
      const changedPeople = docs.filter(({ w }) => w.col === 'members').map(({ w }) => w.rec as Member);
      if (changedPeople.length) {
        await syncPeople(changedPeople);
        for (const m of changedPeople) people.set(m.id, { ...m, userId: people.get(m.id)?.userId });
      }
    },
    async saveWorkspace(ws) {
      if (cache) cache.workspace = ws;
      const b = writeBatch(store);
      b.set(wsRef, wsToDoc(ws), { merge: true });
      await commit(b);
    },
    async saveMeta() { /* meId comes from the signed-in account */ },
    async replaceAll(snap) {
      // Upload a whole snapshot (local data or a v1 import). People are matched by email and never removed.
      const existing = new Map<string, ID>();
      for (const [id, m] of people) if (m.email && !m.deletedAt) existing.set(m.email.toLowerCase(), id);
      const idMap = new Map<ID, ID>();
      const writes: RecordWrite[] = [];
      for (const m of Object.values(snap.tables.members)) {
        const hit = existing.get(m.email.toLowerCase());
        if (hit) idMap.set(m.id, hit);
        else writes.push({ col: 'members', rec: { ...m, email: m.email.toLowerCase(), status: m.email ? 'Invited' : 'Active' } });
      }
      const remap = (v: unknown) => (typeof v === 'string' && idMap.has(v) ? idMap.get(v)! : v);
      for (const col of collections) {
        if (col === 'members') continue;
        for (const rec of Object.values(snap.tables[col])) {
          const r = { ...(rec as unknown as Record<string, unknown>) };
          for (const k of ['assigneeId', 'ownerId', 'actorId']) if (k in r) r[k] = remap(r[k]);
          writes.push({ col, rec: r as unknown as Collections[CollectionName] });
        }
      }
      await this.saveRecords(writes);
      await this.saveWorkspace({ ...snap.workspace, id: workspaceId, onboarded: true });
      // Soft-delete what isn't in the snapshot (except people).
      const now = new Date().toISOString();
      for (const col of collections) {
        if (col === 'members') continue;
        const keep = new Set(Object.keys(snap.tables[col]));
        const current = await getDocs(colRef(col));
        const gone = current.docs.filter((d) => !keep.has(d.id) && !d.data().deletedAt);
        await writeAll(store, gone.map((d) => (b) => b.set(d.ref, { deletedAt: now, updatedAt: now }, { merge: true })));
      }
    },
    subscribe(onRecord, onWorkspace) {
      const unsubs = collections.map((col) => {
        let first = true;
        return onSnapshot(colRef(col), (snap) => {
          if (first) { first = false; return; } // load() already has these
          for (const ch of snap.docChanges()) {
            if (ch.type === 'removed' || ch.doc.metadata.hasPendingWrites) continue;
            const data = ch.doc.data();
            if (col === 'members') people.set(ch.doc.id, data as StoredMember);
            if (col === 'portalLinks') links.set(ch.doc.id, data as StoredLink);
            const rec = fromDoc(col, data);
            if (col === 'portalLinks' && cache) {
              const held = cache.tables.portalLinks[ch.doc.id];
              if (held?.token) (rec as PortalLink).token = held.token;
            }
            onRecord(col, rec);
          }
        }, () => undefined);
      });
      unsubs.push(onSnapshot(wsRef, (s) => { if (s.exists() && !s.metadata.hasPendingWrites) onWorkspace(wsFromDoc(workspaceId, s.data())); }, () => undefined));
      return () => unsubs.forEach((u) => u());
    },
  };
}

/* ---------- Studios, invitations and roles ---------- */

export interface Membership { workspaceId: ID; role: Role; name: string }

/** Accept invitations sent to this (verified) email, then list the studios this account belongs to.
    `joined` is a studio joined just now; `problem` says why an invitation could not be used. */
export async function myStudios(user: User): Promise<{ studios: Membership[]; joined: ID | null; problem: string }> {
  const fs = db!;
  const email = (user.email ?? '').toLowerCase();
  const userRef = doc(fs, 'users', user.uid);
  let joined: ID | null = null;
  let problem = '';
  if (email && user.emailVerified) {
    // The token can still say "unverified" right after confirming; the rules read the token, so refresh it.
    if ((await user.getIdTokenResult()).claims.email_verified !== true) await user.getIdToken(true);
    // A problem reading invitations must not lock people out of studios they already belong to.
    const invites = await getDocs(query(collection(fs, 'invites'), where('email', '==', email))).catch((e: unknown) => {
      console.error('Reading invitations failed', e);
      problem = 'Your invitations could not be checked. Try again, or ask your studio owner to publish the latest security rules.';
      return null;
    });
    for (const inv of invites?.docs ?? []) {
      const { workspaceId, role, memberId, expiresAt } = inv.data() as { workspaceId: ID; role: Role; memberId: ID; expiresAt?: string };
      if (expiresAt && Date.parse(expiresAt) < Date.now()) { problem = 'Your invitation has expired. Ask your studio owner to send it again.'; continue; }
      try {
        const b = writeBatch(fs);
        b.set(doc(fs, 'workspaces', workspaceId, 'roles', user.uid), { role, email, joinedAt: new Date().toISOString() });
        b.update(doc(fs, 'workspaces', workspaceId, 'members', memberId), { userId: user.uid, status: 'Active', updatedAt: new Date().toISOString() });
        await b.commit();
        await setDoc(userRef, { workspaces: arrayUnion(workspaceId) }, { merge: true });
        joined = workspaceId;
        await deleteDoc(inv.ref).catch(() => undefined);
      } catch (e) {
        // Withdrawn, or already accepted (then the studio is in the list below).
        console.error('Accepting an invitation failed', e);
        problem = 'Your invitation could not be accepted. Ask your studio owner to send it again.';
      }
    }
  }
  const index = await getDoc(userRef);
  const ids = (index.data()?.workspaces as ID[] | undefined) ?? [];
  const out: Membership[] = [];
  for (const id of ids) {
    try {
      const r = await getDoc(doc(fs, 'workspaces', id, 'roles', user.uid));
      if (!r.exists()) continue;
      const w = await getDoc(doc(fs, 'workspaces', id));
      out.push({ workspaceId: id, role: r.data().role as Role, name: String(w.data()?.name ?? 'Studio') });
    } catch { /* removed from this studio */ }
  }
  return { studios: out, joined, problem };
}

/** A new studio with this account as owner, in one batch (the rules check it that way). */
export async function createStudio(user: User, studioName: string, ownerName: string): Promise<ID> {
  const fs = db!;
  const id = uid();
  const memberId = uid();
  const now = new Date().toISOString();
  const email = (user.email ?? '').toLowerCase();
  const ws = { ...defaultWorkspace(), id, name: studioName, ownerName, email };
  const b = writeBatch(fs);
  b.set(doc(fs, 'workspaces', id), { ...wsToDoc(ws), createdBy: user.uid });
  b.set(doc(fs, 'workspaces', id, 'roles', user.uid), { role: 'owner', email, joinedAt: now });
  b.set(doc(fs, 'workspaces', id, 'members', memberId), {
    id: memberId, name: ownerName || user.displayName || email, email, role: 'owner', title: 'Owner', avatar: null,
    status: 'Active', userId: user.uid, createdAt: now, updatedAt: now, deletedAt: null,
  });
  await b.commit();
  await setDoc(doc(fs, 'users', user.uid), { workspaces: arrayUnion(id) }, { merge: true });
  return id;
}

/* ---------- Client portal ---------- */

const published = new Map<string, string>();

/** Owners/admins keep each live portal's public copy current. Only client-safe fields are written. */
export async function publishPortals(s: Snapshot, workspaceId: ID) {
  const fs = db;
  if (!fs) return;
  for (const link of Object.values(s.tables.portalLinks) as StoredLink[]) {
    const hash = link.token ? await sha256Hex(link.token) : (link.tokenHash ?? '');
    if (!hash) continue;
    const ref = doc(fs, 'portals', hash);
    try {
      if (!link.enabled || link.deletedAt) {
        if (published.get(hash) !== 'off') { await deleteDoc(ref); published.set(hash, 'off'); }
        continue;
      }
      const data = buildPortal(s.tables, s.workspace, link.clientId);
      const json = JSON.stringify(data);
      if (!data || published.get(hash) === json) continue;
      await setDoc(ref, { workspaceId, data: JSON.parse(json), updatedAt: new Date().toISOString() });
      published.set(hash, json);
    } catch { /* retried on the next change */ }
  }
}

/** Public portal data for a token (cloud mode). */
export async function fetchPortal(token: string): Promise<PortalData | null> {
  if (!db || !/^[a-f0-9]{64}$/.test(token)) return null;
  const snap = await getDoc(doc(db, 'portals', await sha256Hex(token)));
  return snap.exists() ? (snap.data().data as PortalData) : null;
}
