/* Firestore security rules, run against the emulator: `npm run test:rules` (needs Java). */
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { deleteDoc, doc, getDoc, getDocs, query, collection, setDoc, updateDoc, where, writeBatch } from 'firebase/firestore';

let env: RulesTestEnvironment;
const WS = 'ws1';
const now = '2026-12-10T00:00:00.000Z';
const rec = (id: string, extra: Record<string, unknown> = {}) => ({ id, createdAt: now, updatedAt: now, deletedAt: null, ...extra });

const as = (uid: string, email: string, verified = true) => env.authenticatedContext(uid, { email, email_verified: verified }).firestore();
const anon = () => env.unauthenticatedContext().firestore();

beforeAll(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-studio-os', firestore: { rules: readFileSync('firestore.rules', 'utf8') } });
});
afterAll(async () => { await env?.cleanup(); });

beforeEach(async () => {
  await env.clearFirestore();
  // A studio with an owner, an admin and a member.
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'workspaces', WS), { name: 'Northlight', createdBy: 'owner' });
    for (const [uid, role] of [['owner', 'owner'], ['admin', 'admin'], ['member', 'member']]) {
      await setDoc(doc(db, 'workspaces', WS, 'roles', uid), { role, email: `${uid}@x.com`, joinedAt: now });
      await setDoc(doc(db, 'workspaces', WS, 'members', `m-${uid}`), rec(`m-${uid}`, { name: uid, email: `${uid}@x.com`, role, title: '', avatar: null, status: 'Active', userId: uid }));
    }
    await setDoc(doc(db, 'workspaces', WS, 'projects', 'p1'), rec('p1', { name: 'Site' }));
    await setDoc(doc(db, 'workspaces', WS, 'invoices', 'i1'), rec('i1', { number: 'INV-1' }));
  });
});

const owner = () => as('owner', 'owner@x.com');
const admin = () => as('admin', 'admin@x.com');
const member = () => as('member', 'member@x.com');
const stranger = () => as('stranger', 'stranger@x.com');

describe('studio data', () => {
  it('members read and write work, but not money', async () => {
    await assertSucceeds(getDoc(doc(member(), 'workspaces', WS, 'projects', 'p1')));
    await assertSucceeds(setDoc(doc(member(), 'workspaces', WS, 'tasks', 't1'), rec('t1', { title: 'Do it' })));
    await assertFails(getDoc(doc(member(), 'workspaces', WS, 'invoices', 'i1')));
    await assertFails(getDocs(collection(member(), 'workspaces', WS, 'invoices')));
    await assertFails(setDoc(doc(member(), 'workspaces', WS, 'payments', 'pay1'), rec('pay1')));
  });

  it('owners and admins manage money', async () => {
    await assertSucceeds(getDoc(doc(admin(), 'workspaces', WS, 'invoices', 'i1')));
    await assertSucceeds(setDoc(doc(owner(), 'workspaces', WS, 'transactions', 'tx1'), rec('tx1')));
  });

  it('outsiders and signed-out visitors see nothing', async () => {
    await assertFails(getDoc(doc(stranger(), 'workspaces', WS)));
    await assertFails(getDoc(doc(stranger(), 'workspaces', WS, 'projects', 'p1')));
    await assertFails(setDoc(doc(stranger(), 'workspaces', WS, 'projects', 'p2'), rec('p2')));
    await assertFails(getDoc(doc(anon(), 'workspaces', WS, 'projects', 'p1')));
  });

  it('record ids must match their document, and nothing is hard-deleted', async () => {
    await assertFails(setDoc(doc(member(), 'workspaces', WS, 'tasks', 't2'), rec('other')));
    await assertFails(deleteDoc(doc(owner(), 'workspaces', WS, 'projects', 'p1')));
  });

  it('only owners and admins change studio settings, and createdBy is fixed', async () => {
    await assertFails(updateDoc(doc(member(), 'workspaces', WS), { name: 'Mine' }));
    await assertSucceeds(updateDoc(doc(admin(), 'workspaces', WS), { name: 'Northlight Studio' }));
    await assertFails(updateDoc(doc(admin(), 'workspaces', WS), { createdBy: 'admin' }));
  });

  it('unknown collections are closed', async () => {
    await assertFails(setDoc(doc(owner(), 'workspaces', WS, 'secrets', 's1'), rec('s1')));
  });
});

