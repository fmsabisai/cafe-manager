/* Cafe Manager for Windows. One program, three uses: main computer, extra till, customer PC. */
const { app, BrowserWindow, ipcMain, dialog, screen, nativeImage, Menu, shell } = require('electron');
const path = require('path'), fs = require('fs'), os = require('os'), dgram = require('dgram'), crypto = require('crypto');
const { startServer, dailyBackup, tidy, addresses } = require('./server');
const PORT = 8780, FIND = 8781, TEST = !app.isPackaged && process.env.CAFE_TEST === '1'; /* TEST never covers the screen */
if (!app.isPackaged && process.env.CAFE_DATA) app.setPath('userData', process.env.CAFE_DATA);
const port = (!app.isPackaged && +process.env.CAFE_PORT) || PORT;
if (!app.requestSingleInstanceLock()) app.quit();
Menu.setApplicationMenu(null);
let win = null, srv = null, covers = [], leaving = false, locked = false, tries = [];
const cfgFile = () => path.join(app.getPath('userData'), 'config.json');
const read = () => { try { return JSON.parse(fs.readFileSync(cfgFile(), 'utf8')); } catch { return {}; } };
const save = c => { fs.mkdirSync(app.getPath('userData'), { recursive: true }); fs.writeFileSync(cfgFile() + '.tmp', JSON.stringify(c)); fs.renameSync(cfgFile() + '.tmp', cfgFile()); cfg = c; };
let cfg = {};
const fault = e => { try { fs.appendFileSync(path.join(app.getPath('userData'), 'errors.log'), new Date().toISOString() + ' ' + (e && e.stack || e) + '\n'); } catch { } };
process.on('uncaughtException', fault); process.on('unhandledRejection', fault);

function open(page, o = {}) {
  const old = win;
  win = new BrowserWindow({ width: 1360, height: 860, minWidth: 380, minHeight: 300, show: !TEST, title: 'Cafe Manager', icon: path.join(__dirname, 'build', 'icon.png'), backgroundColor: '#ffffff', ...o, webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, backgroundThrottling: false } });
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https:\/\//.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('file:')) e.preventDefault(); });
  win.loadFile(path.join(__dirname, page)); if (old && !old.isDestroyed()) { old.removeAllListeners('close'); old.destroy(); } return win;
}
const setup = () => open('ui/setup.html', { width: 940, height: 720 });
async function run() {
  if (cfg.mode === 'main') {
    if (!srv) {
      try { srv = await startServer({ dir: path.join(app.getPath('userData'), 'cafe'), port, core: require('./app/core.js') }); }
      catch (e) { fault(e); dialog.showErrorBox('Cafe Manager could not start', e.code === 'EADDRINUSE' ? 'Another program on this computer already uses the port Cafe Manager needs (' + port + '). Restart the computer and try again.' : e.message); leaving = true; return app.quit(); }
      if (srv.store.damaged.length) dialog.showMessageBox({ type: 'warning', title: 'Cafe Manager', message: 'Some records could not be read', detail: srv.store.damaged.slice(0, 8).join('\n') + '\n\nThe rest of the café is fine. To get these back, restore the newest backup in Settings.' });
      const backup = () => { try { dailyBackup(srv.store, path.join(TEST ? app.getPath('userData') : app.getPath('documents'), 'Cafe Manager Backups')); } catch (e) { fault(e); } };
      backup(); setInterval(backup, 3 * 36e5); beacon();
    }
    const w = open('app/index.html'); if (!TEST) w.maximize();
  } else if (cfg.mode === 'till') { const w = open('app/index.html'); if (!TEST) w.maximize(); }
  else if (cfg.mode === 'pc') kiosk(); else setup();
}
/* The main computer calls out on the network so that others can find it without typing an address. */
function beacon() {
  const s = dgram.createSocket({ type: 'udp4', reuseAddr: true }); s.on('error', fault);
  s.bind(() => { s.setBroadcast(true); const say = () => { const m = Buffer.from(JSON.stringify({ app: 'cafe-manager', name: srv.cafeName(), port: srv.port })); new Set(['255.255.255.255', ...Object.values(os.networkInterfaces()).flat().filter(n => n && n.family === 'IPv4' && !n.internal).map(n => { const a = n.address.split('.').map(Number), k = n.netmask.split('.').map(Number); return a.map((x, i) => (x & k[i]) | (~k[i] & 255)).join('.'); })]).forEach(b => s.send(m, FIND, b, () => { })); }; say(); setInterval(say, 3000); });
}
const find = () => new Promise(ok => {
  const got = {}, s = dgram.createSocket({ type: 'udp4', reuseAddr: true }), end = () => { try { s.close(); } catch { } ok(Object.values(got)); };
  s.on('error', () => ok([])); s.on('message', (m, r) => { try { const j = JSON.parse(m); if (j.app === 'cafe-manager' && Number.isInteger(j.port)) got[r.address] = { host: r.address + (j.port === PORT ? '' : ':' + j.port), name: String(j.name || '').slice(0, 60) }; } catch { } }); s.bind(FIND); setTimeout(end, 4500);
});
const base = h => { const t = String(h || '').trim().replace(/^https?:\/\//, '').replace(/\/.*$/, ''); if (!/^[A-Za-z0-9.-]+(:\d{1,5})?$/.test(t)) throw Error('Type the address of the main computer, such as 192.168.1.10'); return 'http://' + (t.includes(':') ? t : t + ':' + PORT); };
async function post(url, o) { let r; try { r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(o), signal: AbortSignal.timeout(8000) }); } catch { throw Error('The main computer did not answer. Check that it is on, that Cafe Manager is open there, and that both are on the same network.'); } const j = await r.json().catch(() => ({})); if (!r.ok) throw Error(j.error || 'The main computer refused'); return j; }
const answer = (name, f) => ipcMain.handle(name, async (e, a) => { try { return { ok: true, v: await f(a) }; } catch (x) { return { ok: false, error: x.message }; } });

