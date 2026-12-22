/* Crema: drawings. The room is isometric and built from the shop's own seats; every function returns SVG text. */
(function (root) {
  const U = 40, CX = Math.cos(Math.PI / 6);
  const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  const P = (x, y, z = 0) => [(x - y) * CX * U, ((x + y) * .5 - z) * U];
  const r1 = n => Math.round(n * 10) / 10;
  const pts = a => a.map(p => P(...p).map(r1).join(',')).join(' ');
  const poly = (a, fill, x = '') => `<polygon points="${pts(a)}" fill="${fill}" ${x}/>`;
  const mix = (h, t, k) => { if (h.length === 4) h = '#' + h[1] + h[1] + h[2] + h[2] + h[3] + h[3]; const a = parseInt(h.slice(1), 16), b = parseInt(t.slice(1), 16), f = s => Math.round(((a >> s) & 255) * (1 - k) + ((b >> s) & 255) * k); return '#' + ((1 << 24) | (f(16) << 16) | (f(8) << 8) | f(0)).toString(16).slice(1); };
  const dk = (h, k) => mix(h, '#1a0610', k), lt = (h, k) => mix(h, '#ffffff', k);
  /* light comes from the left: top brightest, the face toward y mid, the face toward x in shade */
  const box = (x, y, z, w, d, h, c) => poly([[x, y + d, z], [x + w, y + d, z], [x + w, y + d, z + h], [x, y + d, z + h]], dk(c, .1)) + poly([[x + w, y, z], [x + w, y + d, z], [x + w, y + d, z + h], [x + w, y, z + h]], dk(c, .27)) + poly([[x, y, z + h], [x + w, y, z + h], [x + w, y + d, z + h], [x, y + d, z + h]], lt(c, .06));
  const disc = (x, y, z, r, fill, h = 0, side) => { const [a, b] = P(x, y, z), rx = r1(r * U * 1.2247), ry = r1(r * U * .707); return (h ? `<path d="M${r1(a - rx)} ${r1(b)}v${h * U}a${rx} ${ry} 0 0 0 ${rx * 2} 0v${-h * U}z" fill="${side}"/>` : '') + `<ellipse cx="${r1(a)}" cy="${r1(b)}" rx="${rx}" ry="${ry}" fill="${fill}"/>`; };
  const shadow = (x, y, r, n) => disc(x, y, .01, r, n ? '#0008' : '#5a10241f');

  const DAY = { a: '#fffaf8', b: '#f6c9c2', slab: '#d9958c', wl: '#e2546b', wr: '#ef8090', trim: '#fff4f1', desk: '#fffdfb', leg: '#e9b9b0', gdesk: '#432034', bar: '#b01e3a', top: '#fff3e2', mon: '#3b2030', off: '#cbb7bd', sky: ['#bfe6fb', '#ffe9c9'], palm: '#2f7d5c', glow: 0 };
  const NIGHT = { a: '#4b1b2b', b: '#3a1221', slab: '#22080f', wl: '#5b1529', wr: '#711b34', trim: '#8c2f49', desk: '#7b4657', leg: '#4d2433', gdesk: '#1d0c18', bar: '#8f1a32', top: '#d9a878', mon: '#12060d', off: '#3a2730', sky: ['#161a4a', '#5b2a6b'], palm: '#0f3a34', glow: 1 };
  const SCREEN = { free: null, busy: '#2456f0', open: '#1f8ff2', soon: '#f2a83b', up: '#e0234a', paused: '#a48be0', off: null };
  const SKIN = ['#5b3423', '#7a4a30', '#8f5a3b', '#4a2a1d', '#a86f4c'], HAIR = ['#1c1014', '#2a1518', '#120a0d', '#3a1d18'], SHIRT = ['#f2a83b', '#ffffff', '#2456f0', '#7fd0c4', '#e0234a', '#f7b6c4', '#6b4bc4', '#ffd94f'];

  /* Where every seat stands. Zones start their own rows; tables sit in front. */
  function plan(seats) {
    const pcs = seats.filter(s => s.kind === 'pc'), tabs = seats.filter(s => s.kind === 'table');
    const cols = pcs.length <= 6 ? 3 : pcs.length <= 12 ? 4 : pcs.length <= 18 ? 5 : pcs.length <= 28 ? 6 : 8, dx = 2.15, dy = 2.5, x0 = 4.1;
    const at = {}; let row = 0, col = 0, zone = null;
    pcs.forEach(s => { if (zone !== null && s.zone !== zone && col) { row++; col = 0; } zone = s.zone; if (col >= cols) { col = 0; row++; } at[s.id] = [x0 + col * dx, .9 + row * dy]; col++; });
    let y = pcs.length ? .9 + (row + 1) * dy + .1 : 1.4;
    const tc = Math.max(2, Math.floor(cols * dx / 2.6)), W = x0 + cols * dx + .5;
    tabs.forEach((s, i) => at[s.id] = [x0 + .9 + (i % tc) * 2.6, y + .75 + Math.floor(i / tc) * 2.3]);
    const D = Math.max(8.2, y + Math.ceil(tabs.length / tc) * 2.3 + (tabs.length ? .1 : .4));
    const H = 3.3, a = P(0, D)[0] - 14, b = P(W, 0)[0] + 14, t = P(0, 0, H)[1] - 16, m = P(W, D)[1] + .45 * U + 8;
    return { at, W, D, H, x0, box: [a, t, b - a, m - t] };
  }

  function person(x, y, look, shirt, facing) {
    const [a, b] = P(x, y, 0), s = SKIN[look % 5], h = HAIR[look % 4], c = shirt || SHIRT[look % 8], long = look % 3 === 0, y0 = b - 50;
    return `<path d="M${r1(a - 13)} ${r1(y0 + 34)}v-17q0-13 13-13t13 13v17q-13 8-26 0z" fill="${c}"/><path d="M${r1(a + 3)} ${r1(y0 + 5)}q10 2 10 12v17q-5 3-9 4z" fill="${dk(c, .2)}"/>` +
      (facing ? `<rect x="${r1(a - 3.5)}" y="${r1(y0 - 2)}" width="7" height="8" fill="${dk(s, .15)}"/><circle cx="${r1(a)}" cy="${r1(y0 - 7)}" r="9" fill="${s}"/><path d="M${r1(a - 9.5)} ${r1(y0 - 6)}a9.5 9.5 0 0 1 19 0q-5-6-9-6t-10 6z" fill="${h}"/>`
        : `<circle cx="${r1(a)}" cy="${r1(y0 - 6)}" r="9.2" fill="${h}"/><path d="M${r1(a - 9)} ${r1(y0 - 5)}q1 8 9 8.500q-6 1-8-1.500z" fill="${s}"/>` + (long ? `<path d="M${r1(a - 9)} ${r1(y0 - 6)}h18v12q-9 5-18 0z" fill="${h}"/>` : ''));
  }
  const mug = (x, y, z, k = 1, steam) => { const [a, b] = P(x, y, z); return `<g transform="translate(${r1(a)} ${r1(b)}) scale(${k})">${steam ? '<g class="steam" fill="none" stroke="#fff" stroke-width="1.600" stroke-linecap="round"><path d="M-2-11q-3-4 0-7t0-7"/><path d="M3-11q3-4 0-7t0-6"/></g>' : ''}<path d="M4-7q6 0 5 4t-6 2" fill="none" stroke="#fff" stroke-width="2"/><path d="M-6-8h12l-1 8q-5 3-10 0z" fill="#fff"/><path d="M2-8h4l-1 8-3 1z" fill="#e9c9c4"/><ellipse cy="-8" rx="6" ry="2.700" fill="#7a3d1e"/></g>`; };
  const plant = (x, y, c) => shadow(x, y, .34) + disc(x, y, .5, .24, '#5a2a1c', .5, '#e8edf5') + ['-14 -30', '-20 -16', '0 -38', '14 -30', '20 -16', '4 -20'].map((e, i) => { const [a, b] = P(x, y, .5), [dx, dy] = e.split(' ').map(Number); return `<path d="M${r1(a)} ${r1(b)}q${dx * .1} ${dy * .9} ${dx} ${dy}q${-dx * .1 + 5} ${-dy * .4} ${-dx} ${-dy}z" fill="${i % 2 ? c : lt(c, .2)}"/>`; }).join('');

  function room(pl, shop, night, orders) {
    const C = night ? NIGHT : DAY, { W, D, H } = pl; let s = '';
    s += box(-.25, -.25, -.45, W + .25, D + .25, .44, C.slab) + poly([[0, 0], [W, 0], [W, D], [0, D]], C.a);
    let t = ''; for (let i = 0; i < W; i++) for (let j = 0; j < D; j++) if ((i + j) % 2) { const e = Math.min(i + 1, W), f = Math.min(j + 1, D); t += 'M' + [[i, j], [e, j], [e, f], [i, f]].map(p => P(...p).map(r1).join(' ')).join('L') + 'z'; }
    s += `<path d="${t}" fill="${C.b}"/>`;
    /* walls, lower panel in a paler enamel */
    s += poly([[0, 0], [0, D], [0, D, H], [0, 0, H]], C.wl) + poly([[0, 0], [W, 0], [W, 0, H], [0, 0, H]], C.wr);
    s += poly([[0, 0], [0, D], [0, D, .9], [0, 0, .9]], dk(C.trim, .1)) + poly([[0, 0], [W, 0], [W, 0, .9], [0, 0, .9]], C.trim);
    s += poly([[-.25, -.25, H], [W, -.25, H], [W, 0, H], [0, 0, H], [0, D, H], [-.25, D, H]], lt(C.trim, night ? .1 : .5));
    s += poly([[-.25, D, -.02], [0, D, -.02], [0, D, H], [-.25, D, H]], dk(C.wl, .1)) + poly([[W, -.25, -.02], [W, 0, -.02], [W, 0, H], [W, -.25, H]], dk(C.wr, .3));
    /* windows onto the palms */
    const wins = Math.max(1, Math.floor((W - 5.6) / 3)); s += `<defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop stop-color="${C.sky[0]}"/><stop offset="1" stop-color="${C.sky[1]}"/></linearGradient></defs>`;
    for (let i = 0; i < wins; i++) {
      const x = W - 2.9 - i * 3, w = 2.3, z0 = 1.25, z1 = 2.75;
      s += poly([[x - .08, 0, z0 - .08], [x + w + .08, 0, z0 - .08], [x + w + .08, 0, z1 + .08], [x - .08, 0, z1 + .08]], '#fff', night ? 'opacity=".55"' : '') + poly([[x, 0, z0], [x + w, 0, z0], [x + w, 0, z1], [x, 0, z1]], 'url(#sky)');
      s += poly([[x, 0, z0], [x + w, 0, z0], [x + w, 0, z0 + .2], [x, 0, z0 + .28]], night ? '#2a1238' : '#e8b06a');
      const px = x + .6 + (i % 2) * .8, [a, b] = P(px, 0, z0 + .22), [, b2] = P(px, 0, z0 + 1); s += `<path d="M${r1(a)} ${r1(b)}q2 -14 0 ${r1(b2 - b)}" stroke="${night ? '#1b0d24' : '#8a5a3a'}" stroke-width="3" fill="none"/>` + [-150, -115, -65, -30, 10, 170].map(g => { const q = g * Math.PI / 180; return `<path d="M${r1(a)} ${r1(b2)}q${r1(Math.cos(q) * 9 + 1)} ${r1(Math.sin(q) * 9 - 4)} ${r1(Math.cos(q) * 16)} ${r1(Math.sin(q) * 12 + 3)}" stroke="${C.palm}" stroke-width="3" fill="none" stroke-linecap="round"/>`; }).join('');
      s += poly([[x + w / 2 - .04, 0, z0], [x + w / 2 + .04, 0, z0], [x + w / 2 + .04, 0, z1], [x + w / 2 - .04, 0, z1]], '#fff', night ? 'opacity=".55"' : '');
    }
    /* shop sign on the back wall */
    const name = String(shop.name).slice(0, 26), room4 = (W - 3 * wins - .5), [sx, sy] = P(.35, 0, 1.75), fs = Math.min(26, room4 * U / Math.max(8, Math.ceil(name.length / 2)) * 1.75);
    const words = name.split(' '); let l1 = '', l2 = ''; words.forEach(w => (!l1 || (l1 + w).length <= name.length / 2 + 1) && !l2 ? l1 += (l1 ? ' ' : '') + w : l2 += (l2 ? ' ' : '') + w);
    s += `<g transform="matrix(${CX} .5 0 1 ${r1(sx)} ${r1(sy)})" font-family="Gabarito,sans-serif" font-weight="800" font-size="${r1(fs)}" fill="${night ? '#ffd9a0' : '#fff'}" ${night ? 'style="filter:drop-shadow(0 0 6px #ffb45e)"' : ''}><text y="-${r1(fs * .75)}">${esc(l1)}</text><text y="${r1(fs * .28)}">${esc(l2)}</text></g>`;
    /* menu board and shelf behind the bar */
    const L = Math.min(D - 2.4, 6.4), y0 = 1.2;
    s += poly([[0, y0 + .5, 1.45], [0, y0 + L - 1.2, 1.45], [0, y0 + L - 1.2, 2.85], [0, y0 + .5, 2.85]], '#fff3e2') + poly([[0, y0 + .6, 1.55], [0, y0 + L - 1.3, 1.55], [0, y0 + L - 1.3, 2.75], [0, y0 + .6, 2.75]], '#35121f');
    for (let i = 0; i < 4; i++) { const z = 2.5 - i * .25; s += poly([[0, y0 + 1.4, z], [0, y0 + L - 1.6, z], [0, y0 + L - 1.6, z + .09], [0, y0 + 1.4 + i % 2 * .4, z + .09]], '#ffe9d9', 'opacity=".75"') + poly([[0, y0 + .8, z], [0, y0 + 1.15, z], [0, y0 + 1.15, z + .09], [0, y0 + .8, z + .09]], '#f2a83b'); }
    /* barista, counter, machine, cake case and the cups still to be made */
    s += person(.95, y0 + 2.1, 3, '#fff', 1);
    s += box(1.5, y0, 0, .95, L, 1.05, C.bar);
    for (let i = 0; i < L * 2.2 - 1; i++) { const y = y0 + .2 + i / 2.2; s += poly([[2.45, y, .12], [2.45, y + .08, .12], [2.45, y + .08, .95], [2.45, y, .95]], lt(C.bar, .14)); }
    s += box(1.4, y0 - .1, 1.05, 1.18, L + .2, .1, C.top);
    s += box(1.6, y0 + .3, 1.15, .6, 1.25, .62, '#d5dbe6') + box(1.62, y0 + .42, 1.77, .5, 1, .1, '#aeb7c7') + poly([[2.2, y0 + .42, 1.25], [2.2, y0 + 1.42, 1.25], [2.2, y0 + 1.42, 1.62], [2.2, y0 + .42, 1.62]], '#57415a') + [.65, 1.05].map(q => poly([[2.21, y0 + q, 1.45], [2.21, y0 + q + .16, 1.45], [2.21, y0 + q + .16, 1.55], [2.21, y0 + q, 1.55]], '#f2a83b')).join('') + mug(1.8, y0 + .7, 1.87, .7) + mug(1.8, y0 + 1.1, 1.87, .7);
    s += box(1.7, y0 + 1.75, 1.15, .35, .35, .4, '#432034') + box(1.75, y0 + 1.8, 1.55, .25, .25, .25, '#8a5a3a');
    for (let i = 0; i < Math.min(6, orders); i++) s += mug(2.12 - (i % 2) * .34, y0 + 2.6 + i * .34, 1.15, .85, 1);
    if (L > 5) { const y = y0 + L - 1.45; s += box(1.6, y, 1.15, .65, 1.3, .12, '#fff') + [0, 1, 2].map(i => disc(1.9, y + .28 + i * .38, 1.36, .13, ['#f7b6c4', '#8a4a2a', '#ffd94f'][i], .1, ['#d98a9c', '#5a2a1c', '#d9a93a'][i])).join('') + poly([[2.25, y, 1.27], [2.25, y + 1.3, 1.27], [2.25, y + 1.3, 1.75], [2.25, y, 1.75]], '#dff2ff', 'opacity=".38"') + poly([[1.6, y + 1.3, 1.27], [2.25, y + 1.3, 1.27], [2.25, y + 1.3, 1.75], [1.6, y + 1.3, 1.75]], '#dff2ff', 'opacity=".5"') + poly([[1.6, y, 1.75], [2.25, y, 1.75], [2.25, y + 1.3, 1.75], [1.6, y + 1.3, 1.75]], '#fff', 'opacity=".55"'); }
    /* lamps */
    [y0 + 1, y0 + L / 2 + .3, y0 + L - .8].forEach(y => { const [a, b] = P(2, y, 3.05); s += (night ? `<path d="M${r1(a - 9)} ${r1(b)}l-26 74h70l-26-74z" fill="#ffcf8a" opacity=".16"/>` : '') + `<path d="M${r1(a)} ${r1(b - 8)}v-30" stroke="${night ? '#d9a878' : '#7e1029'}" stroke-width="1.500"/><path d="M${r1(a - 12)} ${r1(b)}q2-13 12-13t12 13z" fill="#f2a83b"/><ellipse cx="${r1(a)}" cy="${r1(b)}" rx="12" ry="3.500" fill="${night ? '#fff3cf' : '#c97f1c'}"/>`; });
    s += plant(.6, D - .7, C.palm) + plant(3.2, .5, C.palm);
    return s;
  }

  function pc(x, y, st, status, look, night, game, cups) {
    const C = night ? NIGHT : DAY, desk = game ? C.gdesk : C.desk, scr = SCREEN[status], who = ['busy', 'open', 'soon', 'up', 'paused'].includes(status); let s = '';
    s += poly([[x - .1, y + .1, .01], [x + 1.75, y + .1, .01], [x + 1.75, y + 1, .01], [x - .1, y + 1, .01]], night ? '#0006' : '#5a10241a');
    if (game) s += poly([[x - .15, y - .02, .015], [x + 1.75, y - .02, .015], [x + 1.75, y + 1.05, .015], [x - .15, y + 1.05, .015]], scr || '#6b4bc4', 'opacity=".35"');
    s += box(x, y, 0, .1, .8, .72, C.leg) + box(x + 1.15, y + .15, 0, .28, .6, .62, game ? '#2a1024' : '#5a3a48') + box(x + 1.5, y, 0, .1, .8, .72, C.leg) + box(x, y, .72, 1.6, .85, .08, desk);
    s += box(x + .68, y + .18, .8, .2, .12, .16, C.mon) + box(x + .22, y + .16, .94, 1.12, .07, .7, C.mon);
    const f = (a, b, c, d, fill, o) => poly([[x + a, y + .235, b], [x + c, y + .235, b], [x + c, y + .235, d], [x + a, y + .235, d]], fill, o || '');
    s += f(.28, 1, 1.28, 1.58, scr || (status === 'off' ? '#1a0a12' : C.off));
    if (scr && status !== 'paused' && status !== 'up') s += f(.34, 1.44, .8, 1.51, '#fff', 'opacity=".85"') + f(.34, 1.27, 1.2, 1.33, '#fff', 'opacity=".45"') + f(.34, 1.13, 1, 1.19, '#fff', 'opacity=".45"');
    if (status === 'paused') s += f(.66, 1.17, .74, 1.42, '#fff') + f(.84, 1.17, .92, 1.42, '#fff');
    if (status === 'up') s += f(.74, 1.22, .84, 1.5, '#fff') + f(.74, 1.08, .84, 1.16, '#fff');
    if (status === 'off') s += f(.4, 1.24, 1.16, 1.32, '#e0234a');
    if (night && scr) s += poly([[x + .2, y + .26, .81], [x + 1.36, y + .26, .81], [x + 1.6, y + .85, .81], [x, y + .85, .81]], scr, 'opacity=".45"');
    s += poly([[x + .4, y + .48, .81], [x + 1, y + .48, .81], [x + 1, y + .68, .81], [x + .4, y + .68, .81]], game ? '#1a0a12' : '#d9c3c6');
    if (cups) s += mug(x + .2, y + .6, .81, .8, 1);
    const cx = x + .72, cy = y + 1.32, ch = game ? ['#e0234a', '#6b4bc4', '#2456f0'][look % 3] : night ? '#a3405a' : '#e2546b';
    const chair = shadow(cx + .02, cy, .36, night) + box(cx - .05, cy - .05, .05, .1, .1, .38, '#5a3a48') + box(cx - .3, cy - .3, .42, .6, .6, .1, ch);
    const back = box(cx - .28, cy + .27, .5, .56, .09, game ? .85 : .5, ch);
    s += chair + (who ? person(cx, cy + .02, look) : '') + (who && !game ? box(cx - .24, cy + .3, .5, .48, .07, .3, ch) : game && who ? box(cx - .24, cy + .3, .45, .48, .08, .42, ch) : back);
    return s;
  }
  function table(x, y, busy, look, night, cups) {
    const C = night ? NIGHT : DAY, stool = (a, b) => shadow(a, b, .28, night) + disc(a, b, .46, .22, night ? '#a3405a' : '#e2546b', .42, night ? '#5b1529' : '#b8354c');
    return shadow(x, y, .7, night) + stool(x - .1, y - .82) + (busy ? person(x - .1, y - .8, look, null, 1) : '') + stool(x - .85, y) + (busy && look % 2 ? person(x - .83, y, look + 3, null, 1) : '') + disc(x, y, .7, .12, C.leg, .7, C.leg) + disc(x, y, .78, .56, C.desk, .08, dk(C.desk, .2)) + (busy ? mug(x - .05, y - .25, .78, .95, cups) + (cups > 1 ? mug(x - .25, y + .15, .78, .95, 1) : '') : '');
  }

  /* ---------- menu drawings, 64 x 64 ---------- */
  const glass = (x, y, w, h, taper, layers, ex = '') => {
    let yy = y + h, s = ''; const at = q => { const k = (y + h - q) / h; return taper * (1 - k); };
    layers.forEach(([c, f]) => { const t = yy - h * f; s += `<path d="M${x + at(yy)} ${yy}L${x + at(t)} ${t}H${x + w - at(t)}L${x + w - at(yy)} ${yy}z" fill="${c}"/>`; yy = t; });
    return `<g>${ex}<path d="M${x - 2} ${y - 5}H${x + w + 2}L${x + w - taper + 1.500} ${y + h + 2.500}q-.500 1.500-2 1.500H${x + taper + .5}q-1.500 0-2-1.500z" fill="#fff" opacity=".55"/>${s}<path d="M${x + 3} ${y - 2}l${taper * .8} ${h - 2}" stroke="#fff" stroke-width="2.200" opacity=".6" stroke-linecap="round"/><path d="M${x - 2} ${y - 5}H${x + w + 2}L${x + w - taper + 1.500} ${y + h + 2.500}q-.500 1.500-2 1.500H${x + taper + .5}q-1.500 0-2-1.500z" fill="none" stroke="#7e1029" stroke-width="2" stroke-linejoin="round"/></g>`;
  };
  const hnd = (x, y, r) => `<path d="M${x} ${y}h4a${r} ${r} 0 0 1 0 ${r * 2}h-6" fill="none" stroke="#7e1029" stroke-width="2.600"/>`;
  const sheet = (inner, c = '#fff') => `<rect x="17" y="8" width="30" height="42" rx="2" fill="${c}" stroke="#7e1029" stroke-width="2"/>${inner}`;
  const printer = (paper) => `<path d="M20 8h24v18H20z" fill="#fff" stroke="#7e1029" stroke-width="2"/><rect x="10" y="24" width="44" height="22" rx="4" fill="#e2546b" stroke="#7e1029" stroke-width="2"/><circle cx="47" cy="31" r="2" fill="#ffe08a"/><path d="M18 38h28v18H18z" fill="#fff" stroke="#7e1029" stroke-width="2"/>${paper}`;
  const E = '#3a1a10', M = '#fbe9d4', F = '#fffaf3', X = '#8a4a26';
  const ART = {
    espresso: () => glass(20, 34, 22, 16, 3, [[E, .5], ['#c98234', .16]], hnd(43, 36, 5)),
    americano: () => glass(17, 20, 26, 30, 3, [[E, .28], ['#6b3216', .55]], hnd(44, 26, 8)),
    flatwhite: () => glass(17, 24, 26, 26, 3, [[E, .32], ['#c68a56', .5], [F, .1]], hnd(44, 28, 7)),
    cappuccino: () => glass(16, 20, 28, 30, 4, [[E, .3], [M, .3], [F, .4]], hnd(45, 26, 8)) + '<path d="M17 18q13-9 26 0z" fill="#fffaf3" stroke="#7e1029" stroke-width="2"/><path d="M25 15h.1M30 14h.1M35 15.500h.1" stroke="#8a4a26" stroke-width="2.600" stroke-linecap="round"/>',
    latte: () => glass(20, 12, 24, 40, 5, [[E, .2], ['#d9a672', .55], [F, .2]]),
    mocha: () => glass(17, 16, 26, 34, 4, [['#24100c', .18], [E, .22], ['#c68a56', .4], [F, .2]], hnd(44, 24, 8)) + '<path d="M19 10l5 4M27 8l4 5M35 9l4 4" stroke="#5a2a1c" stroke-width="2.600" stroke-linecap="round"/>',
    choc: () => glass(17, 20, 26, 30, 3, [['#5a2a1c', .8]], hnd(44, 26, 8)) + '<rect x="21" y="16" width="8" height="7" rx="2" fill="#fff" stroke="#7e1029" stroke-width="1.600"/><rect x="31" y="14" width="8" height="8" rx="2" fill="#ffd9d2" stroke="#7e1029" stroke-width="1.600"/>',
    rooibos: () => glass(15, 24, 30, 26, 5, [['#c8431f', .82]], hnd(46, 27, 7)) + '<path d="M36 20q6-8 12-6" fill="none" stroke="#7e1029" stroke-width="1.600"/><rect x="47" y="9" width="9" height="10" rx="1.500" fill="#f2a83b" stroke="#7e1029" stroke-width="1.600"/>',
    iced: () => '<path d="M38 2l-6 24" stroke="#e0234a" stroke-width="4" stroke-linecap="round"/>' + glass(18, 14, 28, 38, 5, [[M, .35], ['#c68a56', .3], [X, .25]]) + '<rect x="24" y="17" width="9" height="9" rx="2" fill="#fff" opacity=".75" transform="rotate(12 28 21)"/><rect x="33" y="24" width="8" height="8" rx="2" fill="#fff" opacity=".65" transform="rotate(-14 37 28)"/>',
    shake: () => '<path d="M39 1l-5 18" stroke="#2456f0" stroke-width="4" stroke-linecap="round"/>' + glass(19, 18, 26, 34, 6, [['#f7a8ba', .92]]) + '<path d="M18 16q2-9 9-6 5-7 11 0 8-2 8 6z" fill="#fff" stroke="#7e1029" stroke-width="2"/><circle cx="28" cy="7" r="3.500" fill="#e0234a"/>',
    can: () => '<path d="M21 14l3-5h16l3 5v36l-3 5H24l-3-5z" fill="#e0234a" stroke="#7e1029" stroke-width="2"/><path d="M21 14h22" stroke="#7e1029" stroke-width="2"/><path d="M21 38q11-14 22-8v10q-11-6-22 8z" fill="#fff"/>',
    water: () => '<path d="M28 5h8v6q8 4 8 12v31q0 4-4 4H24q-4 0-4-4V23q0-8 8-12z" fill="#dff2ff" stroke="#7e1029" stroke-width="2"/><rect x="27" y="4" width="10" height="6" rx="1.500" fill="#2456f0"/><rect x="20" y="29" width="24" height="14" fill="#4f9cf5"/><path d="M24 37q4-4 8 0t8 0" stroke="#fff" stroke-width="2" fill="none"/>',
    toast: () => '<path d="M10 46L34 14q3-3 7 0l13 14q3 4-1 7L30 54z" fill="#e8b06a" stroke="#7e1029" stroke-width="2" stroke-linejoin="round"/><path d="M12 47l18 7 23-19" fill="none" stroke="#ffd94f" stroke-width="5" stroke-linejoin="round"/><path d="M24 36l12 12M31 27l13 13M38 20l11 11" stroke="#b8702c" stroke-width="2.600" stroke-linecap="round"/>',
    vetkoek: () => '<ellipse cx="32" cy="52" rx="25" ry="5" fill="#fff" stroke="#7e1029" stroke-width="2"/><circle cx="22" cy="38" r="13" fill="#d98b3a" stroke="#7e1029" stroke-width="2"/><circle cx="42" cy="38" r="13" fill="#d98b3a" stroke="#7e1029" stroke-width="2"/><circle cx="32" cy="22" r="13" fill="#e8a04e" stroke="#7e1029" stroke-width="2"/><path d="M25 17q5-5 11-2" stroke="#ffe0ad" stroke-width="3" fill="none" stroke-linecap="round"/>',
    pie: () => '<path d="M10 32q0-14 22-14t22 14l-4 18H14z" fill="#e8b06a" stroke="#7e1029" stroke-width="2"/><path d="M8 32q4 6 8 0 4 6 8 0 4 6 8 0 4 6 8 0 4 6 8 0 4 6 8 0" fill="none" stroke="#7e1029" stroke-width="2"/><path d="M26 25l3-4M34 25l3-4" stroke="#8a4a26" stroke-width="2.600" stroke-linecap="round"/>',
    muffin: () => '<path d="M16 34h32l-5 20H21z" fill="#f7b6c4" stroke="#7e1029" stroke-width="2" stroke-linejoin="round"/><path d="M25 36l2 17M32 36v17M39 36l-2 17" stroke="#d98a9c" stroke-width="2"/><path d="M12 34q-2-9 7-10 3-12 14-11 10 0 12 11 8 1 7 10z" fill="#b8702c" stroke="#7e1029" stroke-width="2"/><path d="M25 22h.1M34 19h.1M40 27h.1M30 28h.1M20 29h.1" stroke="#3a1a10" stroke-width="4" stroke-linecap="round"/>',
    printbw: () => printer('<path d="M23 45h18M23 50h12" stroke="#2b0f17" stroke-width="2.400"/>'),
    printcol: () => printer('<circle cx="25" cy="48" r="4" fill="#1f8ff2"/><circle cx="32" cy="48" r="4" fill="#e0234a"/><circle cx="39" cy="48" r="4" fill="#ffd94f"/>'),
    copy: () => '<g transform="translate(-6 6)">' + sheet('', '#ffd9d2') + '</g><g transform="translate(5 -2)">' + sheet('<path d="M23 18h18M23 25h18M23 32h12" stroke="#7e1029" stroke-width="2.400"/>') + '</g>',
    scan: () => sheet('<path d="M23 16h18M23 40h12" stroke="#7e1029" stroke-width="2.400"/>') + '<rect x="9" y="25" width="46" height="8" rx="4" fill="#2456f0"/><path d="M13 29h38" stroke="#bfe0ff" stroke-width="2"/>',
    laminate: () => '<rect x="10" y="5" width="44" height="52" rx="6" fill="#dff2ff" stroke="#7e1029" stroke-width="2"/><g transform="translate(0 2)">' + sheet('<circle cx="32" cy="21" r="6" fill="#f2a83b"/><path d="M23 34h18M23 41h12" stroke="#7e1029" stroke-width="2.400"/>') + '</g><path d="M14 20L28 8" stroke="#fff" stroke-width="4" stroke-linecap="round"/>',
    photos: () => [[11, 8], [34, 8], [11, 34], [34, 34]].map(([x, y]) => `<rect x="${x}" y="${y}" width="19" height="23" fill="#bfe6fb" stroke="#7e1029" stroke-width="1.800"/><path d="M${x + 2} ${y + 22}q0-7 7.500-7t7.500 7z" fill="#2456f0"/><circle cx="${x + 9.5}" cy="${y + 9.5}" r="4.800" fill="#7a4a30"/><path d="M${x + 4.5} ${y + 9}a5 5 0 0 1 10 0z" fill="#1c1014"/>`).join(''),
    typing: () => sheet('<path d="M23 16h11M23 23h18M23 30h18" stroke="#7e1029" stroke-width="2.400"/>') + '<rect x="7" y="38" width="50" height="18" rx="4" fill="#432034"/><path d="M13 44h38M13 50h6M24 50h17M46 50h5" stroke="#ffd9d2" stroke-width="3.200" stroke-dasharray="4 3"/>',
    form: () => sheet('<rect x="22" y="15" width="6" height="6" fill="none" stroke="#7e1029" stroke-width="2"/><rect x="22" y="27" width="6" height="6" fill="none" stroke="#7e1029" stroke-width="2"/><path d="M32 18h10M32 30h10M22 41h14" stroke="#7e1029" stroke-width="2.400"/>') + '<path d="M36 44l16-18 6 5-16 18-8 3z" fill="#f2a83b" stroke="#7e1029" stroke-width="2" stroke-linejoin="round"/>',
    usb: () => '<g transform="rotate(35 32 32)"><rect x="24" y="4" width="16" height="16" fill="#d5dbe6" stroke="#7e1029" stroke-width="2"/><path d="M28 10h3M34 10h3" stroke="#7e1029" stroke-width="3"/><rect x="20" y="20" width="24" height="38" rx="5" fill="#2456f0" stroke="#7e1029" stroke-width="2"/><circle cx="32" cy="48" r="3.500" fill="#fff"/></g>',
    wifi: () => '<path d="M8 28q24-22 48 0M16 37q16-14 32 0M24 46q8-7 16 0" fill="none" stroke="#2456f0" stroke-width="6" stroke-linecap="round"/><circle cx="32" cy="54" r="4" fill="#e0234a"/>',
    voucher: () => '<path d="M6 18h52v9a5 5 0 0 0 0 10v9H6v-9a5 5 0 0 0 0-10z" fill="#ffd94f" stroke="#7e1029" stroke-width="2"/><path d="M22 18v28" stroke="#7e1029" stroke-width="2" stroke-dasharray="3 3"/><circle cx="39" cy="32" r="9" fill="#fff" stroke="#7e1029" stroke-width="2"/><path d="M39 27v5l4 3" stroke="#7e1029" stroke-width="2" fill="none" stroke-linecap="round"/>',
    other: () => '<path d="M14 24h36l-3 32H17z" fill="#f2a83b" stroke="#7e1029" stroke-width="2" stroke-linejoin="round"/><path d="M23 28V17a9 9 0 0 1 18 0v11" fill="none" stroke="#7e1029" stroke-width="2.600"/>'
  };
  const art = (k, size = 56) => `<svg viewBox="0 0 64 64" width="${size}" height="${size}" aria-hidden="true">${(ART[k] || ART.other)()}</svg>`;

  const I = {
    floor: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>', till: '<path d="M4 6h2l2 10h10l2-7H7"/><circle cx="9.500" cy="20" r="1"/><circle cx="17" cy="20" r="1"/>', queue: '<path d="M4 9h12v6a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5zM16 10h2a2.500 2.500 0 0 1 0 5h-2M8 3v3M12 3v3"/>', vouchers: '<path d="M3 7h18v3.500a1.500 1.500 0 0 0 0 3V17H3v-3.500a1.500 1.500 0 0 0 0-3zM9 7v10"/>', members: '<circle cx="9" cy="8" r="3.500"/><path d="M3 20q0-6 6-6t6 6M16 5a3 3 0 0 1 0 6M17 14q4 .500 4 5"/>', stock: '<path d="M4 8l8-4 8 4v8l-8 4-8-4zM4 8l8 4 8-4M12 12v8"/>', reports: '<path d="M4 20V10M10 20V4M16 20v-7M21 20H3"/>', cashup: '<rect x="3" y="6" width="18" height="12" rx="2"/><circle cx="12" cy="12" r="2.500"/><path d="M6.500 9.500v5M17.500 9.500v5"/>', settings: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>', more: '<path d="M5 12h.1M12 12h.1M19 12h.1" stroke-width="3"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>', search: '<circle cx="11" cy="11" r="6"/><path d="M16 16l4 4"/>', plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>', check: '<path d="M5 13l4 4L19 7"/>', bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.500 2h-15zM10 21h4"/>', mute: '<path d="M6 16V11a6 6 0 0 1 9-5M18 12v4l1.500 2h-15zM10 21h4M4 4l16 16"/>', trash: '<path d="M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13"/>', edit: '<path d="M4 20l1-4L16 5l3 3L8 19z"/>'
  };
  const icon = (k, s = 22) => `<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${I[k] || ''}</svg>`;
  root.Art = { P, U, plan, room, pc, table, art, icon, ART, esc };
})(window);
