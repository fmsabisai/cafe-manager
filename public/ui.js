/* Crema: shared interface pieces, the floor and the till. */
const { html, render, useState, useEffect, useMemo, useRef } = htmPreact;
const { S, MIN, fmt, sum } = Crema;
const VIEWS = window.VIEWS = [['floor', 'Floor'], ['till', 'Till'], ['queue', 'Orders'], ['vouchers', 'Vouchers'], ['members', 'Members'], ['stock', 'Stock'], ['reports', 'Reports'], ['cashup', 'Cash-up'], ['settings', 'Settings']];
const mem = { get(k) { try { return localStorage.getItem('crema.' + k); } catch { return null; } }, set(k, v) { try { v == null ? localStorage.removeItem('crema.' + k) : localStorage.setItem('crema.' + k, v); } catch { } } };
const ui = { view: 'floor', sel: null, cart: Crema.emptyCart(), held: [], dialog: null, toasts: [], mode: null, seat: null, cat: 'All', find: '', db: null, link: 'demo', mute: mem.get('mute') === '1', range: 'week', member: null };
let queued = false, now = Date.now();
function draw() { if (queued) return; queued = true; requestAnimationFrame(paint); setTimeout(paint, 60); }
function paint() { if (!queued) return; queued = false; now = Date.now(); render(html`<${App}/>`, document.getElementById('app')); }
function set(p) { Object.assign(ui, p); draw(); }
const go = view => { set({ view, seat: null }); if (location.hash.slice(1) !== view) location.hash = view; };
const open = (t, p) => set({ dialog: { t, ...p } }), shut = () => set({ dialog: null });
function toast(text, kind, undo) { const t = { id: Crema.uid(5), text, kind, undo }; set({ toasts: [...ui.toasts, t].slice(-3) }); setTimeout(() => set({ toasts: ui.toasts.filter(x => x !== t) }), undo ? 7000 : 4200); }
Crema.setNotify(toast);

/* sound: made on the spot, so there is nothing to download */
let audio = null; addEventListener('pointerdown', () => { try { audio = audio || new AudioContext(); audio.resume(); } catch { } }, { passive: true });
function chime(notes) { if (ui.mute || !audio) return; notes.forEach((f, i) => { const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + i * .14; o.type = 'triangle'; o.frequency.value = f; g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.16, t + .02); g.gain.exponentialRampToValueAtTime(.0001, t + .4); o.connect(g).connect(audio.destination); o.start(t); o.stop(t + .45); }); }