describe('roles', () => {
  it('a member cannot promote themselves', async () => {
    await assertFails(updateDoc(doc(member(), 'workspaces', WS, 'roles', 'member'), { role: 'admin' }));
    await assertFails(updateDoc(doc(member(), 'workspaces', WS, 'members', 'm-member'), { role: 'admin' }));
  });

  it('admins change roles but cannot make or touch owners', async () => {
    await assertSucceeds(updateDoc(doc(admin(), 'workspaces', WS, 'roles', 'member'), { role: 'admin' }));
    await assertFails(updateDoc(doc(admin(), 'workspaces', WS, 'roles', 'member'), { role: 'owner' }));
    await assertFails(updateDoc(doc(admin(), 'workspaces', WS, 'roles', 'owner'), { role: 'member' }));
    await assertSucceeds(updateDoc(doc(owner(), 'workspaces', WS, 'roles', 'admin'), { role: 'owner' }));
  });

  it('the last owner cannot demote or remove themselves, but ownership can be handed over', async () => {
    await assertFails(updateDoc(doc(owner(), 'workspaces', WS, 'roles', 'owner'), { role: 'admin' }));
    await assertFails(deleteDoc(doc(owner(), 'workspaces', WS, 'roles', 'owner')));
    await assertFails(deleteDoc(doc(admin(), 'workspaces', WS, 'roles', 'owner')));
    await assertSucceeds(updateDoc(doc(owner(), 'workspaces', WS, 'roles', 'admin'), { role: 'owner' }));
    await assertSucceeds(updateDoc(doc(admin(), 'workspaces', WS, 'roles', 'owner'), { role: 'admin' }));
  });

  it('people edit their own profile only', async () => {
    await assertSucceeds(updateDoc(doc(member(), 'workspaces', WS, 'members', 'm-member'), { name: 'Me', updatedAt: now }));
    await assertFails(updateDoc(doc(member(), 'workspaces', WS, 'members', 'm-admin'), { name: 'Hacked' }));
  });

  it('nobody joins a studio by writing their own role', async () => {
    await assertFails(setDoc(doc(stranger(), 'workspaces', WS, 'roles', 'stranger'), { role: 'member', email: 'stranger@x.com', joinedAt: now }));
    await assertFails(setDoc(doc(stranger(), 'workspaces', WS, 'roles', 'stranger'), { role: 'owner', email: 'stranger@x.com', joinedAt: now }));
  });
});

describe('new studios', () => {
  it('anyone signed in can found a studio as its owner, in one batch', async () => {
    const db = as('newbie', 'new@x.com', false);
    const b = writeBatch(db);
    b.set(doc(db, 'workspaces', 'ws2'), { name: 'Mine', createdBy: 'newbie' });
    b.set(doc(db, 'workspaces', 'ws2', 'roles', 'newbie'), { role: 'owner', email: 'new@x.com', joinedAt: now });
    b.set(doc(db, 'workspaces', 'ws2', 'members', 'mm'), rec('mm', { name: 'New', email: 'new@x.com', role: 'owner', status: 'Active', userId: 'newbie' }));
    await assertSucceeds(b.commit());
  });

  it('but cannot claim someone else\'s studio as owner', async () => {
    await assertFails(setDoc(doc(stranger(), 'workspaces', WS, 'roles', 'stranger'), { role: 'owner', email: 'stranger@x.com', joinedAt: now }));
    await assertFails(setDoc(doc(stranger(), 'workspaces', 'ws3'), { name: 'X', createdBy: 'someone-else' }));
  });
});