/* ---------- customer PC ---------- */
function kiosk() {
  open('ui/kiosk.html', { frame: false, resizable: false, minimizable: false, maximizable: false, fullscreenable: true, skipTaskbar: true, backgroundColor: '#12256e' });
  win.on('close', e => { if (!leaving) e.preventDefault(); }); win.on('blur', () => { if (locked && !TEST) setTimeout(() => win && !win.isDestroyed() && locked && win.focus(), 60); });
  win.webContents.on('before-input-event', (e, i) => { if ((i.alt && i.key === 'F4') || (i.control && /^[rw]$/i.test(i.key)) || /^F(5|11|12)$/.test(i.key)) e.preventDefault(); });
  win.webContents.on('render-process-gone', () => setTimeout(() => !leaving && kiosk(), 500));
  shape('lock');
}
function shape(how) {
  if (!win || win.isDestroyed()) return; locked = how === 'lock';
  covers.forEach(c => c.isDestroyed() || c.destroy()); covers = []; if (TEST) return;
  const d = screen.getPrimaryDisplay();
  if (locked) {
    win.setAlwaysOnTop(true, 'screen-saver'); win.setBounds(d.bounds); win.setKiosk(true); win.show(); win.focus();
    covers = screen.getAllDisplays().filter(x => x.id !== d.id).map(x => { const c = new BrowserWindow({ ...x.bounds, frame: false, skipTaskbar: true, focusable: false, closable: false, backgroundColor: '#12256e' }); c.setAlwaysOnTop(true, 'screen-saver'); c.setBounds(x.bounds); return c; });
  } else {
    win.setKiosk(false); win.setAlwaysOnTop(true, 'floating'); const a = d.workArea, [w, h] = how === 'menu' ? [Math.min(920, a.width), Math.min(720, a.height)] : [340, 172];
    win.setBounds({ x: a.x + a.width - w - 8, y: a.y + 8, width: w, height: h }); how === 'menu' ? win.focus() : win.showInactive();
  }
}
answer('kiosk.shape', how => shape(['lock', 'bar', 'menu'].includes(how) ? how : 'lock'));
answer('kiosk.staff', ({ code, then, exit }) => {
  const t = Date.now(); tries = tries.filter(x => x > t - 60000); if (tries.length >= 5) throw Error('Too many tries. Wait a minute.');
  const k = exit || cfg.exit; if (!k) throw Error('This PC has not reached the main computer yet.');
  if (!crypto.timingSafeEqual(crypto.scryptSync(tidy(code), k.salt, 32), Buffer.from(k.hash, 'hex'))) { tries.push(t); throw Error('That is not the staff code.'); }
  leaving = true; if (then === 'setup') { app.setLoginItemSettings({ openAtLogin: false }); save({}); locked = false; shape('bar'); win.removeAllListeners('close'); leaving = false; setup(); } else app.quit();
});
answer('kiosk.remember', exit => { if (exit && /^[0-9a-f]{32}$/.test(exit.salt) && /^[0-9a-f]{64}$/.test(exit.hash) && (!cfg.exit || cfg.exit.hash !== exit.hash)) save({ ...cfg, exit }); });
answer('kiosk.info', () => ({ url: base(cfg.host), token: cfg.token }));

/* ---------- setting up and the staff screens ---------- */
answer('setup.find', find);
answer('setup.main', async () => { save({ mode: 'main' }); await run(); });
answer('setup.join', async ({ host, code, kind, station }) => {
  const r = await post(base(host) + '/api/join', { code, kind, station, name: os.hostname() }); if (r.seats) return r;
  save({ mode: kind, host, token: r.token }); if (kind === 'pc' && app.isPackaged) app.setLoginItemSettings({ openAtLogin: true }); await run(); return {};
});
ipcMain.handle('info', () => cfg.mode === 'main' ? { mode: 'main', url: 'http://127.0.0.1:' + srv.port, token: srv.token } : { mode: 'till', url: base(cfg.host), token: cfg.token });
ipcMain.on('brand', (e, b) => { if (!win || win.isDestroyed()) return; try { const i = b.logo ? nativeImage.createFromDataURL(b.logo) : null; win.setIcon(i && !i.isEmpty() ? i : path.join(__dirname, 'build', 'icon.png')); } catch (x) { fault(x); } });
answer('leave', async () => { /* an extra till can go back to the first question */ if (cfg.mode !== 'till') return; save({}); setup(); });
app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.on('window-all-closed', () => app.quit());
app.on('before-quit', () => { leaving = leaving || cfg.mode !== 'pc'; });
app.on('session-end', () => { leaving = true; });
app.whenReady().then(() => { app.setAppUserModelId('na.cafemanager.app'); cfg = read(); screen.on('display-added', () => cfg.mode === 'pc' && locked && shape('lock')); return run(); });
