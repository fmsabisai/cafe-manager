/* Cafe Manager: the server inside the main computer.
   Keeps the café's records on disk and shares them with extra tills and customer PCs on the café network. */
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto'), os = require('os');
const COLS = ['config', 'stations', 'menu', 'stock', 'staff', 'orders', 'members', 'vouchers', 'shifts', 'sales', 'log'];
const okId = s => typeof s === 'string' && /^[A-Za-z0-9_-]{1,80}$/.test(s);
const ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const newCode = () => { let s = ''; for (let i = 0; i < 8; i++) s += ABC[crypto.randomInt(ABC.length)]; return s.slice(0, 4) + '-' + s.slice(4); };
const tidy = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const sha = s => crypto.createHash('sha256').update(s).digest('hex');
const same = (a, b) => { const x = Buffer.from(sha(a)), y = Buffer.from(sha(b)); return crypto.timingSafeEqual(x, y); };
const addresses = () => Object.values(os.networkInterfaces()).flat().filter(n => n && n.family === 'IPv4' && !n.internal).map(n => n.address);
/* Written beside the old file, forced to disk, then swapped in: a power cut leaves either the old or the new record. */
function writeSafe(file, text) { const tmp = file + '.tmp', fd = fs.openSync(tmp, 'w'); try { fs.writeSync(fd, text); fs.fsyncSync(fd); } finally { fs.closeSync(fd); } fs.renameSync(tmp, file); }

class Store {
  constructor(dir) {
    this.dir = dir; this.subs = new Set(); this.d = {}; this.damaged = [];
    COLS.forEach(c => {
      this.d[c] = {}; const at = path.join(dir, c); fs.mkdirSync(at, { recursive: true });
      fs.readdirSync(at).filter(f => f.endsWith('.json')).forEach(f => {
        try { this.d[c][f.slice(0, -5)] = JSON.parse(fs.readFileSync(path.join(at, f), 'utf8')); }
        catch (e) { this.damaged.push(c + '/' + f); fs.renameSync(path.join(at, f), path.join(at, f + '.damaged')); }
      });
    });
  }
  check(c, id) { if (!COLS.includes(c) || !okId(id)) throw Object.assign(Error('No such record'), { status: 400 }); }
  get(c, id) { this.check(c, id); return this.d[c][id] || null; }
  set(c, id, v) { this.check(c, id); if (!v || typeof v !== 'object' || Array.isArray(v)) throw Object.assign(Error('Not a record'), { status: 400 }); writeSafe(path.join(this.dir, c, id + '.json'), JSON.stringify(v)); this.d[c][id] = v; this.tell(c, id, v); }
  del(c, id) { this.check(c, id); if (!this.d[c][id]) return; fs.unlinkSync(path.join(this.dir, c, id + '.json')); delete this.d[c][id]; this.tell(c, id, null); }
  tell(c, id, v) { this.subs.forEach(f => f(c, id, v)); }
  col(c, since) { if (!COLS.includes(c)) throw Object.assign(Error('No such list'), { status: 400 }); return since ? Object.fromEntries(Object.entries(this.d[c]).filter(([, v]) => v.day >= since)) : this.d[c]; }
  replace(all) {
    for (const c of COLS) for (const [id, v] of Object.entries(all[c] || {})) { this.check(c, id); if (!v || typeof v !== 'object') throw Object.assign(Error('That backup is damaged'), { status: 400 }); }
    COLS.forEach(c => { const next = all[c] || {}; Object.keys(this.d[c]).forEach(id => next[id] || this.del(c, id)); Object.entries(next).forEach(([id, v]) => this.set(c, id, v)); });
  }
  /* what the engine in core.js expects from a database */
  engineDb() {
    const st = this, q = (c, since) => ({
      where: (f, op, v) => q(c, v), limit: () => q(c, since), get: async () => ({ docs: Object.entries(st.col(c, since)).map(([id, d]) => ({ id, data: () => d })) }),
      onSnapshot(ok) {
        const send = list => ok({ metadata: { fromCache: false }, docChanges: () => list });
        const f = (k, id, v) => { if (k === c && (!v || !since || v.day >= since)) send([{ type: v ? 'modified' : 'removed', doc: { id, data: () => v } }]); };
        send(Object.entries(st.col(c, since)).map(([id, d]) => ({ type: 'added', doc: { id, data: () => d } }))); st.subs.add(f); return () => st.subs.delete(f);
      }
    });
    return { collection: c => q(c), doc: k => { const [c, id] = k.split('/'); return { set: async d => st.set(c, id, d), delete: async () => st.del(c, id) }; } };
  }
}

