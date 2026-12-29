import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

const fb = vi.hoisted(() => ({
  signOut: vi.fn(), sendEmailVerification: vi.fn(), signInWithPopup: vi.fn(), signInWithRedirect: vi.fn(),
  getDocs: vi.fn(), getDoc: vi.fn(), commit: vi.fn(), setDoc: vi.fn(),
}));
vi.mock('@/data/cloudConfig', () => ({ cloudConfigured: true }));
vi.mock('firebase/app', () => ({ initializeApp: () => ({}) }));
vi.mock('firebase/auth', () => ({
  getAuth: () => ({ currentUser: { email: 'o@x.com' } }), signOut: fb.signOut, sendEmailVerification: fb.sendEmailVerification,
  signInWithPopup: fb.signInWithPopup, signInWithRedirect: fb.signInWithRedirect,
  GoogleAuthProvider: class { setCustomParameters() {} }, onAuthStateChanged: (_a: unknown, cb: (u: null) => void) => { cb(null); return () => {}; },
  getRedirectResult: async () => null, createUserWithEmailAndPassword: vi.fn(), sendPasswordResetEmail: vi.fn(), signInWithEmailAndPassword: vi.fn(), updateProfile: vi.fn(),
}));
vi.mock('firebase/firestore', () => {
  const path = (...p: unknown[]) => ({ path: p.filter((x) => typeof x === 'string').join('/') });
  return {
    initializeFirestore: () => ({}), persistentLocalCache: () => ({}), persistentMultipleTabManager: () => ({}),
    doc: path, collection: path, query: (c: unknown) => c, where: () => ({}), arrayUnion: (x: unknown) => x, deleteField: () => null,
    getDocs: fb.getDocs, getDoc: fb.getDoc, setDoc: fb.setDoc, deleteDoc: async () => {}, onSnapshot: () => () => {},
    writeBatch: () => ({ set() {}, update() {}, commit: fb.commit }),
  };
});

import type { User } from 'firebase/auth';
import { cloudBackend, myStudios } from '@/data/cloud';
import { CloudGate, sendConfirmation } from '@/app/CloudGate';
import { initStore, useStore } from '@/data/store';
import { Settings } from '@/features/settings/Settings';
import type { Role } from '@/data/types';

const user = { uid: 'u1', email: 'New@x.com', emailVerified: true, getIdToken: async () => '', getIdTokenResult: async () => ({ claims: { email_verified: true } }) } as unknown as User;
const denied = Object.assign(new Error('Missing permissions'), { code: 'permission-denied' });
const invite = (extra = {}) => ({ docs: [{ ref: {}, data: () => ({ workspaceId: 'invited', role: 'member', memberId: 'm', ...extra }) }] });
const index = (ids: string[]) => fb.getDoc.mockImplementation(async (r: { path: string }) => ({ exists: () => true, data: () => (r.path.startsWith('users/') ? { workspaces: ids } : { role: 'member', name: 'S' }) }));

beforeEach(() => { vi.resetAllMocks(); fb.commit.mockResolvedValue(undefined); fb.setDoc.mockResolvedValue(undefined); fb.signOut.mockResolvedValue(undefined); });
afterEach(cleanup);

describe('joining a studio', () => {
  it('reports the studio just joined, so it opens first', async () => {
    fb.getDocs.mockResolvedValue(invite()); index(['own', 'invited']);
    expect(await myStudios(user)).toMatchObject({ joined: 'invited', problem: '' });
  });
  it('still lists studios when invitations cannot be read', async () => {
    fb.getDocs.mockRejectedValue(denied); index(['own']);
    const r = await myStudios(user);
    expect(r.studios.map((s) => s.workspaceId)).toEqual(['own']);
    expect(r.problem).toMatch(/could not be checked/);
  });
  it('says when an invitation has expired or was refused', async () => {
    index([]);
    fb.getDocs.mockResolvedValue(invite({ expiresAt: '2020-01-01T00:00:00Z' }));
    expect((await myStudios(user)).problem).toMatch(/expired/);
    fb.getDocs.mockResolvedValue(invite()); fb.commit.mockRejectedValue(denied);
    expect((await myStudios(user)).problem).toMatch(/could not be accepted/);
  });
  it('sends the confirmation email even when the domain is not on the Firebase list', async () => {
    fb.sendEmailVerification.mockRejectedValueOnce(Object.assign(new Error(''), { code: 'auth/unauthorized-continue-uri' })).mockResolvedValueOnce(undefined);
    await sendConfirmation(user);
    expect(fb.sendEmailVerification).toHaveBeenLastCalledWith(user);
  });
});

