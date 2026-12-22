/* The screen of a customer PC: locked, or a small clock in the corner while the customer works. */
const { html, render, useState } = htmPreact, C = Crema, S = C.S; let V = null, skew = 0, link = false, form = '', conn = null, warned = '', note = '';
const now = () => Date.now() + skew;
let audio; const beep = n => { try { audio = audio || new AudioContext(); n.forEach((f, i) => { const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + i * .16; o.frequency.value = f; g.gain.setValueAtTime(.15, t); g.gain.exponentialRampToValueAtTime(.001, t + .3); o.connect(g).connect(audio.destination); o.start(t); o.stop(t + .32); }); } catch { } };
const Pic = ({ k, s }) => html`<span style="display:inline-flex" dangerouslySetInnerHTML=${{ __html: Art.art(k, s) }}/>`;
const Logo = () => V && V.logo ? html`<img class="logo" src=${V.logo} alt=""/>` : '';
function take(v) {
  V = v.gone ? { ...(V || {}), gone: true, station: null } : v; skew = v.now - Date.now(); if (v.shop) S.config = { shop: { ...C.DEFAULT_SHOP, ...v.shop } }; pc.remember(v.exit).catch(() => { });
  try { localStorage.setItem('last', JSON.stringify(V)); } catch { } draw();
}
async function act(o, done) { try { const r = await fetch(conn.url + '/api/act', { method: 'POST', headers: { Authorization: 'Bearer ' + conn.token, 'Content-Type': 'application/json' }, body: JSON.stringify(o), signal: AbortSignal.timeout(10000) }), j = await r.json(); if (!r.ok) throw Error(j.error); note = done || ''; return true; } catch (e) { note = /fetch|abort|timed/i.test(e.message) ? 'The counter cannot be reached. Please ask staff.' : e.message; return false; } finally { draw(); setTimeout(() => { note = ''; draw(); }, 6000); } }
/* open: free to use the PC. A lost network does not throw a paying customer out; their time keeps running. */
const isOpen = () => { const s = V && V.station && V.station.session; return !!s && !['up', 'paused', 'off'].includes(C.status(V.station, now())); };
let view = 'bar', staff = false;
function want() { const f = isOpen() ? view : 'lock'; if (f === form) return; if (f === 'lock') { view = 'bar'; staff = false; } form = f; pc.shape(f); }
function Staff() {
  const [c, setC] = useState(''), [e, setE] = useState(''), go = then => pc.staff({ code: c, then, exit: V && V.exit }).catch(x => setE(x.message));
  return html`<div class="staff"><form onSubmit=${x => { x.preventDefault(); go('quit'); }}><h2>Staff only</h2><p>Type the staff code to work on this PC. Open Cafe Manager again to lock it.</p><input id="scode" autofocus autocomplete="off" value=${c} onInput=${x => setC(x.target.value)}/><p class="err">${e}</p><button class="btn go">Close Cafe Manager</button><button type="button" class="btn" onClick=${() => go('setup')}>Use this computer for something else</button><button type="button" class="btn" onClick=${() => { staff = false; draw(); }}>Cancel</button></form></div>`;
}
function Lock() {
  const [code, setCode] = useState(''), st = V && V.station, s = st && st.session, w = st ? C.status(st, now()) : '';
  const T = !V || !V.shop ? ['Connecting', 'This PC is looking for the main computer.'] : V.gone ? ['Not set up', 'This PC is no longer on the café list. Please ask staff.'] : w === 'off' ? ['Out of order', 'Please choose another PC.'] : w === 'up' ? ['Your time is up', 'Please see the counter, or ask for more time.'] : w === 'paused' ? ['Paused', 'Your time is not running. Ask staff to carry on.'] : ['This PC is free', 'Pay at the counter and staff will start it, or type a voucher code.'];
  return html`<div class="lock"><header><${Logo}/><h2>${V && V.shop ? V.shop.name : 'Cafe Manager'}</h2><b>${st ? st.name : ''}</b></header><main><h1>${T[0]}</h1><p>${T[1]}</p>${w === 'free' ? html`<form onSubmit=${async e => { e.preventDefault(); if (code.trim() && await act({ type: 'voucher', code })) setCode(''); }}><input id="kcode" aria-label="Voucher code" placeholder="Voucher code" autocomplete="off" value=${code} onInput=${e => setCode(e.target.value)}/><button class="btn go">Start</button></form>` : ''}${s ? html`<div class="row">${st.help ? html`<b style="font-size:21px">Someone is on the way.</b>` : html`<button class="btn go" onClick=${() => act({ type: 'help', why: 0 })}>Ask for more time</button><button class="btn" onClick=${() => act({ type: 'help', why: 1 })}>Call staff</button>`}<span style="font-size:21px;margin-left:12px">Bill so far <b>${C.fmt(C.due(st, now()))}</b></span></div>` : ''}<p class="err" role="alert">${note}</p></main><footer><button class="link" id="staff" onClick=${() => { staff = true; draw(); }}>Staff</button><span>${link ? '' : 'No connection to the main computer. '}${C.hhmm(now())}</span></footer></div>`;
}
function Mini() {
  const st = V.station, s = st.session, w = C.status(st, now()), l = C.left(s, now());
  return html`<div class=${'mini ' + (w === 'soon' ? 'soon' : '')}><header><span>${st.name}, ${V.shop.name}</span><span>${link ? '' : 'Offline'}</span></header><div class="t"><span id="time">${C.clock(l === null ? C.elapsed(s, now()) : l)}</span><small>${note || (st.help ? 'Someone is on the way' : w === 'soon' ? 'Save your work now' : (l === null ? 'used, bill ' : 'left, bill ') + C.fmt(C.due(st, now()), 1))}</small></div><div class="row"><button class="btn go" id="order" onClick=${() => { view = 'menu'; draw(); }}>Order</button><button class="btn" disabled=${!!st.help} onClick=${() => act({ type: 'help', why: 0 })}>More time</button><button class="btn" disabled=${!!st.help} onClick=${() => act({ type: 'help', why: 1 })}>Help</button><button class="btn" disabled=${!!st.help} onClick=${() => act({ type: 'help', why: 2 })}>Finish</button></div></div>`;
}
function Menu() {
  const [b, setB] = useState({}), items = V.menu, n = Object.values(b).reduce((t, x) => t + x, 0), total = items.reduce((t, i) => t + i.p * (b[i.id] || 0), 0);
  return html`<div class="full"><header><h2>Order to ${V.station.name}</h2><button class="btn" onClick=${() => { view = 'bar'; draw(); }}>Close</button></header><div class="items">${items.map(i => html`<button key=${i.id} class="item" onClick=${() => setB({ ...b, [i.id]: Math.min(20, (b[i.id] || 0) + 1) })}><${Pic} k=${i.art} s="64"/><b>${i.n}</b><span>${C.fmt(i.p, 1)}</span>${b[i.id] ? html`<em class="q">${b[i.id]}</em>` : ''}</button>`)}</div><footer><span>${note || (n ? n + (n > 1 ? ' items, ' : ' item, ') + C.fmt(total, 1) : 'Tap what you would like. It goes on your bill.')}</span><span class="row"><button class="btn" disabled=${!n} onClick=${() => setB({})}>Clear</button><button class="btn go" id="send" disabled=${!n} onClick=${async () => { if (await act({ type: 'order', items: Object.entries(b).map(([id, q]) => ({ id, q })) }, 'Your order is on its way to the bar')) { view = 'bar'; draw(); } }}>Send order</button></span></footer></div>`;
}
function draw() {
  want(); render(html`<div>${form === 'lock' ? html`<${Lock}/>` : form === 'menu' ? html`<${Menu}/>` : html`<${Mini}/>`}${staff ? html`<${Staff}/>` : ''}</div>`, document.getElementById('app'));
  const st = V && V.station, s = st && st.session; if (s && isOpen() && C.status(st, now()) === 'soon') { const k = s.start + ':' + s.mins; if (warned !== k) { warned = k; beep([660, 550, 660]); if (view === 'menu') { view = 'bar'; draw(); } } }
}
(async () => {
  try { V = JSON.parse(localStorage.getItem('last')); if (V && V.shop) S.config = { shop: { ...C.DEFAULT_SHOP, ...V.shop } }; } catch { } draw(); setInterval(draw, 1000); conn = await pc.info();
  (function listen() { const es = new EventSource(conn.url + '/api/events?token=' + encodeURIComponent(conn.token)); es.onopen = () => { link = true; draw(); }; es.onmessage = e => take(JSON.parse(e.data)); es.onerror = () => { link = false; draw(); if (es.readyState === 2) setTimeout(listen, 4000); }; })();
})();