const Ico = ({ k, s }) => html`<span style="display:inline-flex" dangerouslySetInnerHTML=${{ __html: Art.icon(k, s) }}/>`;
const Pic = ({ k, s }) => html`<span class="artbox" style="display:inline-flex;flex:none" dangerouslySetInnerHTML=${{ __html: Art.art(k, s) }}/>`;
const Field = ({ l, children }) => html`<label>${l}${children}</label>`;
const night = () => { const t = document.documentElement.dataset.theme; return t ? t === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches; };
const seats = () => Object.entries(S.stations).map(([id, s]) => ({ id, ...s })).sort((a, b) => a.sort - b.sort);
const members = () => Object.entries(S.members).map(([id, m]) => ({ id, ...m })).sort((a, b) => a.name.localeCompare(b.name));
const menuItems = () => Object.values(S.menu).filter(m => !m.hide).sort((a, b) => a.sort - b.sort);
const PAY = { cash: 'Cash', card: 'Card', mobile: 'Mobile wallet', wallet: 'Member wallet' };
function saveFile(filename, data) {
  const u = URL.createObjectURL(new Blob([data])), a = document.createElement('a'); a.href = u; a.download = filename; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000);
}
function printHtml(html) {
  document.getElementById('paper')?.remove();
  const f = document.createElement('iframe'); f.id = 'paper'; f.title = 'Printing'; f.style.cssText = 'position:fixed;width:0;height:0;border:0;visibility:hidden';
  f.onload = () => { f.contentWindow.focus(); f.contentWindow.print(); }; f.srcdoc = html; document.body.append(f);
}
/* Any picture the owner picks becomes a small one that fits in the records and on a slip. */
async function readLogo(file) {
  if (!file || !/^image\//.test(file.type)) throw Error('Choose a picture file, such as PNG or JPG.');
  const url = URL.createObjectURL(file);
  try {
    const im = new Image(); im.src = url; await im.decode().catch(() => { throw Error('That picture could not be opened. Try a PNG or JPG.'); });
    const w = im.naturalWidth || 300, h = im.naturalHeight || 300, k = Math.min(1, 360 / Math.max(w, h)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
    const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(im, 0, 0, c.width, c.height); let s = c.toDataURL('image/png');
    if (s.length > 250000) { x.globalCompositeOperation = 'destination-over'; x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); s = c.toDataURL('image/jpeg', .88); }
    return s;
  } finally { URL.revokeObjectURL(url); }
}
const Logo = ({ s }) => Crema.logo() ? html`<img class="logo" src=${Crema.logo()} alt="" style=${'height:' + s + 'px'}/>` : '';
const LogoPick = ({ src, onPick }) => html`<div class="row logopick">${src ? html`<img class="logo" src=${src} alt="Your logo"/>` : html`<span class="nologo">No logo</span>`}<label class="btn">${src ? 'Change logo' : 'Add your logo'}<input type="file" id="logofile" accept="image/*" onChange=${async e => { const f = e.target.files[0]; e.target.value = ''; if (f) try { onPick(await readLogo(f)); } catch (x) { toast(x.message, 'bad'); } }}/></label>${src && html`<button type="button" class="btn" onClick=${() => onPick('')}>Remove</button>`}</div>`;
/* The window, the browser tab and the taskbar carry the café's name and logo too. */
let branded = '';
function brand() {
  const n = S.mode === 'live' && S.config.shop ? S.config.shop.name : '', k = n + Crema.logo(); if (k === branded) return; branded = k;
  document.title = n ? n + ' | Cafe Manager' : 'Cafe Manager'; document.getElementById('fav').href = Crema.logo() || 'assets/icon.svg'; window.desktop?.brand({ name: n, logo: Crema.logo() });
}
async function copy(text) { try { await navigator.clipboard.writeText(text); toast('Copied'); } catch { toast('Copying was blocked by the browser', 'bad'); } }

function Dialog({ title, wide, children, onClose }) {
  const r = useRef(); useEffect(() => { const d = r.current; d.showModal(); return () => d.close(); }, []);
  const close = onClose || shut;
  return html`<dialog ref=${r} class=${wide ? 'wide' : ''} aria-label=${title} onCancel=${e => { e.preventDefault(); close(); }}><div class="dlg"><header><h2>${title}</h2><button class="btn sq" aria-label="Close" onClick=${close}><${Ico} k="x"/></button></header>${children}</div></dialog>`;
}

/* ---------- actions used in many places ---------- */
const byId = id => S.stations[id];
function bill(id, mode = 'close') {
  if (ui.cart.lines.length && !ui.cart.mode) ui.held = [...ui.held, ui.cart];
  const cart = Crema.billStation(id, mode); set({ cart, sel: null, seat: null }); go('till');
}
function start(id, o, payNow) {
  const st = byId(id), s = Crema.startSession(id, o);
  if (!s) return toast(o.voucher ? 'That code cannot be used. It may be unsold, used or mistyped.' : st.name + ' is not free', 'bad');
  toast(st.name + (s.kind === 'open' ? ' started with open time' : s.kind === 'table' ? ' tab opened' : ' started for ' + Crema.spanText(s.mins)), '', payNow || o.voucher ? null : () => { const x = byId(id).session; if (x && !x.timePaid && !x.lines.length) Crema.endSession(id); else toast('That seat already has a payment or an order, so it stays open', 'bad'); });
  if (payNow && s.kind === 'timed' && !o.voucher) bill(id, 'keep');
}
const addLine = line => {
  const c = ui.cart, i = c.lines.findIndex(l => !l.sent && l.k === line.k && l.id === line.id && l.m === line.m && l.p === line.p && !l.code && line.k !== 'topup');
  set({ cart: { ...c, lines: i < 0 ? [...c.lines, line] : c.lines.map((l, j) => j === i ? { ...l, q: l.q + line.q } : l) } });
};
function run(a) {
  const [k, x, y, z] = a;
  if (k === 'go') go(x);
  if (k === 'seat') { set({ sel: x }); go('floor'); }
  if (k === 'start') start(x, y === 'table' ? {} : { kind: y, mins: z });
  if (k === 'extend') { Crema.extend(x, y); toast(Crema.spanText(y) + ' added to ' + byId(x).name, '', () => Crema.extend(x, -y)); }
  if (k === 'pause') Crema.pause(x);
  if (k === 'bill') bill(x);
  if (k === 'tab') { Crema.addToTab(x, [Crema.makeLine(S.menu[y], [], z)]); toast(z + ' × ' + S.menu[y].n + ' added to ' + byId(x).name); }
  if (k === 'ring') { addLine(Crema.makeLine(S.menu[x], [], y)); go('till'); }
  if (k === 'member') { set({ member: x }); go('members'); }
  if (k === 'voucher') { set({ code: x }); go('vouchers'); }
}

function Command() {
  const [q, setQ] = useState(''), [i, setI] = useState(0), ref = useRef(), list = Crema.suggest(q);
  useEffect(() => { const f = e => { if ((e.key === 'k' && (e.ctrlKey || e.metaKey)) || (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(e.target.tagName))) { e.preventDefault(); ref.current.focus(); } }; addEventListener('keydown', f); return () => removeEventListener('keydown', f); }, []);
  const pick = x => { setQ(''); setI(0); ref.current.blur(); run(x.act); };
  return html`<div class="cmd"><${Ico} k="search"/><input id="cmd" ref=${ref} value=${q} autocomplete="off" role="combobox" aria-expanded=${!!list.length} aria-controls="cmdl" aria-label="Quick command" placeholder="Try: 3 1h, latte 7, bill 5" onInput=${e => { setQ(e.target.value); setI(0); }} onBlur=${() => setTimeout(() => setQ(''), 180)}
    onKeyDown=${e => { if (e.key === 'ArrowDown') { e.preventDefault(); setI(Math.min(i + 1, list.length - 1)); } if (e.key === 'ArrowUp') { e.preventDefault(); setI(Math.max(0, i - 1)); } if (e.key === 'Enter' && list[i]) pick(list[i]); if (e.key === 'Escape') { setQ(''); ref.current.blur(); } }}/>
    ${q && html`<ul id="cmdl" role="listbox">${list.length ? list.map((x, j) => html`<li role="option" aria-selected=${j === i} onMouseEnter=${() => setI(j)} onMouseDown=${e => { e.preventDefault(); pick(x); }}>${x.t}<span>${x.s || ''}</span></li>`) : html`<li>Nothing matches. Type a seat number, a drink, a member or a voucher code.</li>`}</ul>`}</div>`;
}

/* ---------- floor ---------- */
const WORD = { free: 'Free', busy: 'In use', open: 'Open time', soon: 'Ending soon', up: 'Time up', paused: 'Paused', table: 'Tab open', off: 'Out of order' };
function clockOf(st, x) { const s = st.session; if (!s) return ''; if (x === 'table') return fmt(Crema.tabTotal(s), 1); return s.kind === 'timed' ? Crema.clock(Crema.left(s, now)) : Crema.clock(Crema.elapsed(s, now)); }
function Scene({ list }) {
  const n = night(), key = list.map(s => s.id + s.zone).join() + S.v * 0, plan = useMemo(() => Art.plan(list), [key]);
  const waiting = Object.values(S.orders).filter(o => o.state === 'new').length, sh = Crema.shop();
  const room = useMemo(() => Art.room(plan, sh, n, waiting), [plan, sh, n, waiting]);
  const [bx, by, bw, bh] = plan.box, order = [...list].sort((a, b) => plan.at[a.id][0] + plan.at[a.id][1] - plan.at[b.id][0] - plan.at[b.id][1]);
  const tap = id => set({ sel: ui.sel === id ? null : id });
  return html`<div class="scene" style=${'--ar:' + (bw / bh)}><svg viewBox=${plan.box.join(' ')} role="img" aria-label="The café floor, seen from above"><g dangerouslySetInnerHTML=${{ __html: room }}/>
    ${order.map(st => { const [x, y] = plan.at[st.id], w = Crema.status(st, now), s = st.session, look = s ? s.look || 0 : 0, food = s ? s.lines.filter(l => (S.menu[l.id] || {}).prep).length : 0; return html`<g key=${st.id} class=${'hit' + (ui.sel === st.id ? ' sel' : '')} onClick=${() => tap(st.id)} dangerouslySetInnerHTML=${{ __html: st.kind === 'pc' ? Art.pc(x, y, st, w, look, n, st.zone !== 'std', food) : Art.table(x, y, !!s, look, n, food) }}/>`; })}</svg>
    ${order.map(st => { const [x, y] = plan.at[st.id], w = Crema.status(st, now), p = st.kind === 'pc' ? Art.P(x + .78, y + .2, 1.78) : Art.P(x, y, st.session ? 1.55 : .9); return html`<button key=${st.id} class=${'pill c-' + w + (w === 'free' ? ' quiet' : '') + (st.help ? ' ring' : '')} aria-pressed=${ui.sel === st.id} aria-label=${st.name + ', ' + WORD[w] + ' ' + clockOf(st, w)} style=${`left:${(p[0] - bx) / bw * 100}%;top:${(p[1] - by) / bh * 100}%`} onClick=${() => tap(st.id)}>${w === 'free' || w === 'off' ? st.name.replace('Table ', 'T') : st.session ? html`<span>${st.name.replace('PC ', '').replace('Table ', 'T')}<small>${'\u2002' + clockOf(st, w)}</small></span>` : ''}</button>`; })}</div>`;
}
function SeatGrid({ list }) {
  const zones = [...Crema.shop().zones.map(z => [z.id, z.n + ', ' + fmt(z.rate, 1) + ' an hour']), ['table', 'Tables']];
  return zones.map(([z, n]) => { const l = list.filter(s => s.zone === z); return l.length ? html`<h3>${n}</h3><div class="seats">${l.map(st => { const w = Crema.status(st, now); return html`<button key=${st.id} class=${'seat c-' + w + (st.help ? ' ring' : '')} aria-pressed=${ui.sel === st.id} onClick=${() => set({ sel: st.id })}><b>${st.name}</b><span class="fig">${clockOf(st, w) || '\u00a0'}</span><span>${st.session && st.session.guest || WORD[w]}</span></button>`; })}</div>` : ''; });
}
function Floor() {
  const list = seats(), pcs = list.filter(s => s.kind === 'pc'), used = pcs.filter(s => s.session).length, free = pcs.filter(s => !s.session && !s.off).length;
  const phone = matchMedia('(max-width:900px)').matches, mode = ui.mode || (phone ? 'list' : 'room');
  const R = useMemo(() => Crema.report(Crema.midnight(now), now + 60000), [S.v]), open_ = sum(list, s => Crema.due(s, now));
  return html`<div class="floor"><div class=${'stage ' + (mode === 'list' ? 'lst' : 'room')}><div class="say"><h1>${used} of ${pcs.length} PCs in use</h1><p>${free ? free + ' free right now' : 'No PC is free'}</p></div>
    <div class="flip"><div class="seg"><button aria-pressed=${mode === 'room'} onClick=${() => set({ mode: 'room' })}>Room</button><button aria-pressed=${mode === 'list'} onClick=${() => set({ mode: 'list' })}>List</button></div></div>
    ${mode === 'list' ? html`<${SeatGrid} list=${list}/>` : html`<${Scene} list=${list}/><div class="foot"><span class="fig">${fmt(R.total, 1)}</span><span>taken today</span><span>${fmt(open_, 1)} still on open bills</span></div>`}</div>
    ${ui.sel && byId(ui.sel) ? html`<aside class="side sheet" key=${ui.sel + !!byId(ui.sel).session}><${Station} id=${ui.sel}/></aside>` : html`<aside class="side"><${Attention}/></aside>`}</div>`;
}
function Attention() {
  const a = Crema.attention(now), rows = Crema.allRows().slice(-400).sort((x, y) => y.at - x.at).slice(0, 5);
  return html`<h2>${a.length ? 'Needs you now' : 'All calm'}</h2>${a.length ? a.map(x => html`<button key=${x.kind + x.id} class=${'alert w' + x.w} onClick=${() => x.kind === 'stock' ? go('stock') : x.kind === 'order' ? go('queue') : set({ sel: x.id })}><b>${x.t}</b><span>${x.s}</span></button>`) : html`<p class="dim">No seat is out of time, no order is late and stock is fine. Tap any seat to start it.</p>`}
    <h3 style="margin-top:8px">Latest sales</h3><ul class="list">${rows.map(r => html`<li key=${r.no}><div>${r.lines.map(l => l.q > 1 ? l.q + ' ' + l.n : l.n).join(', ')}<small>${Crema.hhmm(r.at)}, ${r.where}</small></div><b>${fmt(r.total, 1)}</b></li>`)}</ul>`;
}
function MemberPick({ value, onChange, id }) { return html`<select id=${id || 'mpick'} value=${value || ''} onChange=${e => onChange(e.target.value || null)}><option value="">No member</option>${members().map(m => html`<option key=${m.id} value=${m.id}>${m.name}</option>`)}</select>`; }
function StartForm({ id, st }) {
  const [f, setF] = useState({ guest: '', memberId: null, pay: true, code: '', mins: '' }), up = p => setF({ ...f, ...p }), rate = Crema.rateFor(st, now), happy = Crema.inHappy(Crema.shop(), now);
  const begin = o => start(id, { guest: f.guest || (f.memberId ? S.members[f.memberId].name.split(' ')[0] : ''), memberId: f.memberId, ...o }, f.pay);
  if (st.off) return html`<p>${st.off}</p><button class="btn go" onClick=${() => Crema.put('stations', id, { ...st, off: null })}>Back in service</button>`;
  const who = html`<div class="g2"><${Field} l="Guest name"><input id="guest" value=${f.guest} placeholder="Optional" onInput=${e => up({ guest: e.target.value })}/><//><${Field} l="Member"><${MemberPick} value=${f.memberId} onChange=${v => up({ memberId: v })}/><//></div>`;
  if (st.kind === 'table') return html`${who}<button class="btn go big" onClick=${() => begin({})}>Open a tab</button>`;
  return html`<div class="packs">${Crema.shop().packs.map(p => html`<button key=${p.m} class="btn" onClick=${() => begin({ kind: 'timed', mins: p.m })}>${Crema.spanText(p.m)}<small>${fmt(Crema.priceMins(rate, p.m), 1)}</small></button>`)}<button class="btn" onClick=${() => begin({ kind: 'open' })}>Open<small>pay after</small></button></div>
    <p class="dim">${fmt(rate, 1)} an hour${happy ? ', happy hour price until ' + Crema.shop().happy.to : ''}.</p>
    <label class="ck"><input type="checkbox" id="paynow" checked=${f.pay} onChange=${e => up({ pay: e.target.checked })}/>Take payment before they sit down</label>${who}
    <form class="row" onSubmit=${e => { e.preventDefault(); +f.mins > 0 && begin({ kind: 'timed', mins: Math.min(1440, Math.round(+f.mins)) }); }}><input id="mins" style="flex:1" inputmode="numeric" aria-label="Other length in minutes" placeholder="Other length, minutes" value=${f.mins} onInput=${e => up({ mins: e.target.value })}/><button class="btn">Start</button></form>
    <form class="row" onSubmit=${e => { e.preventDefault(); begin({ voucher: f.code }); }}><input id="vcode" style="flex:1" aria-label="Voucher code" placeholder="Voucher code" value=${f.code} onInput=${e => up({ code: e.target.value })}/><button class="btn">Use code</button></form>`;
}
function Station({ id }) {
  const st = byId(id), w = Crema.status(st, now), s = st.session, [moving, setMoving] = useState(false), [why, setWhy] = useState(null);
  const head = html`<div class="row sp"><h2>${st.name}</h2><button class="btn sq sm" aria-label="Close panel" onClick=${() => set({ sel: null })}><${Ico} k="x"/></button></div>`;
  const help = st.help && html`<div class="alert w0"><b>${st.help.why || 'Called for staff'}</b><span><button class="link" style="color:inherit;text-decoration:underline" onClick=${() => Crema.put('stations', id, { ...st, help: null })}>Mark as handled</button></span></div>`;
  if (!s) return html`${head}${help}<p class="tag" style="justify-self:start">${WORD[w]}, ${st.kind === 'pc' ? Crema.zoneOf(st).n : 'dine in'}</p><${StartForm} id=${id} st=${st}/>
    ${st.kind === 'pc' && html`<div class="row">${why === null ? html`${!st.off && html`<button class="btn sm" onClick=${() => setWhy('')}>Mark out of order</button>`}<button class="btn sm" onClick=${() => set({ seat: id })}>Customer screen</button>` : html`<input id="offwhy" style="flex:1" placeholder="What is wrong with it?" value=${why} onInput=${e => setWhy(e.target.value)}/><button class="btn" onClick=${() => { Crema.put('stations', id, { ...st, off: why || 'Out of order' }); setWhy(null); }}>Save</button>`}</div>`}`;
  const total = Crema.due(st, now), l = s.kind === 'timed' ? Crema.left(s, now) : 0, pc = st.kind === 'pc', time = Crema.timeDue(s, now), m = s.memberId && S.members[s.memberId];
  return html`${head}${help}
    <div class=${'st-head c-' + w} style=${w === 'table' ? 'background:var(--soft);color:var(--ink)' : ''}><div class="row sp"><b>${s.guest || (m ? m.name : 'Guest')}</b><span>${WORD[w]}</span></div><div class="big">${pc ? clockOf(st, w) : Crema.spanText((now - s.start) / MIN)}</div>
      ${s.kind === 'timed' && html`<div class="bar"><i style=${'width:' + Math.max(0, Math.min(100, l / (s.mins * MIN) * 100)) + '%'}/></div>`}
      <span>${s.kind === 'timed' ? Crema.spanText(s.mins) + ' booked, since ' + Crema.hhmm(s.start) : 'Since ' + Crema.hhmm(s.start)}${s.voucher ? ', voucher ' + s.voucher : ''}</span></div>
    ${pc && html`<div class="row fill">${s.kind === 'timed' && [15, 30, 60].map(x => html`<button class="btn" onClick=${() => run(['extend', id, x])}>+${x} min</button>`)}</div><div class="row fill"><button class="btn sm" onClick=${() => Crema.pause(id)}>${s.pausedAt ? 'Resume' : 'Pause'}</button><button class="btn sm" aria-pressed=${moving} onClick=${() => setMoving(!moving)}>Move seat</button><button class="btn sm" onClick=${() => set({ seat: id })}>Customer screen</button></div>`}
    ${moving ? html`<div class="row">${seats().filter(x => x.kind === st.kind && !x.session && !x.off).map(x => html`<button class="btn sm" onClick=${() => { Crema.move(id, x.id); toast('Moved to ' + x.name); set({ sel: x.id }); }}>${x.name}</button>`)}</div>` : !pc && html`<button class="btn sm" onClick=${() => setMoving(true)}>Move to another table</button>`}
    <div><div class="row sp"><h3>On the tab</h3><button class="link" onClick=${() => { if (ui.cart.lines.length) ui.held = [...ui.held, ui.cart]; set({ cart: { ...Crema.emptyCart(), where: st.name, st: id }, sel: null }); go('till'); }}>Add food or drink</button></div>
    <ul class="list">${pc && html`<li><div>PC time<small>${s.timePaid ? fmt(s.timePaid, 1) + ' already paid' : s.kind === 'open' ? 'Billed per ' + Crema.shop().block + ' min' : 'Not paid yet'}</small></div><b>${fmt(time, 1)}</b></li>`}${s.lines.map(x => html`<li key=${x.lid}><div>${x.q > 1 ? x.q + ' × ' : ''}${x.n}${x.m && html`<small>${x.m}</small>`}</div><b>${fmt(Crema.lineTotal(x), 1)}</b><button class="btn sq sm" aria-label=${'Remove ' + x.n} onClick=${() => { Crema.removeFromTab(id, x.lid); toast(x.n + ' removed. This is in the log.'); }}><${Ico} k="trash" s="18"/></button></li>`)}</ul></div>
    <div class="tot"><b>To pay</b><span class="fig">${fmt(total)}</span></div><button class="btn go big" onClick=${() => bill(id)}>${total ? 'Bill and finish' : 'Finish and free the seat'}</button>
    ${total > 0 && html`<button class="btn" onClick=${() => bill(id, 'keep')}>Take payment, let them stay</button>`}
    ${s.kind === 'timed' && l > 5 * MIN && (s.timePaid || s.voucherMins) ? html`<button class="btn" onClick=${() => { const v = Crema.saveLeft(id); if (v) open('saved', { ...v, id }); }}>Save the unused ${Crema.spanText(l / MIN)} as a code</button>` : ''}
    ${s.kind === 'timed' && !s.timePaid && !s.voucherMins && l > 5 * MIN ? html`<button class="btn" onClick=${() => { Crema.toOpen(id); toast(st.name + ' now pays only for time used'); }}>Charge only the time used</button>` : ''}`;
}

/* ---------- till ---------- */
function Till() {
  const sh = Crema.shop(), c = ui.cart, q = ui.find.toLowerCase(), items = menuItems().filter(i => q ? i.n.toLowerCase().includes(q) : ui.cat === 'All' || i.cat === ui.cat);
  const count = {}; c.lines.forEach(l => { if (l.id && !l.sent) count[l.id] = (count[l.id] || 0) + l.q; });
  const std = sh.zones[0];
  return html`<div class="till"><div class="shelf"><div class="cats"><input id="find" type="search" aria-label="Find an item" placeholder="Find an item" value=${ui.find} onInput=${e => set({ find: e.target.value })}/>${['All', ...sh.cats.map(x => x.n), 'Vouchers'].map(n => html`<button key=${n} class="btn" aria-pressed=${ui.cat === n && !q} onClick=${() => set({ cat: n, find: '' })}>${n}</button>`)}</div>
    <div class="items">${items.map(i => { const left = Crema.canMake(i); return html`<button key=${i.id} class="item" onClick=${() => addLine(Crema.makeLine(i))}><${Pic} k=${i.art} s="68"/><b>${i.n}</b><span>${fmt(i.p, 1)}</span>${left < 15 && html`<em>${left ? left + ' left' : 'Out'}</em>`}${count[i.id] && html`<em class="q">${count[i.id]}</em>`}</button>`; })}
    ${!q && (ui.cat === 'Vouchers' || ui.cat === 'All') && sh.packs.map(p => html`<button key=${'v' + p.m} class="item" onClick=${() => addLine({ k: 'voucher', id: 'v' + p.m, n: Crema.spanText(p.m) + ' voucher', c: 'Vouchers', q: 1, p: Crema.priceMins(std.rate, p.m), u: 0, m: '', vm: p.m })}><${Pic} k="voucher" s="68"/><b>${Crema.spanText(p.m)} voucher</b><span>${fmt(Crema.priceMins(std.rate, p.m), 1)}</span></button>`)}</div>
    ${!items.length && ui.cat !== 'Vouchers' && html`<div class="empty"><h3>Nothing here</h3><p>${q ? 'No item is called that.' : 'Add items to this category in Settings.'}</p></div>`}</div><${Cart}/></div>`;
}
function Cart() {
  const c = ui.cart, t = Crema.totals(c), sh = Crema.shop(), m = c.memberId && S.members[c.memberId], billing = !!c.mode, st = c.st && byId(c.st), [disc, setDisc] = useState(false);
  const up = p => set({ cart: { ...ui.cart, ...p } }), line = (i, q) => up({ lines: q > 0 ? ui.cart.lines.map((l, j) => j === i ? { ...l, q } : l) : ui.cart.lines.filter((_, j) => j !== i) });
  const sessions = seats().filter(s => s.session), canFree = m && (m.stamps || 0) >= sh.stampGoal && Crema.freeValue(c) > 0;
  const tab = !billing && st && st.session, goods = c.lines.every(l => l.k === 'item');
  return html`<div class="cart"><header><div class="row sp"><h2>${billing ? (c.mode === 'close' ? 'Final bill, ' : 'Payment, ') + c.where : 'New sale'}</h2>${c.lines.length || billing ? html`<div class="row">${!billing && html`<button class="btn sm" onClick=${() => set({ held: [...ui.held, c], cart: Crema.emptyCart() })}>Hold</button>`}<button class="btn sm" onClick=${() => set({ cart: Crema.emptyCart() })}>${billing ? 'Back out' : 'Clear'}</button></div>` : ''}</div>
      ${ui.held.length > 0 && !c.lines.length && html`<div class="row">${ui.held.map((h, i) => html`<button class="btn sm" onClick=${() => set({ cart: h, held: ui.held.filter((_, j) => j !== i) })}>Held: ${h.where}, ${fmt(Crema.totals(h).total, 1)}</button>`)}</div>`}
      <div class="g2">${!billing && html`<${Field} l="For"><select id="where" value=${c.st || c.where} onChange=${e => { const v = e.target.value, s = byId(v); up(s ? { st: v, where: s.name, memberId: s.session.memberId || c.memberId } : { st: null, where: v }); }}><option value="Counter">Counter</option><option value="Takeaway">Takeaway</option>${sessions.map(s => html`<option key=${s.id} value=${s.id}>${s.name}${s.session.guest ? ', ' + s.session.guest : ''}</option>`)}</select><//>`}<${Field} l="Member"><${MemberPick} id="cartm" value=${c.memberId} onChange=${v => up({ memberId: v, free: false })}/><//></div></header>
    <div class="scroll">${c.lines.length ? html`<ul class="list">${c.lines.map((l, i) => html`<li key=${i + l.n}><div>${l.n}<small>${l.m}${l.sent || l.k === 'time' ? '' : (l.m ? ', ' : '') + fmt(l.p, 1) + (l.q > 1 ? ' each' : '')}</small>${l.k === 'item' && !l.sent && S.menu[l.id] && S.menu[l.id].mods.length ? html`<button class="link" style="padding:0;min-height:30px" onClick=${() => open('mods', { i })}>Size, milk, extras</button>` : ''}</div>
      ${l.sent || l.k === 'time' || l.code || l.k === 'topup' ? (l.q > 1 ? html`<span>× ${l.q}</span>` : '') : html`<span class="qty"><button aria-label=${'One less ' + l.n} onClick=${() => line(i, l.q - 1)}><${Ico} k=${l.q > 1 ? 'minus' : 'trash'} s="17"/></button><b>${l.q}</b><button aria-label=${'One more ' + l.n} onClick=${() => line(i, l.q + 1)}><${Ico} k="plus" s="17"/></button></span>`}<b>${fmt(Crema.lineTotal(l), 1)}</b></li>`)}</ul>` : html`<div class="empty"><${Pic} k="cappuccino" s="92"/><h3>${billing ? 'Nothing to pay' : 'Tap something to sell'}</h3><p>${billing ? 'Everything is already settled.' : 'Choose a seat above to put it on their tab.'}</p></div>`}</div>
    <footer>${canFree || c.free ? html`<button class="btn" aria-pressed=${c.free} onClick=${() => up({ free: !c.free })}>${c.free ? 'Free coffee applied' : m.name.split(' ')[0] + ' has a full card: give a free coffee'}</button>` : ''}
      ${disc ? html`<div class="row">${[5, 10, 20].map(p => html`<button class="btn sm" onClick=${() => { up({ disc: Math.round((t.sub - t.topup) * p / 100), discWhy: p + '% off' }); setDisc(false); }}>${p}%</button>`)}<input id="damt" style="width:110px" inputmode="decimal" placeholder=${sh.cur} aria-label="Discount amount" onChange=${e => { up({ disc: Math.max(0, Crema.toCents(e.target.value)), discWhy: 'Amount off' }); setDisc(false); }}/><button class="btn sm" onClick=${() => { up({ disc: 0, discWhy: '' }); setDisc(false); }}>None</button></div>` : c.lines.length ? html`<div class="row sp"><button class="link" onClick=${() => setDisc(true)}>${t.disc ? 'Change discount' : 'Add a discount'}</button>${t.disc ? html`<span>${fmt(-t.disc)}</span>` : ''}</div>` : ''}
      <div class="tot"><span>Total${sh.vat ? html`<span class="l2">includes ${fmt(t.vat)} VAT</span>` : ''}</span><span class="fig">${fmt(t.total)}</span></div>
      ${tab && goods && c.lines.length ? html`<button class="btn go big" onClick=${() => { if (!ui.cart.lines.length) return; Crema.addToTab(c.st, ui.cart.lines); toast('Added to ' + st.name + ' and sent to the bar'); const id = c.st; set({ cart: Crema.emptyCart(), sel: id }); go('floor'); }}>Put on ${st.name}'s tab</button><button class="btn" onClick=${pay}>Pay now instead</button>` : html`<button class="btn go big" disabled=${!c.lines.length && !billing} onClick=${pay}>${t.total ? 'Take payment' : billing || c.lines.length ? 'Finish' : 'Take payment'}</button>`}</footer></div>`;
}
function pay() {
  if (!Crema.openShift()) return open('shift', { then: true });
  const c = ui.cart, t = Crema.totals(c);
  if (!c.lines.length && c.mode) { if (c.mode === 'close') Crema.endSession(c.st); set({ cart: Crema.emptyCart() }); toast(c.where + ' is free'); return go('floor'); }
  if (!t.total) return finish([]);
  open('pay');
}
function finish(pays, tend) {
  if (!ui.cart.lines.length) return; /* a double tap on Confirm must not charge twice */
  const c = ui.cart, row = Crema.checkout(!c.mode ? { ...c, st: null } : c, pays, tend);
  if (!row) return toast('That payment did not go through. Check the amounts and try again.', 'bad');
  chime([784, 1046]); set({ cart: Crema.emptyCart(), dialog: { t: 'receipt', row, fresh: true, back: c.mode ? 'floor' : null } });
}
function Mods({ i }) {
  const l = ui.cart.lines[i], it = S.menu[l.id], groups = Crema.shop().mods.filter(g => it.mods.includes(g.id));
  const [on, setOn] = useState(() => l.mods || groups.flatMap(g => g.many ? [] : [g.id + ':0']));
  const flip = (g, j) => { const k = g.id + ':' + j; setOn(g.many ? on.includes(k) ? on.filter(x => x !== k) : [...on, k] : [...on.filter(x => !x.startsWith(g.id + ':')), k]); };
  const chosen = groups.flatMap(g => g.o.filter((_, j) => on.includes(g.id + ':' + j))), next = { ...Crema.makeLine(it, chosen, l.q), mods: on };
  return html`<${Dialog} title=${it.n}><div class="row" style="justify-content:center"><${Pic} k=${it.art} s="110"/></div>${groups.map(g => html`<div><h3 style="margin-bottom:8px">${g.n}</h3><div class="row">${g.o.map((o, j) => html`<button class="btn" aria-pressed=${on.includes(g.id + ':' + j)} onClick=${() => flip(g, j)}>${o.n}${o.p ? ' +' + fmt(o.p, 1) : ''}</button>`)}</div></div>`)}
    <button class="btn go big" onClick=${() => { set({ dialog: null, cart: { ...ui.cart, lines: ui.cart.lines.map((x, j) => j === i ? next : x) } }); }}>Save, ${fmt(next.p, 1)}${l.q > 1 ? ' each' : ''}</button><//>`;
}
function Pay() {
  const c = ui.cart, total = Crema.totals(c).total, m = c.memberId && S.members[c.memberId];
  const [pays, setPays] = useState([]), [tend, setTend] = useState(0), [how, setHow] = useState('cash'), rest = total - sum(pays, p => p.a), [amt, setAmt] = useState('');
  const a = amt === '' ? rest : Crema.toCents(amt), max = how === 'wallet' ? Math.min(rest, m ? m.wallet : 0) : rest, use = Math.min(a, max), change = how === 'cash' ? a - rest : 0;
  const quick = [...new Set([5000, 10000, 20000].map(n => Math.ceil(rest / n) * n))].filter(x => x > rest).slice(0, 3);
  const take = () => { if (use <= 0) return; const p = [...pays, { m: how, a: use }], t = tend + (how === 'cash' ? a : 0); if (use === rest) return finish(p, t); setPays(p); setTend(t); setAmt(''); };
  return html`<${Dialog} title="Take payment"><div class="tot"><span>${pays.length ? 'Still to pay' : 'To pay'}</span><span class="fig" style="font-size:46px">${fmt(rest)}</span></div>
    ${pays.map(p => html`<div class="tot"><span class="dim">${PAY[p.m]} received</span><b>${fmt(p.a)}</b></div>`)}
    <div class="pays">${Object.entries(PAY).map(([k, n]) => html`<button class="btn" aria-pressed=${how === k} disabled=${k === 'wallet' && !(m && m.wallet > 0)} onClick=${() => { setHow(k); setAmt(''); }}>${n}${k === 'wallet' && m ? html`<br/>${fmt(m.wallet, 1)}` : ''}</button>`)}</div>
    <form onSubmit=${e => { e.preventDefault(); take(); }} style="display:grid;gap:12px"><${Field} l=${how === 'cash' ? 'Cash handed over' : 'Amount'}><input id="amt" class="amt" inputmode="decimal" autofocus value=${amt} placeholder=${(rest / 100).toFixed(2)} onInput=${e => setAmt(e.target.value)}/><//>
    ${how === 'cash' && html`<div class="row fill"><button type="button" class="btn" onClick=${() => setAmt('')}>Exact</button>${quick.map(q => html`<button type="button" class="btn" onClick=${() => setAmt(String(q / 100))}>${fmt(q, 1)}</button>`)}</div>`}
    ${change > 0 && html`<div class="tot"><b>Change to give</b><span class="fig" style="color:var(--good)">${fmt(change)}</span></div>`}
    ${how === 'card' && html`<p class="dim">Enter ${fmt(use)} on the card machine, then confirm here once it is approved.</p>`}${how === 'mobile' && html`<p class="dim">Wait for the payment message on the shop phone before you confirm.</p>`}
    <button class="btn go big" disabled=${use <= 0}>${use < rest ? 'Take ' + fmt(use) + ' and split the rest' : 'Confirm ' + fmt(use)}</button></form><//>`;
}
/* ---------- receipts ---------- */
function slipRows(r) { return [...r.lines.map(l => [(l.q !== 1 ? l.q + ' × ' : '') + l.n, fmt(Crema.lineTotal(l)), l.m]), null, ...(r.disc ? [['Discount' + (r.why ? ', ' + r.why : ''), fmt(-r.disc)]] : []), ['Total', fmt(r.total), '', 1], ...(Crema.shop().vat ? [['VAT ' + Crema.shop().vat + '% included', fmt(r.vat)]] : []), ...r.pays.map(p => [PAY[p.m], fmt(p.m === 'cash' && r.tend ? p.a + r.chg : p.a)]), ...(r.chg ? [['Change', fmt(r.chg)]] : [])]; }
const when = t => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) + ' ' + Crema.hhmm(t);
const slipHead = () => { const s = Crema.shop(); return [s.address, s.phone, s.vatNo && 'VAT no. ' + s.vatNo].filter(Boolean); };
const slipText = r => [Crema.shop().name, ...slipHead(), when(r.at) + ', no. ' + r.no, '', ...slipRows(r).map(x => x ? x[0] + '  ' + x[1] : '----------'), ...(r.codes || []).map(c => 'Voucher ' + c.code + ' for ' + Crema.spanText(c.m)), '', Crema.shop().footer].join('\n');
function slipFile(r) {
  const e = Art.esc; return `<!DOCTYPE html><meta charset="utf-8"><title>Receipt ${e(r.no)}</title><style>@page{size:80mm auto;margin:3mm}body{font:12px/1.4 Arial,sans-serif;width:72mm;margin:0 auto}h1{font-size:16px;text-align:center;margin:4px}p{text-align:center;margin:1px}div{display:flex;justify-content:space-between;gap:8px}hr{border:0;border-top:1px dashed #000}.t{font-size:16px;font-weight:700}small{display:block}button{margin:12px auto;display:block;padding:10px 20px}@media print{button{display:none}}</style>${Crema.logo() ? `<img src="${e(Crema.logo())}" alt="" style="display:block;margin:0 auto 4px;max-width:46mm;max-height:22mm">` : ''}<h1>${e(Crema.shop().name)}</h1>${slipHead().map(x => `<p>${e(x)}</p>`).join('')}<p>${e(when(r.at))}<br>No. ${e(r.no)}, ${e(r.where)}${r.by ? ', served by ' + e(r.by) : ''}</p><hr>${slipRows(r).map(x => x ? `<div class="${x[3] ? 't' : ''}"><span>${e(x[0])}${x[2] ? `<small>${e(x[2])}</small>` : ''}</span><span>${e(x[1])}</span></div>` : '<hr>').join('')}${(r.codes || []).map(c => `<hr><p>${e(Crema.spanText(c.m))} of PC time</p><p style="font-size:20px;font-weight:700">${e(c.code)}</p>`).join('')}<hr><p>${e(Crema.shop().footer)}</p>`;
}
function Receipt({ row: r, fresh, back }) {
  const [ask, setAsk] = useState(false), [why, setWhy] = useState(''), done = () => { shut(); if (back) go(back); }, gone = r.ref || Crema.allRows().some(x => x.ref === r.no);
  return html`<${Dialog} title=${fresh ? r.chg ? 'Give ' + fmt(r.chg) + ' change' : 'Paid' : r.ref ? 'Refund' : 'Receipt'} onClose=${done}>
    <div class="slip"><${Logo} s="64"/><h3>${Crema.shop().name}</h3>${slipHead().map(x => html`<p>${x}</p>`)}<p>${when(r.at)}<br/>No. ${r.no}, ${r.where}</p><hr/>${slipRows(r).map(x => x ? html`<div style=${x[3] ? 'font-weight:800;font-size:19px' : ''}><span>${x[0]}${x[2] && html`<small>${x[2]}</small>`}</span><span>${x[1]}</span></div>` : html`<hr/>`)}${(r.codes || []).map(c => html`<hr/><p>${Crema.spanText(c.m)} of PC time</p><p class="code" style="color:#111">${c.code}</p>`)}<hr/><p>${Crema.shop().footer}</p></div>
    <div class="row fill"><button class="btn" onClick=${() => printHtml(slipFile(r))}>Print</button><button class="btn" onClick=${() => copy(slipText(r))}>Copy for WhatsApp</button></div>
    ${ask ? html`<form class="row" onSubmit=${e => { e.preventDefault(); if (!Crema.openShift()) return open('shift'); Crema.refund(r, why); toast(fmt(r.total) + ' refunded'); shut(); }}><input id="rwhy" style="flex:1" required placeholder="Reason for the refund" value=${why} onInput=${e => setWhy(e.target.value)}/><button class="btn go">Refund ${fmt(r.total, 1)}</button></form>` : html`<div class="row fill">${!fresh && !gone && html`<button class="btn" onClick=${() => setAsk(true)}>Refund this sale</button>`}<button class="btn go" onClick=${done}>Done</button></div>`}<//>`;
}
