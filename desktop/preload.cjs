// Nothing is exposed to the page. It only needs to know it is inside the desktop app.
const { contextBridge } = require('electron');
contextBridge.exposeInMainWorld('studioosDesktop', { platform: process.platform });
