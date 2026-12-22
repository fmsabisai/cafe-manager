/* Crema: the engine. Money is whole cents, times are epoch milliseconds.
   State is replaced, never mutated, because live snapshots arrive frozen. */
(function (root) {
  const MIN = 60000, HOUR = 3600000, DAY = 86400000;
  const pad = n => String(n).padStart(2, '0');
  const dayKey = t => { const d = new Date(t); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
  const midnight = t => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
  const addDays = (t, n) => { const d = new Date(t); d.setDate(d.getDate() + n); return d.getTime(); };
  const uid = (n = 8) => { const a = 'abcdefghjkmnpqrstuvwxyz23456789', r = crypto.getRandomValues(new Uint8Array(n)); return [...r].map(x => a[x % a.length]).join(''); };
  const sum = (a, f) => a.reduce((t, x) => t + f(x), 0);

  /* ---------- state and saving ---------- */
  const COLS = ['config', 'stations', 'menu', 'stock', 'staff', 'orders', 'members', 'vouchers', 'shifts', 'sales', 'log'];
  const S = { mode: 'demo', v: 0, unsaved: 0, ready: true };
  COLS.forEach(c => S[c] = {});
  const subs = new Set();
  const changed = () => { S.v++; subs.forEach(f => f()); };
  let db = null, unsub = [], notify = () => {}, histFrom = null;
  const pageId = uid(5);
  const Q = {}; let slots = 4; const waiters = [];
  const take = () => slots > 0 ? (slots--, Promise.resolve()) : new Promise(r => waiters.push(r));
  const give = () => { const w = waiters.shift(); w ? w() : slots++; };
  const countUnsaved = () => { S.unsaved = Object.keys(Q).length; };

  function put(col, id, data) { S[col] = { ...S[col], [id]: data }; queue(col, id); changed(); return data; }
  function del(col, id) { const c = { ...S[col] }; delete c[id]; S[col] = c; queue(col, id); changed(); }
  function queue(col, id) {
    if (S.mode !== 'live' || !db) return;
    const k = col + '/' + id, q = Q[k] = Q[k] || {};
    q.dirty = true; countUnsaved();
    if (!q.run) flush(col, id, k);
  }
  async function flush(col, id, k) {
    const q = Q[k]; q.run = true;
    while (q.dirty) {
      q.dirty = false;
      const d = S[col][id];
      await take();
      try { d ? await db.doc(k).set(JSON.parse(JSON.stringify(d))) : await db.doc(k).delete(); q.fails = 0; }
      catch (e) {
        q.dirty = true; q.fails = (q.fails || 0) + 1;
        if (q.fails === 2) notify(e && e.code === 'quota_exceeded' ? 'Storage is full. Save a backup, then ask for help.' : 'Not saved yet. Keep this page open; it will keep trying.', 'bad');
        give(); await new Promise(r => setTimeout(r, Math.min(20000, 1200 * q.fails * q.fails)));
        continue;
      }
      give();
    }
    const snap = q.snap; delete Q[k]; countUnsaved();
    if (snap) apply(col, id, snap.gone ? null : snap.data);
    changed();
  }
  function apply(col, id, data) { const c = { ...S[col] }; if (data) c[id] = data; else delete c[id]; S[col] = c; }

  function goLive(database, onState) {
    stop(); db = database; S.mode = 'live'; S.ready = false; histFrom = null;
    COLS.forEach(c => S[c] = {}); changed();
    const timer = setTimeout(() => onState('slow'), 10000);
    const seen = new Set(); /* the café opens once every list has arrived */
    const listen = (col, q) => {
      unsub.push(q.onSnapshot(s => {
        s.docChanges().forEach(ch => {
          const id = ch.doc.id, k = col + '/' + id, gone = ch.type === 'removed';
          if (Q[k]) Q[k].snap = { gone, data: gone ? null : ch.doc.data() };
          else apply(col, id, gone ? null : ch.doc.data());
        });
        if (col !== 'config' || S.config.shop || !s.metadata.fromCache) seen.add(col);
        if (seen.size === COLS.length && (col === 'config' || !S.ready)) { clearTimeout(timer); S.ready = true; onState('ready'); }
        changed();
      }, () => { clearTimeout(timer); onState('lost'); }));
    };
    const since = dayKey(addDays(Date.now(), -1));
    COLS.forEach(c => listen(c, c === 'sales' || c === 'log' ? db.collection(c).where('day', '>=', since) : db.collection(c)));
  }
  function stop() { unsub.forEach(f => f()); unsub = []; }
  async function loadHistory(days) {
    if (S.mode !== 'live') return;
    const from = dayKey(addDays(Date.now(), -days));
    if (histFrom && histFrom <= from) return;
    const r = await db.collection('sales').where('day', '>=', from).limit(1000).get();
    r.docs.forEach(d => { if (!S.sales[d.id]) apply('sales', d.id, d.data()); });
    histFrom = from; changed();
  }

  /* ---------- money ---------- */
  const shop = () => S.config.shop || DEFAULT_SHOP;
  /* The café's own logo, a small picture kept as text; empty when there is none. */
  const logo = () => (S.config.logo || {}).src || '';
  function fmt(c, short) {
    const neg = c < 0, a = Math.abs(Math.round(c)), whole = a % 100 === 0;
    const n = Math.floor(a / 100).toLocaleString('en-US') + (short && whole ? '' : '.' + pad(a % 100));
    return (neg ? '\u2212' : '') + shop().cur + n;
  }
  const toCents = v => { const n = parseFloat(String(v).replace(/[^0-9.\-]/g, '')); return isFinite(n) ? Math.round(n * 100) : 0; };
  const vatIn = c => shop().vat ? Math.round(c * shop().vat / (100 + shop().vat)) : 0;

  /* ---------- PC time ---------- */
  const inHappy = (sh, t) => {
    const h = sh.happy; if (!h || !h.on) return false;
    const d = new Date(t), n = pad(d.getHours()) + ':' + pad(d.getMinutes());
    return h.from <= h.to ? n >= h.from && n < h.to : n >= h.from || n < h.to;
  };
  const zoneOf = st => shop().zones.find(z => z.id === st.zone) || shop().zones[0];
  const rateFor = (st, t) => { const sh = shop(), r = zoneOf(st).rate; return inHappy(sh, t) ? Math.round(r * (100 - sh.happy.off) / 100) : r; };
  function priceMins(rate, mins) {
    if (mins <= 0) return 0;
    const off = shop().packs.filter(p => mins >= p.m).reduce((a, p) => Math.max(a, p.off || 0), 0);
    return Math.round(rate * mins / 60 * (100 - off) / 100 / 50) * 50;
  }
  const elapsed = (s, now) => Math.max(0, (s.pausedAt || now) - s.start - (s.pausedMs || 0));
  const left = (s, now) => s.kind === 'timed' ? s.mins * MIN - elapsed(s, now) : null;
  function billMins(s, now) {
    if (s.kind === 'table') return 0;
    if (s.kind === 'timed') return s.mins;
    const b = shop().block || 5;
    return Math.max(shop().minMins || 0, Math.ceil(elapsed(s, now) / MIN / b) * b);
  }
  const timeCost = (s, now) => s.kind === 'table' ? 0 : priceMins(s.rate, billMins(s, now) - (s.voucherMins || 0));
  const timeDue = (s, now) => Math.max(0, timeCost(s, now) - (s.timePaid || 0));
  const lineTotal = l => l.p * l.q;
  const tabTotal = s => sum(s.lines || [], lineTotal);
  const due = (st, now) => st.session ? timeDue(st.session, now) + tabTotal(st.session) : 0;
  function status(st, now) {
    if (st.off) return 'off';
    const s = st.session; if (!s) return 'free';
    if (s.kind === 'table') return 'table';
    if (s.pausedAt) return 'paused';
    if (s.kind === 'open') return 'open';
    const l = left(s, now);
    return l <= 0 ? 'up' : l <= (shop().warn || 5) * MIN ? 'soon' : 'busy';
  }
  const setSession = (id, fn) => { const st = S.stations[id]; return put('stations', id, { ...st, session: fn(st.session) }); };

  function startSession(id, o, now = Date.now()) {
    const st = S.stations[id];
    if (!st || st.session || st.off) return null;
    const s = { kind: st.kind === 'table' ? 'table' : o.kind, start: now, guest: o.guest || '', memberId: o.memberId || null, lines: [], timePaid: 0, paidMins: 0, look: o.look != null ? o.look : Math.floor(Math.random() * 997) };
    if (s.kind !== 'table') s.rate = rateFor(st, now);
    if (s.kind === 'timed') s.mins = o.mins;
    if (o.voucher) {
      const v = findVoucher(o.voucher); if (!v || v.c.s !== 'sold' || v.c.left <= 0) return null;
      s.kind = 'timed'; s.mins = v.c.left; s.voucherMins = v.c.left; s.voucher = v.code;
      setVoucher(v, { s: 'used', left: 0, usedAt: now, on: st.name });
    }
    put('stations', id, { ...st, help: null, session: s });
    return s;
  }
  const extend = (id, mins) => setSession(id, s => s.kind === 'timed' ? { ...s, mins: Math.max(s.mins + mins, 5), warned: false } : s);
  const pause = (id, now = Date.now()) => setSession(id, s => s.pausedAt ? { ...s, pausedMs: (s.pausedMs || 0) + now - s.pausedAt, pausedAt: null } : { ...s, pausedAt: now });
  const toOpen = (id) => setSession(id, s => ({ ...s, kind: 'open' }));
  function move(a, b) {
    const A = S.stations[a], B = S.stations[b];
    if (!A.session || B.session || B.off || A.kind !== B.kind) return false;
    put('stations', b, { ...B, session: A.session }); put('stations', a, { ...A, session: null, help: null });
    Object.entries(S.orders).forEach(([k, o]) => o.st === a && put('orders', k, { ...o, st: b, where: B.name }));
    return true;
  }
  const endSession = id => put('stations', id, { ...S.stations[id], session: null, help: null });
  /* Prepaid or voucher minutes a guest did not use become a code they can bring back. */
  function saveLeft(id, now = Date.now()) {
    const st = S.stations[id], s = st.session, mins = Math.floor(left(s, now) / MIN);
    if (!(mins >= 5)) return null;
    const code = makeVouchers({ n: 1, m: mins, p: 0, label: 'Saved time', sold: true })[0];
    setSession(id, x => ({ ...x, mins: x.mins - mins, voucherMins: x.voucherMins ? Math.max(0, x.voucherMins - mins) : 0, paidMins: Math.max(0, x.paidMins - mins) }));
    logIt('Saved ' + mins + ' min from ' + st.name + ' as ' + code);
    return { code, mins };
  }

  /* ---------- menu, modifiers, stock ---------- */
  const costOf = use => sum(use || [], ([id, q]) => (S.stock[id] ? S.stock[id].cost : 0) * q);
  function makeLine(item, mods, q = 1) {
    const ms = mods || [];
    const use = [...(item.use || []), ...ms.flatMap(m => m.use || [])];
    return { k: 'item', id: item.id, n: item.n, c: item.cat, q, p: item.p + sum(ms, m => m.p || 0), u: Math.round(costOf(use)), m: ms.filter(m => !m.base).map(m => m.n).join(', '), use, prep: !!item.prep };
  }
  function canMake(item) {
    const lim = (item.use || []).filter(([id]) => S.stock[id] && !S.stock[id].fresh).map(([id, q]) => Math.floor(S.stock[id].qty / q));
    return lim.length ? Math.max(0, Math.min(...lim)) : Infinity;
  }
  function useStock(lines, sign = -1) {
    const need = {};
    lines.forEach(l => (l.use || []).forEach(([id, q]) => need[id] = (need[id] || 0) + q * l.q));
    Object.entries(need).forEach(([id, q]) => { const s = S.stock[id]; if (s && !s.fresh) put('stock', id, { ...s, qty: Math.round((s.qty + sign * q) * 100) / 100 }); });
  }
  const slim = l => { const { use, prep, sent, lid, mods, ...r } = l; return r; };

  /* ---------- barista orders and tabs ---------- */
  function newOrder(lines, where, st, via) {
    const items = lines.filter(l => l.prep); if (!items.length) return null;
    const id = 'o' + Date.now().toString(36) + uid(3);
    put('orders', id, { at: Date.now(), where, st: st || null, via: via || 'till', state: 'new', items: items.map(l => ({ n: l.n, q: l.q, m: l.m || '', id: l.id || '', done: false })) });
    return id;
  }
  function addToTab(id, lines, via) {
    const st = S.stations[id]; if (!st.session) return;
    newOrder(lines, st.name, id, via); useStock(lines);
    setSession(id, s => ({ ...s, lines: [...s.lines, ...lines.map(l => ({ ...slim(l), id: l.id, sent: true, lid: uid(6) }))] }));
  }
  function removeFromTab(id, lid) {
    const st = S.stations[id], l = st.session.lines.find(x => x.lid === lid); if (!l) return;
    setSession(id, s => ({ ...s, lines: s.lines.filter(x => x.lid !== lid) }));
    logIt('Removed ' + l.q + ' × ' + l.n + ' (' + fmt(lineTotal(l)) + ') from ' + st.name);
  }

  /* ---------- vouchers ---------- */
  const newCode = () => { const c = uid(8).toUpperCase(); return c.slice(0, 4) + '-' + c.slice(4); };
  function makeVouchers({ n, m, p, label, sold }) {
    const codes = {}, id = 'v' + Date.now().toString(36) + uid(3);
    for (let i = 0; i < n; i++) codes[newCode()] = { m, left: m, p, s: sold ? 'sold' : 'new', ...(sold ? { soldAt: Date.now() } : {}) };
    put('vouchers', id, { made: Date.now(), label: label || '', m, p, codes });
    return Object.keys(codes);
  }
  function findVoucher(raw) {
    const k = String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); if (k.length !== 8) return null;
    const code = k.slice(0, 4) + '-' + k.slice(4);
    for (const [batch, b] of Object.entries(S.vouchers)) if (b.codes[code]) return { batch, code, c: b.codes[code] };
    return null;
  }
  const setVoucher = (v, patch) => { const b = S.vouchers[v.batch]; put('vouchers', v.batch, { ...b, codes: { ...b.codes, [v.code]: { ...b.codes[v.code], ...patch } } }); };

  /* ---------- billing and sales ---------- */
  const emptyCart = () => ({ lines: [], st: null, mode: null, memberId: null, disc: 0, discWhy: '', free: false, where: 'Counter' });
  /* Opens a bill for a station. mode 'close' frees the seat once paid, 'keep' lets them carry on. */
  function billStation(id, mode, now = Date.now()) {
    const st = S.stations[id], s = st.session, lines = [];
    if (s.kind !== 'table') {
      const total = billMins(s, now), tm = Math.max(0, total - (s.paidMins || 0)), p = timeDue(s, now);
      if (tm > 0 || p > 0) lines.push({ k: 'time', n: st.name + ' time', c: 'PC time', q: 1, p, u: 0, m: spanText(tm) + (s.voucherMins ? ', voucher ' + s.voucher : ''), st: id, tm, z: st.zone, from: s.start + (s.paidMins || 0) * MIN, upto: total, lid: 't' });
    }
    lines.push(...s.lines);
    return { ...emptyCart(), lines, st: id, mode, memberId: s.memberId, where: st.name };
  }
  const coffeeLines = cart => cart.lines.filter(l => l.k === 'item' && l.c === shop().stampCat);
  const freeValue = cart => { const c = coffeeLines(cart); return c.length ? Math.max(...c.map(l => l.p)) : 0; };
  function totals(cart) {
    const sub = sum(cart.lines, lineTotal);
    const topup = sum(cart.lines.filter(l => l.k === 'topup'), lineTotal);
    const free = cart.free ? freeValue(cart) : 0;
    const d = Math.min(sub - topup, (cart.disc || 0) + free);
    return { sub, disc: d, free, total: sub - d, vat: vatIn(sub - d - topup), topup };
  }
  const openShift = () => Object.values(S.shifts).find(s => !s.closed) || null;
  function appendTo(col, row) {
    const day = dayKey(row.at); let n = 0, key;
    for (; ; n++) { key = day + '_' + pageId + '_' + n; if (!S[col][key] || S[col][key].rows.length < 120) break; }
    const d = S[col][key] || { day, rows: [] };
    put(col, key, { ...d, rows: [...d.rows, row] });
  }
  const logIt = what => appendTo('log', { at: Date.now(), by: S.user || '', what });

  function checkout(cart, pays, tend) {
    const now = Date.now(), t = totals(cart), sh = openShift(), codes = [];
    const paid = sum(pays, p => p.a);
    if (!sh || paid !== t.total || !cart.lines.length) return null;
    const mem = cart.memberId && S.members[cart.memberId];
    const wallet = sum(pays.filter(p => p.m === 'wallet'), p => p.a);
    if (wallet > 0 && (!mem || mem.wallet < wallet)) return null;
    const fresh = cart.lines.filter(l => !l.sent);
    if (fresh.length) { useStock(fresh); newOrder(fresh, cart.where, cart.st); }
    cart.lines.forEach(l => {
      if (l.k === 'voucher') {
        if (l.code) setVoucher(findVoucher(l.code), { s: 'sold', soldAt: now });
        codes.push(...(l.code ? [{ code: l.code, m: l.vm }] : makeVouchers({ n: l.q, m: l.vm, p: l.p, label: 'Sold at the till', sold: true }).map(code => ({ code, m: l.vm }))));
      }
    });
    const d = new Date(now);
    const row = { no: pad(d.getMonth() + 1) + pad(d.getDate()) + '-' + pad(d.getHours()) + pad(d.getMinutes()) + pad(d.getSeconds()), at: now, by: S.user || '', shift: sh.id, where: cart.where, lines: cart.lines.map(slim), disc: t.disc, total: t.total, vat: t.vat, pays, tend: tend || 0, chg: tend ? Math.max(0, tend - sum(pays.filter(p => p.m === 'cash'), p => p.a)) : 0, mem: cart.memberId || null, codes };
    if (t.disc) row.why = [cart.free ? 'Free coffee' : '', cart.discWhy].filter(Boolean).join(', ');
    appendTo('sales', row);
    if (t.disc > t.free) logIt('Discount of ' + fmt(t.disc - t.free) + ' on ' + row.no + (cart.discWhy ? ': ' + cart.discWhy : ''));
    if (mem) {
      const cups = sum(coffeeLines(cart), l => l.q) - (cart.free ? 1 : 0);
      put('members', cart.memberId, { ...mem, wallet: mem.wallet - wallet + t.topup, stamps: Math.max(0, (mem.stamps || 0) + cups - (cart.free ? shop().stampGoal : 0)), visits: (mem.visits || 0) + 1, spent: (mem.spent || 0) + t.total - t.topup, last: now });
    }
    if (cart.st && S.stations[cart.st] && S.stations[cart.st].session) {
      if (cart.mode === 'close') endSession(cart.st);
      else {
        const time = cart.lines.find(l => l.k === 'time'), gone = new Set(cart.lines.map(l => l.lid));
        setSession(cart.st, s => ({ ...s, timePaid: (s.timePaid || 0) + (time ? time.p : 0), paidMins: time ? time.upto : s.paidMins, lines: s.lines.filter(l => !gone.has(l.lid)) }));
      }
    }
    return row;
  }
  function refund(row, why) {
    const sh = openShift(); if (!sh) return null;
    const now = Date.now();
    const r = { ...row, no: 'R' + row.no, at: now, by: S.user || '', shift: sh.id, ref: row.no, why: why || '', total: -row.total, vat: -row.vat, disc: -row.disc, tend: 0, chg: 0, codes: [], lines: row.lines.map(l => ({ ...l, q: -l.q, tm: 0 })), pays: row.pays.map(p => ({ ...p, a: -p.a })) };
    appendTo('sales', r);
    const m = row.mem && S.members[row.mem];
    if (m) put('members', row.mem, { ...m, wallet: m.wallet + sum(row.pays.filter(p => p.m === 'wallet'), p => p.a) - sum(row.lines.filter(l => l.k === 'topup'), lineTotal), spent: Math.max(0, m.spent - row.total) });
    (row.codes || []).forEach(x => { const v = findVoucher(x.code); if (v && v.c.s === 'sold') setVoucher(v, { s: 'void', left: 0 }); });
    logIt('Refunded ' + fmt(row.total) + ' on ' + row.no + (why ? ': ' + why : ''));
    return r;
  }

  /* ---------- shifts ---------- */
  const allRows = () => Object.values(S.sales).flatMap(d => d.rows);
  function shiftFigures(sh) {
    const rows = allRows().filter(r => r.shift === sh.id), by = {};
    rows.forEach(r => r.pays.forEach(p => by[p.m] = (by[p.m] || 0) + p.a));
    const out = sum(sh.moves || [], m => m.a);
    return { rows, by, cash: by.cash || 0, out, expected: sh.float + (by.cash || 0) + out, total: sum(rows, r => r.total) };
  }
  const startShift = float => { const id = 's' + Date.now().toString(36); return put('shifts', id, { id, opened: Date.now(), by: S.user || '', float, moves: [], closed: null }); };
  const cashMove = (a, why) => { const s = openShift(); put('shifts', s.id, { ...s, moves: [...s.moves, { at: Date.now(), a, why, by: S.user || '' }] }); };
  function closeShift(counted, note) { const s = openShift(), f = shiftFigures(s); return put('shifts', s.id, { ...s, closed: Date.now(), closedBy: S.user || '', counted, expected: f.expected, diff: counted - f.expected, by_pay: f.by, total: f.total, sales: f.rows.length, note: note || '' }); }

  /* ---------- reports ---------- */
  function report(from, to) {
    const rows = allRows().filter(r => r.at >= from && r.at < to);
    const R = { rows, total: 0, n: 0, cost: 0, disc: 0, refunds: 0, groups: { time: 0, cafe: 0, service: 0 }, cat: {}, pay: {}, hour: Array(24).fill(0), item: {}, st: {}, day: {}, by: {} };
    const svc = new Set(shop().cats.filter(c => c.svc).map(c => c.n));
    rows.forEach(r => {
      const top = sum(r.lines.filter(l => l.k === 'topup'), lineTotal), net = r.total - top, gross = sum(r.lines, lineTotal) - top, k = gross ? net / gross : 0;
      R.total += net; r.ref ? R.refunds += -r.total : R.n++; R.disc += r.disc;
      R.hour[new Date(r.at).getHours()] += net;
      const d = dayKey(r.at); R.day[d] = (R.day[d] || 0) + net;
      if (r.by) R.by[r.by] = (R.by[r.by] || 0) + net;
      r.pays.forEach(p => R.pay[p.m] = (R.pay[p.m] || 0) + p.a);
      r.lines.forEach(l => {
        if (l.k === 'topup') return;
        const a = lineTotal(l) * k; R.cost += (l.u || 0) * l.q;
        R.cat[l.c] = (R.cat[l.c] || 0) + a;
        R.groups[l.k === 'time' || l.k === 'voucher' ? 'time' : svc.has(l.c) ? 'service' : 'cafe'] += a;
        if (l.k === 'time') { const s = R.st[l.st] = R.st[l.st] || { a: 0, tm: 0 }; s.a += a; s.tm += l.tm || 0; }
        else { const it = R.item[l.n] = R.item[l.n] || { n: l.n, q: 0, a: 0, u: 0, c: l.c }; it.q += l.q; it.a += a; it.u += (l.u || 0) * l.q; }
      });
    });
    R.margin = R.total ? (R.total - R.cost) / R.total : 0;
    R.avg = R.n ? R.total / R.n : 0;
    return R;
  }
  /* Average share of PCs in use for each weekday and hour. */
  function occupancy(from, to) {
    const use = Array.from({ length: 7 }, () => Array(24).fill(0)), days = Array(7).fill(0);
    const pcs = Object.values(S.stations).filter(s => s.kind === 'pc').length || 1;
    for (let t = midnight(from); t < to; t = addDays(t, 1)) days[new Date(t).getDay()]++;
    allRows().forEach(r => r.at >= from && r.at < to && r.lines.forEach(l => {
      if (l.k !== 'time' || !l.tm) return;
      let t = l.from, end = l.from + l.tm * MIN;
      while (t < end) { const d = new Date(t), next = Math.min(end, new Date(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours() + 1).getTime()); use[d.getDay()][d.getHours()] += (next - t) / HOUR; t = next; }
    }));
    return use.map((h, i) => h.map(x => days[i] ? Math.min(1, x / days[i] / pcs) : 0));
  }
  const lowStock = () => Object.entries(S.stock).filter(([, s]) => !s.fresh && s.qty <= s.low).map(([id, s]) => ({ id, ...s }));
  function attention(now) {
    const a = [];
    Object.entries(S.stations).forEach(([id, st]) => {
      if (st.help) a.push({ w: 0, kind: 'help', id, t: st.name + ' is calling for staff', s: st.help.why || 'Needs help' });
      const x = status(st, now), s = st.session;
      if (x === 'up') a.push({ w: 1, kind: 'up', id, t: st.name + ' has run out of time', s: (s.guest || 'Guest') + ', ' + spanText(Math.floor(-left(s, now) / MIN)) + ' over' });
      if (x === 'soon') a.push({ w: 3, kind: 'soon', id, t: st.name + ' ends in ' + Math.max(1, Math.ceil(left(s, now) / MIN)) + ' min', s: s.guest || 'Guest' });
    });
    Object.entries(S.orders).forEach(([id, o]) => { const m = Math.floor((now - o.at) / MIN); if (o.state === 'new' && m >= 8) a.push({ w: 2, kind: 'order', id, t: 'Order for ' + o.where + ' has waited ' + m + ' min', s: o.items.map(i => i.q + ' ' + i.n).join(', ') }); });
    const low = lowStock(); if (low.length) a.push({ w: 4, kind: 'stock', id: 'low', t: low.length + (low.length > 1 ? ' items are' : ' item is') + ' running low', s: low.slice(0, 3).map(s => s.n).join(', ') });
    return a.sort((x, y) => x.w - y.w);
  }

  /* ---------- words ---------- */
  const spanText = m => { m = Math.round(m); const h = Math.floor(m / 60), r = m % 60; return h ? h + ' h' + (r ? ' ' + r + ' min' : '') : r + ' min'; };
  const clock = ms => { const n = ms < 0, s = Math.floor(Math.abs(ms) / 1000), h = Math.floor(s / 3600); return (n ? '\u2212' : '') + (h ? h + ':' + pad(Math.floor(s / 60) % 60) : Math.floor(s / 60)) + ':' + pad(s % 60); };
  const hhmm = t => { const d = new Date(t); return pad(d.getHours()) + ':' + pad(d.getMinutes()); };

  /* ---------- quick commands: "7 1h", "bill 7", "add 7 30m", "latte 7", "2 cappuccino" ---------- */
  function parseMins(w) { let m = /^(\d+(?:\.\d+)?)h(?:(\d+)m?)?$/.exec(w); if (m) return Math.round(parseFloat(m[1]) * 60) + (+m[2] || 0); m = /^(\d+)(?:m|min|mins)$/.exec(w); return m ? +m[1] : null; }
  const seatByWord = w => { const e = Object.entries(S.stations); return (e.find(([, s]) => s.name.toLowerCase().replace(/\s/g, '') === w) || (/^\d+$/.test(w) && e.find(([, s]) => s.kind === 'pc' && +(s.name.match(/\d+/) || [])[0] === +w)) || [null])[0]; };
  function suggest(text) {
    const q = text.trim().toLowerCase(); if (!q) return [];
    const out = [], v = findVoucher(q);
    if (v) out.push({ t: 'Voucher ' + v.code, s: spanText(v.c.left) + ' left, ' + ({ new: 'not sold yet', sold: 'ready to use', used: 'used', void: 'cancelled' })[v.c.s], act: ['voucher', v.code] });
    const words = q.replace(/\b(pc|table)\s+(\d+)/g, '$1$2').split(/\s+/);
    let seat = null, mins = null, verb = null, qty = null; const rest = [];
    const verbs = { start: 'start', bill: 'bill', stop: 'bill', pay: 'bill', close: 'bill', add: 'extend', extend: 'extend', pause: 'pause', resume: 'pause', open: 'open' };
    words.forEach((w, i) => {
      const m = parseMins(w), s = seatByWord(w);
      if (m) mins = m; else if (verbs[w]) verb = verbs[w];
      else if (/^\d+$/.test(w) && i === 0 && words.length > 1 && !parseMins(words[1]) && !verbs[words[1]]) qty = +w;
      else if (s) seat = s; else rest.push(w);
    });
    const st = seat && S.stations[seat], word = rest.join(' ');
    if (st && !word) {
      if (!st.session && !st.off) {
        if (st.kind === 'table') out.push({ t: 'Open a tab for ' + st.name, act: ['start', seat, 'table'] });
        else { (mins ? [mins] : [30, 60, 120]).forEach(m => out.push({ t: 'Start ' + st.name + ' for ' + spanText(m), s: fmt(priceMins(rateFor(st, Date.now()), m)), act: ['start', seat, 'timed', m] })); if (!mins) out.push({ t: 'Start ' + st.name + ' with open time', s: 'Pay when they leave', act: ['start', seat, 'open'] }); }
      } else if (st.session) {
        if (mins || verb === 'extend') out.push({ t: 'Add ' + spanText(mins || 30) + ' to ' + st.name, act: ['extend', seat, mins || 30] });
        if (!mins) out.push({ t: 'Bill ' + st.name, s: fmt(due(st, Date.now())), act: ['bill', seat] });
        if (st.kind === 'pc' && !mins) out.push({ t: (st.session.pausedAt ? 'Resume ' : 'Pause ') + st.name, act: ['pause', seat] });
      }
      out.push({ t: 'Show ' + st.name, act: ['seat', seat] });
      if (verb === 'pause') out.sort((a, b) => (b.act[0] === 'pause') - (a.act[0] === 'pause'));
    }
    if (word) {
      Object.values(S.menu).filter(i => !i.hide && i.n.toLowerCase().includes(word)).slice(0, 5).forEach(i => out.push(st && st.session
        ? { t: 'Add ' + (qty || 1) + ' ' + i.n + ' to ' + st.name, s: fmt(i.p * (qty || 1)), act: ['tab', seat, i.id, qty || 1] }
        : { t: 'Ring up ' + (qty || 1) + ' ' + i.n, s: fmt(i.p * (qty || 1)), act: ['ring', i.id, qty || 1] }));
      Object.entries(S.members).filter(([, m]) => (m.name + ' ' + m.phone).toLowerCase().includes(word)).slice(0, 3).forEach(([id, m]) => out.push({ t: m.name, s: 'Member, wallet ' + fmt(m.wallet), act: ['member', id] }));
      root.VIEWS && root.VIEWS.filter(x => x[1].toLowerCase().startsWith(word)).forEach(x => out.push({ t: 'Go to ' + x[1], act: ['go', x[0]] }));
    }
    return out.slice(0, 7);
  }

  /* ---------- starter shop ---------- */
  const DEFAULT_SHOP = {
    name: 'Palm Street Net & Coffee', address: '', phone: '', vatNo: '', vat: 15, cur: 'N$', footer: 'Thank you, see you again.',
    zones: [{ id: 'std', n: 'Standard', rate: 2000 }, { id: 'game', n: 'Gaming', rate: 3500 }],
    packs: [{ m: 30 }, { m: 60 }, { m: 120 }, { m: 180, off: 10 }, { m: 300, off: 20 }],
    block: 5, minMins: 15, warn: 5, happy: { on: true, from: '08:00', to: '10:00', off: 25 },
    cats: [{ n: 'Coffee' }, { n: 'Cold drinks' }, { n: 'Food' }, { n: 'Print and copy', svc: 1 }, { n: 'Services', svc: 1 }],
    stampCat: 'Coffee', stampGoal: 9,
    mods: [
      { id: 'size', n: 'Size', o: [{ n: 'Regular', p: 0, base: 1 }, { n: 'Large', p: 800, use: [['milk', 80]] }] },
      { id: 'milk', n: 'Milk', o: [{ n: 'Full cream', p: 0, base: 1 }, { n: 'Low fat', p: 0 }, { n: 'Oat', p: 1000 }] },
      { id: 'extra', n: 'Extras', many: 1, o: [{ n: 'Extra shot', p: 800, use: [['beans', 9]] }, { n: 'Vanilla', p: 700, use: [['syrup', 15]] }, { n: 'Caramel', p: 700, use: [['syrup', 15]] }, { n: 'Cream', p: 800 }] },
      { id: 'sugar', n: 'Sugar', o: [{ n: 'No sugar', p: 0, base: 1 }, { n: '1 sugar', p: 0 }, { n: '2 sugars', p: 0 }] }
    ]
  };
  const STOCK = [
    ['beans', 'Coffee beans', 'g', 6400, 1500, 34], ['milk', 'Fresh milk', 'ml', 18500, 6000, 2.4], ['choc', 'Chocolate powder', 'g', 1400, 400, 18], ['tea', 'Rooibos bags', 'bags', 92, 30, 120],
    ['syrup', 'Flavour syrup', 'ml', 900, 250, 16], ['cup', 'Takeaway cups', 'cups', 340, 100, 95], ['bread', 'Bread', 'slices', 34, 12, 130], ['cheese', 'Cheese', 'slices', 9, 12, 260],
    ['muf', 'Muffins', 'each', 11, 6, 900], ['pie', 'Beef pies', 'each', 14, 6, 1350], ['vet', 'Vetkoek', 'each', 26, 10, 420], ['water', 'Water 500 ml', 'bottles', 41, 24, 620], ['can', 'Cool drink cans', 'cans', 58, 24, 950],
    ['paper', 'A4 paper', 'sheets', 1240, 500, 16], ['bw', 'Black toner', 'pages', 2100, 400, 22], ['col', 'Colour toner', 'pages', 160, 200, 190], ['lam', 'Laminating pouches', 'pouches', 44, 20, 380], ['photo', 'Photo paper', 'sheets', 60, 20, 420], ['usb', 'USB sticks 16 GB', 'each', 7, 4, 7200]
  ];
  const hot = ['size', 'milk', 'extra', 'sugar'];
  const MENU = [
    ['Espresso', 'Coffee', 2200, 'espresso', [['beans', 18]], ['extra', 'sugar'], 1], ['Americano', 'Coffee', 2800, 'americano', [['beans', 18]], ['size', 'extra', 'sugar'], 1], ['Flat white', 'Coffee', 3600, 'flatwhite', [['beans', 18], ['milk', 160]], hot, 1], ['Cappuccino', 'Coffee', 3500, 'cappuccino', [['beans', 18], ['milk', 150]], hot, 1], ['Latte', 'Coffee', 3800, 'latte', [['beans', 18], ['milk', 220]], hot, 1], ['Mocha', 'Coffee', 4200, 'mocha', [['beans', 18], ['milk', 180], ['choc', 20]], hot, 1], ['Hot chocolate', 'Coffee', 3800, 'choc', [['choc', 30], ['milk', 220]], ['size', 'milk', 'sugar'], 1], ['Rooibos', 'Coffee', 2200, 'rooibos', [['tea', 1]], ['size', 'sugar'], 1],
    ['Iced latte', 'Cold drinks', 4200, 'iced', [['beans', 18], ['milk', 180]], ['milk', 'extra'], 1], ['Milkshake', 'Cold drinks', 4500, 'shake', [['milk', 260], ['syrup', 20]], [], 1], ['Cool drink', 'Cold drinks', 1800, 'can', [['can', 1]], []], ['Water', 'Cold drinks', 1500, 'water', [['water', 1]], []],
    ['Toasted cheese', 'Food', 3800, 'toast', [['bread', 2], ['cheese', 2]], [], 1], ['Vetkoek', 'Food', 1200, 'vetkoek', [['vet', 1]], []], ['Beef pie', 'Food', 2800, 'pie', [['pie', 1]], [], 1], ['Muffin', 'Food', 2500, 'muffin', [['muf', 1]], []],
    ['Print black', 'Print and copy', 200, 'printbw', [['paper', 1], ['bw', 1]], []], ['Print colour', 'Print and copy', 800, 'printcol', [['paper', 1], ['col', 1]], []], ['Copy', 'Print and copy', 150, 'copy', [['paper', 1], ['bw', 1]], []], ['Scan to email', 'Print and copy', 500, 'scan', [], []], ['Laminate A4', 'Print and copy', 2000, 'laminate', [['lam', 1]], []],
    ['ID photos, 4', 'Services', 6000, 'photos', [['photo', 1]], []], ['CV typing', 'Services', 5000, 'typing', [], []], ['Online form help', 'Services', 3000, 'form', [], []], ['USB stick 16 GB', 'Services', 15000, 'usb', [['usb', 1]], []], ['Wi-Fi, 1 hour', 'Services', 1000, 'wifi', [], []]
  ];
  function starter(o) {
    const D = {}; COLS.forEach(c => D[c] = {});
    D.config.shop = { ...DEFAULT_SHOP, ...o.shop, zones: o.zones };
    let n = 0;
    o.zones.forEach(z => { for (let i = 0; i < z.count; i++) { n++; D.stations['pc' + pad(n)] = { name: 'PC ' + n, kind: 'pc', zone: z.id, session: null, sort: n }; } });
    D.config.shop.zones = o.zones.filter(z => z.count || z.id === 'std').map(({ count, ...z }) => z);
    for (let i = 1; i <= o.tables; i++) D.stations['tb' + pad(i)] = { name: 'Table ' + i, kind: 'table', zone: 'table', session: null, sort: 500 + i };
    MENU.forEach((m, i) => { const id = 'm' + pad(i + 1); D.menu[id] = { id, n: m[0], cat: m[1], p: m[2], art: m[3], use: m[4], mods: m[5], prep: !!m[6], sort: i }; });
    STOCK.forEach((s, i) => D.stock[s[0]] = { n: s[1], unit: s[2], qty: o.empty ? 0 : s[3], low: s[4], cost: s[5], sort: i, ...(o.empty ? { fresh: true } : {}) });
    o.staff.forEach((n, i) => D.staff['p' + (i + 1)] = { name: n });
    return D;
  }
  function createShop(o) { const D = starter(o); if (o.logo) D.config.logo = { src: o.logo }; COLS.forEach(c => Object.entries(D[c]).forEach(([id, d]) => put(c, id, d))); }

  /* ---------- demo café: an invented month of trading ---------- */
  function demo(now = Date.now()) {
    stop(); S.mode = 'demo'; S.ready = true;
    let seed = 20261; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, pick = a => a[Math.floor(rnd() * a.length)];
    const D = starter({ shop: { address: '12 Palm Street, Oshakati', phone: '065 555 0142' }, zones: [{ id: 'std', n: 'Standard', rate: 2000, count: 10 }, { id: 'game', n: 'Gaming', rate: 3500, count: 5 }], tables: 4, staff: ['Selma', 'Petrus', 'Ndapewa'] });
    COLS.forEach(c => S[c] = D[c]); S.user = 'Selma';
    const menu = Object.values(D.menu), pcs = Object.entries(D.stations).filter(([, s]) => s.kind === 'pc');
    const names = [['Tuli Shikongo', 7, 18500], ['Johannes Nangolo', 9, 6200], ['Maria Amukoto', 3, 0], ['Festus Haufiku', 5, 24000], ['Lahja Iipinge', 1, 4500], ['Simon Kapenda', 8, 0]];
    names.forEach(([name, stamps, wallet], i) => D.members['c' + (i + 1)] = { name, phone: '081 555 0' + (110 + i * 13), stamps, wallet, visits: 6 + i * 5, spent: 42000 + i * 31000, joined: addDays(now, -90 + i * 9), last: now - (i + 1) * 7 * HOUR });
    const lineFor = it => { const { use, prep, ...l } = makeLine(it, it.mods.includes('size') && rnd() < .3 ? [DEFAULT_SHOP.mods[0].o[1]] : [], it.cat === 'Print and copy' ? 1 + Math.floor(rnd() * 9) : rnd() < .15 ? 2 : 1); return l; };
    const curve = [0, 0, 0, 0, 0, 0, 0, 0, .35, .55, .7, .75, .9, .85, .8, 1, 1.15, 1.2, .95, .6, 0, 0, 0, 0];
    const weigh = it => ({ Coffee: 5, 'Cold drinks': 2.4, Food: 2.6, 'Print and copy': 3, Services: .55 })[it.cat] * (/Cappuccino|Latte|Print black/.test(it.n) ? 2 : 1), bag = menu.flatMap(it => Array(Math.round(weigh(it) * 4)).fill(it));
    const today = midnight(now), shiftId = 'sdemo';
    D.shifts[shiftId] = { id: shiftId, opened: Math.max(today + 7.75 * HOUR, today) > now ? now - HOUR : today + 7.75 * HOUR, by: 'Selma', float: 50000, moves: [], closed: null };
    for (let d = 34; d >= 0; d--) {
      const t0 = addDays(today, -d), wd = new Date(t0).getDay(), rows = [], growth = 1 + (34 - d) * .006, dayF = [.55, .85, .85, .95, 1, 1.25, 1.15][wd] * growth * (.9 + rnd() * .2);
      const sid = d ? 'sd' + d : shiftId;
      for (let h = 8; h < 20; h++) {
        const n = Math.round(8.4 * curve[h] * dayF + rnd() - .5);
        for (let i = 0; i < n; i++) {
          const at = t0 + h * HOUR + Math.floor(rnd() * HOUR); if (at > now - 3 * MIN) continue;
          const lines = [];
          if (rnd() < .5) { const [st, s] = pick(rnd() < .42 && h > 12 ? pcs.slice(10) : pcs), tm = pick([30, 30, 60, 60, 60, 120, 120, 180]); lines.push({ k: 'time', n: s.name + ' time', c: 'PC time', q: 1, p: priceMins(zoneOf(s).rate, tm), u: 0, m: spanText(tm), st, tm, z: s.zone, from: at - tm * MIN * .8 }); }
          if (!lines.length || rnd() < .4) { lines.push(lineFor(pick(bag))); if (rnd() < .3) lines.push(lineFor(pick(bag))); }
          const total = sum(lines, lineTotal), r = rnd(), dt = new Date(at);
          rows.push({ no: pad(dt.getMonth() + 1) + pad(dt.getDate()) + '-' + pad(h) + pad(dt.getMinutes()) + pad(dt.getSeconds()), at, by: h < 14 ? 'Selma' : pick(['Petrus', 'Ndapewa']), shift: sid, where: lines[0].k === 'time' ? lines[0].n.replace(' time', '') : 'Counter', lines, disc: 0, total, vat: vatIn(total), pays: [{ m: r < .52 ? 'cash' : r < .84 ? 'card' : 'mobile', a: total }], tend: 0, chg: 0, mem: null, codes: [] });
        }
      }
      rows.sort((a, b) => a.at - b.at);
      D.sales[dayKey(t0) + '_demo_0'] = { day: dayKey(t0), rows };
      if (d && d < 8) { const cash = sum(rows, r => r.pays[0].m === 'cash' ? r.total : 0), diff = pick([0, 0, 0, -500, 1000, -2000]); D.shifts[sid] = { id: sid, opened: t0 + 7.75 * HOUR, by: 'Selma', float: 50000, moves: [], closed: t0 + 20.2 * HOUR, closedBy: 'Petrus', expected: 50000 + cash, counted: 50000 + cash + diff, diff, total: sum(rows, r => r.total), sales: rows.length, note: '' }; }
    }
    D.shifts[shiftId].moves = [{ at: now - 50 * MIN, a: -6500, why: 'Milk from the shop next door', by: 'Selma' }];
    const L = (n, q = 1) => { const { use, prep, ...l } = makeLine(menu.find(m => m.n === n), [], q); return { ...l, sent: true, lid: uid(6) }; };
    const sit = (id, s) => { const st = D.stations[id]; D.stations[id] = { ...st, session: { lines: [], timePaid: 0, paidMins: 0, guest: '', memberId: null, rate: st.kind === 'pc' ? zoneOf(st).rate : 0, look: Math.floor(rnd() * 997), ...s } }; };
    const paid = (id, m) => priceMins(zoneOf(D.stations[id]).rate, m);
    sit('pc01', { kind: 'timed', mins: 120, start: now - 71 * MIN, timePaid: paid('pc01', 120), paidMins: 120, guest: 'Tuli', memberId: 'c1', lines: [L('Cappuccino')] });
    sit('pc02', { kind: 'open', start: now - 38 * MIN, guest: 'Frieda' });
    sit('pc04', { kind: 'timed', mins: 60, start: now - 56.6 * MIN, timePaid: paid('pc04', 60), paidMins: 60 });
    sit('pc05', { kind: 'timed', mins: 30, start: now - 32 * MIN, guest: 'Elias', lines: [L('Print black', 6)] });
    sit('pc07', { kind: 'timed', mins: 60, start: now - 22 * MIN, guest: 'Hilma', lines: [L('Latte'), L('Muffin')] });
    sit('pc08', { kind: 'open', start: now - 94 * MIN, pausedAt: now - 6 * MIN, guest: 'Pastor Uugwanga' });
    sit('pc10', { kind: 'timed', mins: 120, start: now - 15 * MIN });
    sit('pc11', { kind: 'timed', mins: 180, start: now - 124 * MIN, timePaid: paid('pc11', 180), paidMins: 180, guest: 'Johannes', memberId: 'c2', lines: [L('Cool drink', 2)] });
    sit('pc12', { kind: 'timed', mins: 180, start: now - 122 * MIN, guest: 'Simon', memberId: 'c6' });
    sit('pc13', { kind: 'timed', mins: 120, start: now - 48 * MIN, guest: 'Festus', memberId: 'c4', lines: [L('Beef pie')] });
    sit('pc15', { kind: 'open', start: now - 51 * MIN });
    sit('tb01', { kind: 'table', start: now - 24 * MIN, guest: 'Lahja', memberId: 'c5', lines: [L('Flat white', 2), L('Toasted cheese')] });
    sit('tb03', { kind: 'table', start: now - 9 * MIN, lines: [L('Rooibos'), L('Vetkoek', 2)] });
    D.stations.pc09 = { ...D.stations.pc09, off: 'Keyboard being replaced' };
    const O = (id, m, where, st, items, via) => D.orders[id] = { at: now - m * MIN, where, st, via: via || 'till', state: 'new', items: items.map(([n, q, m]) => ({ n, q, m: m || '', id: (menu.find(x => x.n === n) || {}).id, done: false })) };
    O('o1', 9, 'Table 1', 'tb01', [['Flat white', 2, 'Oat'], ['Toasted cheese', 1]]); D.orders.o1.items[0].done = true;
    O('o2', 4, 'PC 7', 'pc07', [['Latte', 1, 'Large, Vanilla']], 'seat'); O('o3', 2, 'Table 3', 'tb03', [['Rooibos', 1, '1 sugar']]); O('o4', 1, 'Takeaway', null, [['Cappuccino', 2, 'Large'], ['Mocha', 1]]);
    const vs = {}; ['K7PM-4QXH', 'T3WD-9NCA', 'H8RB-2VKE', 'X5JG-6MTP', 'C9QF-3HWN', 'M4VE-8KDR'].forEach((c, i) => vs[c] = { m: 60, left: 60, p: 2000, s: i < 2 ? 'sold' : i === 2 ? 'used' : 'new' });
    D.vouchers.v1 = { made: now - 2 * DAY, label: 'One-hour cards', m: 60, p: 2000, codes: vs };
    D.log[dayKey(now) + '_demo_0'] = { day: dayKey(now), rows: [{ at: now - 140 * MIN, by: 'Selma', what: 'Removed 1 × Muffin (N$25.00) from PC 3' }, { at: now - 50 * MIN, by: 'Selma', what: 'Took N$65.00 from the drawer: Milk from the shop next door' }] };
    changed();
  }

  const api = { S, COLS, MIN, HOUR, DAY, pad, dayKey, midnight, addDays, uid, sum, put, del, changed, subscribe: f => { subs.add(f); return () => subs.delete(f); }, setNotify: f => notify = f, goLive, stop, loadHistory, shop, logo, fmt, toCents, vatIn, inHappy, zoneOf, rateFor, priceMins, elapsed, left, billMins, timeCost, timeDue, lineTotal, tabTotal, due, status, setSession, startSession, extend, pause, toOpen, move, endSession, saveLeft, costOf, makeLine, canMake, useStock, newOrder, addToTab, removeFromTab, makeVouchers, findVoucher, setVoucher, emptyCart, billStation, freeValue, totals, openShift, logIt, checkout, refund, allRows, shiftFigures, startShift, cashMove, closeShift, report, occupancy, lowStock, attention, spanText, clock, hhmm, suggest, DEFAULT_SHOP, createShop, demo };
  root.Crema = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