describe('Google sign-in', () => {
  it('names the address Firebase refuses, and never redirects when the popup is blocked', async () => {
    render(createElement(CloudGate, null, null));
    fb.signInWithPopup.mockRejectedValueOnce(Object.assign(new Error(''), { code: 'auth/unauthorized-domain' }));
    fireEvent.click(await screen.findByText('Continue with Google'));
    expect((await screen.findByRole('alert')).textContent).toContain(location.hostname);
    fb.signInWithPopup.mockRejectedValueOnce(Object.assign(new Error(''), { code: 'auth/popup-blocked' }));
    fireEvent.click(screen.getByText('Continue with Google'));
    await waitFor(() => expect(screen.getByRole('alert').textContent).toMatch(/blocked the Google window/));
    expect(fb.signInWithRedirect).not.toHaveBeenCalled();
  });
});

describe('team and sign out', () => {
  const open = async (role: Role, tab: string) => {
    const me = { id: 'me', userId: 'u1', name: 'Mina', email: 'o@x.com', role, title: '', avatar: null, status: 'Active', createdAt: '', updatedAt: '', deletedAt: null };
    fb.getDoc.mockResolvedValue({ exists: () => true, data: () => ({ name: 'Chakra', onboarded: true }) });
    fb.getDocs.mockImplementation(async (c: { path: string }) => { const d = c.path.endsWith('/members') ? [{ id: 'me', data: () => me }] : []; return { docs: d, forEach: (f: (x: unknown) => void) => d.forEach(f) }; });
    await initStore(cloudBackend('ws', 'u1', role));
    render(createElement(MemoryRouter, { initialEntries: [`/settings/${tab}`] }, createElement(Routes, null, createElement(Route, { path: '/settings/:tab', element: createElement(Settings) }))));
  };
  const invitePal = () => {
    fireEvent.click(screen.getByText('Add person'));
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Pal' } });
    fireEvent.change(screen.getByLabelText(/^Email/), { target: { value: 'Pal@x.com' } });
    fireEvent.submit(document.getElementById('member-form')!);
  };

  it('adding someone saves the invitation and offers a message to send', async () => {
    await open('owner', 'team'); invitePal();
    expect(await screen.findByText('Invite Pal')).toBeTruthy();
    expect(screen.getByText(/You've been invited to join Chakra/).textContent).toContain('pal@x.com');
    await waitFor(() => expect(fb.setDoc.mock.calls[0]?.[0].path).toBe('invites/ws_pal@x.com'));
    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' });
    const sent = fb.setDoc.mock.calls.length;
    fireEvent.click(await screen.findByText('Send invite'));
    await waitFor(() => expect(fb.setDoc.mock.calls.length).toBe(sent + 1));
  });
  it('says so when the invitation is refused', async () => {
    const seen: string[] = [];
    const h = (e: Event) => void seen.push((e as CustomEvent<{ text: string }>).detail.text);
    window.addEventListener('chakra:toast', h);
    await open('owner', 'team'); fb.setDoc.mockRejectedValue(denied); invitePal();
    await waitFor(() => expect(seen.join()).toMatch(/invitation for Pal was not saved/));
    window.removeEventListener('chakra:toast', h);
  });
  it('members do not get team controls', async () => {
    await open('member', 'team');
    expect(screen.queryByText('Add person')).toBeNull();
  });
  it('Profile has a working Sign out', async () => {
    await open('owner', 'profile');
    expect(useStore.getState().meId).toBe('me');
    fireEvent.click(screen.getByText('Sign out'));
    await waitFor(() => expect(fb.signOut).toHaveBeenCalledOnce());
  });
});
