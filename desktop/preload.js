const { contextBridge, ipcRenderer: ipc } = require('electron');
const ask = async (n, a) => { const r = await ipc.invoke(n, a); if (!r.ok) throw Error(r.error); return r.v; };
const page = location.pathname.split('/').pop();
if (page === 'index.html') contextBridge.exposeInMainWorld('desktop', { info: () => ipc.invoke('info'), brand: b => ipc.send('brand', b), leave: () => ask('leave') });
if (page === 'setup.html') contextBridge.exposeInMainWorld('setup', { find: () => ask('setup.find'), main: () => ask('setup.main'), join: o => ask('setup.join', o) });
if (page === 'kiosk.html') contextBridge.exposeInMainWorld('pc', { info: () => ask('kiosk.info'), shape: h => ask('kiosk.shape', h), staff: o => ask('kiosk.staff', o), remember: x => ask('kiosk.remember', x) });
