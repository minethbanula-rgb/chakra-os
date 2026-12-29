// StudioOS desktop shell. It opens the hosted app, so sign-in, sync and updates work exactly as in the browser
// (the app's own service worker keeps it usable offline). No Node access is given to the page.
const { app, BrowserWindow, shell, Menu } = require('electron');
const path = require('node:path');

const APP_URL = process.env.STUDIOOS_URL || 'https://minethbanula-rgb.github.io/chakra-os/';
// GitHub Pages forwards the first address to the custom domain, so both count as the app.
const ORIGINS = [new URL(APP_URL).origin, 'https://studio.chakravisuals.com'];
// Sign-in with Google opens Google's and Firebase's pages; everything else leaves the app for the real browser.
const AUTH_HOSTS = ['accounts.google.com', 'firebaseapp.com', 'web.app'];

function allowed(url) {
  try { const u = new URL(url); return ORIGINS.includes(u.origin) || AUTH_HOSTS.some((h) => u.hostname === h || u.hostname.endsWith(`.${h}`)); } catch { return false; }
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1360, height: 880, minWidth: 900, minHeight: 600, backgroundColor: '#ffffff', title: 'StudioOS',
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, preload: path.join(__dirname, 'preload.cjs') },
  });
  win.loadURL(APP_URL);
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (allowed(url)) return { action: 'allow' };
    if (/^https?:/.test(url)) void shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => { if (!allowed(url)) { e.preventDefault(); if (/^https?:/.test(url)) void shell.openExternal(url); } });
  win.webContents.on('did-fail-load', (_e, code, _d, _u, isMain) => {
    if (isMain && code !== -3) win.loadURL(`data:text/html,${encodeURIComponent('<body style="font:16px system-ui;padding:3rem"><h2>StudioOS can\'t connect</h2><p>Check your internet connection. If you have opened StudioOS here before, it keeps working offline once you are back and reload (Ctrl+R).</p></body>')}`);
  });
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { const w = BrowserWindow.getAllWindows()[0]; if (w) { if (w.isMinimized()) w.restore(); w.focus(); } });
  app.whenReady().then(() => { Menu.setApplicationMenu(null); createWindow(); });
  app.on('window-all-closed', () => app.quit());
}