function startServer({ dir, port = 8780, host = '0.0.0.0', core }) {
  fs.mkdirSync(dir, { recursive: true });
  const store = new Store(path.join(dir, 'records')), file = path.join(dir, 'devices.json');
  let net; try { net = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { net = null; }
  if (!net || !net.devices) net = { pcCode: newCode(), tillCode: newCode(), devices: {} };
  const keep = () => writeSafe(file, JSON.stringify(net)); keep();
  const own = crypto.randomBytes(24).toString('hex'); // this computer's own key, new at every start
  const E = core; E.goLive(store.engineDb(), () => { });
  const live = new Set(), tries = {};
  const slow = (key, max, ms) => { const t = Date.now(), a = tries[key] = (tries[key] || []).filter(x => x > t - ms); if (a.length >= max) throw Object.assign(Error('Too many tries. Wait a few minutes.'), { status: 429 }); return () => a.push(t); };
  const who = tok => { if (!tok) return null; if (same(tok, own)) return { id: 'main', kind: 'till' }; const id = Object.keys(net.devices).find(k => net.devices[k].hash === sha(tok)); return id ? { id, ...net.devices[id] } : null; };

  /* A customer PC only ever gets this: its own seat, the menu and the café's name and prices. */
  function pcView(dev) {
    const sh = E.shop(), st = store.d.stations[dev.station];
    if (!st || !store.d.config.shop) return { now: Date.now(), gone: true, exit: exitCheck() };
    const svc = new Set(sh.cats.filter(c => c.svc).map(c => c.n));
    const menu = Object.values(store.d.menu).filter(m => !m.hide && !svc.has(m.cat) && E.canMake(m) > 0).sort((a, b) => a.sort - b.sort).map(({ id, n, cat, p, art }) => ({ id, n, cat, p, art }));
    return { now: Date.now(), shop: { name: sh.name, phone: sh.phone, cur: sh.cur, vat: sh.vat, zones: sh.zones, packs: sh.packs, block: sh.block, minMins: sh.minMins, warn: sh.warn, happy: sh.happy }, logo: E.logo(), id: dev.station, station: st, menu, exit: exitCheck() };
  }
  let salted = null; /* lets a customer PC check the staff code even when the network is down, without knowing the code */
  const exitCheck = () => { if (!salted || salted.of !== net.tillCode) { const salt = crypto.randomBytes(16).toString('hex'); salted = { of: net.tillCode, salt, hash: crypto.scryptSync(tidy(net.tillCode), salt, 32).toString('hex') }; } return { salt: salted.salt, hash: salted.hash }; };

  function act(dev, b) {
    const id = dev.station, st = store.d.stations[id]; if (!st) throw Object.assign(Error('This PC was removed from the café'), { status: 404 });
    if (b.type === 'voucher') { const miss = slow('v' + dev.id, 10, 600000); if (!E.startSession(id, { voucher: String(b.code || '') })) { miss(); throw Object.assign(Error('That code cannot be used. Check it, or ask at the counter.'), { status: 400 }); } return; }
    if (b.type === 'help') { const W = ['Wants more time', 'Needs help at the PC', 'Finished, wants the bill']; if (!st.help) E.put('stations', id, { ...st, help: { at: Date.now(), why: W[b.why] || W[1] } }); return; }
    if (b.type === 'order') {
      if (!st.session) throw Object.assign(Error('This PC is not in use'), { status: 400 });
      slow('o' + dev.id, 10, 600000)();
      const ok = new Set(pcView(dev).menu.map(m => m.id)), items = (Array.isArray(b.items) ? b.items : []).slice(0, 20).filter(i => i && ok.has(i.id) && Number.isInteger(i.q) && i.q > 0 && i.q <= 20);
      if (!items.length) throw Object.assign(Error('Nothing to order'), { status: 400 });
      E.addToTab(id, items.map(i => E.makeLine(store.d.menu[i.id], [], i.q)), 'seat'); return;
    }
    throw Object.assign(Error('Unknown request'), { status: 400 });
  }
  const devices = () => ({ pcCode: net.pcCode, tillCode: net.tillCode, addresses: addresses(), devices: Object.entries(net.devices).map(([id, d]) => ({ id, kind: d.kind, name: d.name, station: d.station, seen: d.seen, online: [...live].some(l => l.dev.id === id) })) });
  const body = q => new Promise((ok, no) => { let n = 0; const a = []; q.on('data', d => { n += d.length; if (n > 200e6) { no(Object.assign(Error('Too large'), { status: 413 })); q.destroy(); } else a.push(d); }); q.on('end', () => { try { ok(a.length ? JSON.parse(Buffer.concat(a).toString('utf8')) : {}); } catch { no(Object.assign(Error('Not readable'), { status: 400 })); } }); q.on('error', no); });

  async function handle(q, r) {
    const u = new URL(q.url, 'http://x'), p = u.pathname, ip = q.socket.remoteAddress, say = (o, s = 200) => { r.writeHead(s, { 'Content-Type': 'application/json' }); r.end(JSON.stringify(o)); };
    r.setHeader('Access-Control-Allow-Origin', '*'); r.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type'); r.setHeader('Access-Control-Allow-Methods', 'GET, PUT, POST, DELETE'); r.setHeader('Access-Control-Allow-Private-Network', 'true'); r.setHeader('Cache-Control', 'no-store');
    if (q.method === 'OPTIONS') { r.writeHead(204); return r.end(); }
    if (p === '/api/hello') return say({ app: 'cafe-manager', name: E.shop() === E.DEFAULT_SHOP ? '' : E.shop().name });
    if (p === '/api/join' && q.method === 'POST') {
      const miss = slow('j' + ip, 8, 600000), b = await body(q), code = tidy(b.code), kind = same(code, tidy(net.tillCode)) ? 'till' : same(code, tidy(net.pcCode)) ? 'pc' : null;
      if (!kind || (b.kind && b.kind !== kind)) { miss(); throw Object.assign(Error(kind ? 'That is the ' + (kind === 'pc' ? 'customer PC' : 'staff') + ' code. This computer needs the other one.' : 'That code is not right. It is on the main computer, under Settings.'), { status: 403 }); }
      if (kind === 'pc') {
        const taken = new Set(Object.values(net.devices).map(d => d.station)), seats = Object.entries(store.d.stations).filter(([, s]) => s.kind === 'pc').sort((x, y) => x[1].sort - y[1].sort).map(([id, s]) => ({ id, name: s.name, taken: taken.has(id) }));
        if (!b.station) return say({ seats }); if (!seats.some(s => s.id === b.station)) throw Object.assign(Error('That PC is not in the café list'), { status: 400 });
        Object.keys(net.devices).forEach(k => { if (net.devices[k].station === b.station) forget(k); });
      }
      const token = crypto.randomBytes(24).toString('hex'), id = crypto.randomBytes(6).toString('hex');
      net.devices[id] = { kind, name: String(b.name || 'Computer').slice(0, 60), station: kind === 'pc' ? b.station : null, hash: sha(token), seen: Date.now() }; keep(); return say({ token, kind });
    }
    const dev = who((q.headers.authorization || '').replace(/^Bearer /, '') || u.searchParams.get('token')); if (!dev) return say({ error: 'This computer has not joined the café, or was disconnected.' }, 401);
    if (p === '/api/events') {
      r.writeHead(200, { 'Content-Type': 'text/event-stream', Connection: 'keep-alive' }); q.socket.setNoDelay(true);
      const l = { dev, send: o => r.write('data: ' + JSON.stringify(o) + '\n\n'), end: () => r.end() }; live.add(l);
      r.write('retry: 2000\nevent: hello\ndata: ' + JSON.stringify({ now: Date.now() }) + '\n\n'); if (dev.kind === 'pc') l.send(pcView(dev));
      const beat = setInterval(() => dev.kind === 'pc' ? l.send(pcView(dev)) : r.write(': still here\n\n'), 15000);
      q.on('close', () => { clearInterval(beat); live.delete(l); if (net.devices[dev.id]) { net.devices[dev.id].seen = Date.now(); keep(); } }); return;
    }
    if (dev.kind === 'pc') { if (p === '/api/act' && q.method === 'POST') { act(dev, await body(q)); return say({ ok: 1 }); } return say({ error: 'Not allowed from a customer PC' }, 403); }
    if (p === '/api/col') return say(store.col(u.searchParams.get('c'), u.searchParams.get('since')));
    if (p === '/api/all') { if (q.method === 'PUT') { store.replace(await body(q)); return say({ ok: 1 }); } return say(store.d); }
    if (p === '/api/doc') { const [c, id] = String(u.searchParams.get('k')).split('/'); if (q.method === 'PUT') { store.set(c, id, await body(q)); return say({ ok: 1 }); } if (q.method === 'DELETE') { store.del(c, id); return say({ ok: 1 }); } return say({ d: store.get(c, id) }); }
    if (dev.id === 'main') { /* codes and devices can only be managed at the main computer itself */
      if (p === '/api/devices') return say(devices());
      if (p === '/api/codes' && q.method === 'POST') { const b = await body(q); if (b.kind === 'pc') net.pcCode = newCode(); if (b.kind === 'till') net.tillCode = newCode(); keep(); views(); return say(devices()); }
      if (p === '/api/forget' && q.method === 'POST') { forget((await body(q)).id); return say(devices()); }
    }
    say({ error: 'Not found' }, 404);
  }
  function forget(id) { if (!net.devices[id]) return; delete net.devices[id]; keep(); [...live].filter(l => l.dev.id === id).forEach(l => l.end()); }
  let due = null; const views = () => { if (!due) due = setTimeout(() => { due = null; live.forEach(l => l.dev.kind === 'pc' && l.send(pcView(l.dev))); }, 40); };
  store.subs.add((c, id, d) => { live.forEach(l => l.dev.kind === 'till' && l.send({ c, id, d })); if (['config', 'stations', 'menu', 'stock'].includes(c)) views(); });
  const s = http.createServer((q, r) => handle(q, r).catch(e => { if (!e.status) console.error(e); if (!r.headersSent) r.writeHead(e.status || 500, { 'Content-Type': 'application/json' }); r.end(JSON.stringify({ error: e.status ? e.message : 'The main computer had a problem: ' + e.message })); }));
  return new Promise((ok, no) => { s.once('error', no); s.listen(port, host, () => ok({ port: s.address().port, token: own, store, devices, cafeName: () => (store.d.config.shop || {}).name || '', close: () => new Promise(z => { E.stop(); live.forEach(l => l.end()); s.close(z); s.closeAllConnections(); }) })); });
}

/* One backup a day; the newest 30 are kept. */
function dailyBackup(store, dir, now = new Date()) {
  if (!store.d.config.shop) return null; fs.mkdirSync(dir, { recursive: true });
  const day = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-' + String(now.getDate()).padStart(2, '0'), f = path.join(dir, 'Cafe Manager ' + day + '.json');
  writeSafe(f, JSON.stringify({ app: 'cafe-manager', saved: now.getTime(), data: store.d }));
  fs.readdirSync(dir).filter(x => /^Cafe Manager \d{4}-\d\d-\d\d\.json$/.test(x)).sort().slice(0, -30).forEach(x => fs.unlinkSync(path.join(dir, x))); return f;
}
module.exports = { startServer, dailyBackup, tidy, addresses, Store };