describe('invitations', () => {
  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, 'invites', `${WS}_new@x.com`), { workspaceId: WS, email: 'new@x.com', role: 'member', memberId: 'm-new' });
      await setDoc(doc(db, 'workspaces', WS, 'members', 'm-new'), rec('m-new', { name: 'New', email: 'new@x.com', role: 'member', status: 'Invited' }));
    });
  });

  const accept = (db: ReturnType<typeof as>, uid: string, role = 'member') => {
    const b = writeBatch(db);
    b.set(doc(db, 'workspaces', WS, 'roles', uid), { role, email: 'new@x.com', joinedAt: now });
    b.update(doc(db, 'workspaces', WS, 'members', 'm-new'), { userId: uid, status: 'Active', updatedAt: now });
    return b.commit();
  };

  it('the invited, verified email joins with the invited role', async () => {
    const db = as('newuid', 'new@x.com');
    await assertSucceeds(getDocs(query(collection(db, 'invites'), where('email', '==', 'new@x.com'))));
    await assertSucceeds(accept(db, 'newuid'));
    await assertSucceeds(getDoc(doc(db, 'workspaces', WS, 'projects', 'p1')));
    await assertFails(getDoc(doc(db, 'workspaces', WS, 'invoices', 'i1')));
  });

  it('an expired invitation cannot be used, a renewed one can', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'invites', `${WS}_new@x.com`), { workspaceId: WS, email: 'new@x.com', role: 'member', memberId: 'm-new', expiresAt: '2020-01-01T00:00:00.000Z' });
    });
    await assertFails(accept(as('newuid', 'new@x.com'), 'newuid'));
    await assertSucceeds(setDoc(doc(admin(), 'invites', `${WS}_new@x.com`), { workspaceId: WS, email: 'new@x.com', role: 'member', memberId: 'm-new', expiresAt: '2099-01-01T00:00:00.000Z' }));
    await assertSucceeds(accept(as('newuid', 'new@x.com'), 'newuid'));
  });

  it('an unverified email cannot use the invitation', async () => {
    await assertFails(accept(as('newuid', 'new@x.com', false), 'newuid'));
  });

  it('a different email cannot use or see the invitation', async () => {
    const db = stranger();
    await assertFails(getDocs(query(collection(db, 'invites'), where('email', '==', 'new@x.com'))));
    await assertFails(accept(db, 'stranger'));
  });

  it('the invited person cannot upgrade their role', async () => {
    await assertFails(accept(as('newuid', 'new@x.com'), 'newuid', 'admin'));
  });

  it('members cannot invite; admins can, but not as owner', async () => {
    const inv = (role: string) => ({ workspaceId: WS, email: 'pal@x.com', role, memberId: 'm-pal' });
    await assertFails(setDoc(doc(member(), 'invites', `${WS}_pal@x.com`), inv('member')));
    await assertSucceeds(setDoc(doc(admin(), 'invites', `${WS}_pal@x.com`), inv('member')));
    await assertFails(setDoc(doc(admin(), 'invites', `${WS}_pal@x.com`), inv('owner')));
    await assertFails(setDoc(doc(admin(), 'invites', 'ws9_pal@x.com'), { ...inv('member'), workspaceId: 'ws9' }));
  });
});

describe('client portal', () => {
  const hash = 'a'.repeat(64);
  it('anyone with the link reads it; nobody lists them', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => { await setDoc(doc(ctx.firestore(), 'portals', hash), { workspaceId: WS, data: { client: { name: 'Lumi' } } }); });
    await assertSucceeds(getDoc(doc(anon(), 'portals', hash)));
    await assertFails(getDocs(collection(anon(), 'portals')));
    await assertFails(getDocs(collection(member(), 'portals')));
  });

  it('only owners and admins of that studio publish it', async () => {
    await assertFails(setDoc(doc(member(), 'portals', hash), { workspaceId: WS, data: {} }));
    await assertFails(setDoc(doc(stranger(), 'portals', hash), { workspaceId: WS, data: {} }));
    await assertSucceeds(setDoc(doc(admin(), 'portals', hash), { workspaceId: WS, data: {} }));
    await assertFails(setDoc(doc(as('other', 'o@x.com'), 'portals', hash), { workspaceId: 'ws-other', data: {} }));
  });
});

describe('user index', () => {
  it('is private to its owner', async () => {
    await assertSucceeds(setDoc(doc(member(), 'users', 'member'), { workspaces: [WS] }));
    await assertFails(getDoc(doc(stranger(), 'users', 'member')));
  });
});

describe('field-level saves', () => {
  it('two members editing different fields of one task keep both edits', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'workspaces', WS, 'tasks', 't1'), rec('t1', { title: 'Brief', status: 'Todo', assignee: null }));
    });
    const a = doc(member(), 'workspaces', WS, 'tasks', 't1');
    const b = doc(admin(), 'workspaces', WS, 'tasks', 't1');
    await assertSucceeds(setDoc(a, { status: 'Done', updatedAt: now }, { mergeFields: ['status', 'updatedAt'] }));
    await assertSucceeds(setDoc(b, { assignee: 'm-admin', updatedAt: now }, { mergeFields: ['assignee', 'updatedAt'] }));
    const snap = await getDoc(doc(owner(), 'workspaces', WS, 'tasks', 't1'));
    if (snap.data()?.status !== 'Done' || snap.data()?.assignee !== 'm-admin' || snap.data()?.title !== 'Brief') throw new Error(`lost an edit: ${JSON.stringify(snap.data())}`);
  });
});
