/* The first question on every computer */
const $ = s => document.querySelector(s), esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';'); let run = 0;
function start() {
  run++; $('#sub').textContent = 'What is this computer for?';
  $('#box').innerHTML = `<div class="pick"><button data-k="main"><b>Main computer</b><span>The one at the counter. It keeps all records. Set this one up first, and leave it on while the café is open.</span></button><button data-k="till"><b>Extra till</b><span>Another computer for staff. It shows the same café as the main computer.</span></button><button data-k="pc"><b>Customer PC</b><span>A computer that customers rent. It stays locked until staff start it or a voucher code is typed.</span></button></div><p class="err" id="e" role="alert"></p>`;
  document.querySelectorAll('[data-k]').forEach(b => b.onclick = async () => { if (b.dataset.k !== 'main') return join(b.dataset.k); try { b.disabled = true; await setup.main(); } catch (x) { $('#e').textContent = x.message; b.disabled = false; } });
}
function join(kind) {
  const me = ++run; $('#sub').textContent = kind === 'pc' ? 'Customer PC' : 'Extra till';
  $('#box').innerHTML = `<form><div id="found"><p>Looking for the main computer on this network</p></div><label>Address of the main computer<input id="host" required placeholder="192.168.1.10" autocomplete="off"></label><label>${kind === 'pc' ? 'Customer PC code' : 'Staff code'}, from Settings on the main computer<input id="code" required placeholder="ABCD-2345" autocomplete="off" style="font-size:24px;text-transform:uppercase"></label><p class="err" id="e" role="alert"></p><div class="row"><button type="button" class="btn" id="bk">Back</button><button class="btn go" style="flex:1">Join</button></div></form>`;
  $('#bk').onclick = start; const F = $('form');
  setup.find().then(l => { if (me !== run || !$('#found')) return; $('#found').innerHTML = l.length ? '<p>Found on this network:</p><div class="row">' + l.map(x => `<button type="button" class="btn" data-h="${esc(x.host)}">${esc(x.name || 'Main computer')}, ${esc(x.host)}</button>`).join('') + '</div>' : '<p>Nothing found by itself. Type the address shown on the main computer, under Settings.</p>'; document.querySelectorAll('[data-h]').forEach(b => b.onclick = () => { $('#host').value = b.dataset.h; $('#code').focus(); }); if (l.length === 1 && !$('#host').value) $('#host').value = l[0].host; }).catch(() => { });
  F.onsubmit = async e => { e.preventDefault(); const o = { host: $('#host').value, code: $('#code').value, kind }; $('#e').textContent = ''; try { const r = await setup.join(o); if (r.seats && me === run) seats(o, r.seats); } catch (x) { if ($('#e')) $('#e').textContent = x.message; } };
}
function seats(o, list) {
  $('#sub').textContent = 'Which PC is this?';
  $('#box').innerHTML = `<form><p>Choose the name on the sticker of this PC.</p><div class="seats">${list.map(s => `<button type="button" class="seat c-${s.taken ? 'paused' : 'busy'}" data-s="${esc(s.id)}"><b>${esc(s.name)}</b><span>${s.taken ? 'Already joined, replace' : 'Free'}</span></button>`).join('') || '<p>Add PCs in Settings on the main computer first.</p>'}</div><p class="err" id="e" role="alert"></p><button type="button" class="btn" id="bk">Back</button></form>`;
  $('#bk').onclick = () => join('pc'); document.querySelectorAll('[data-s]').forEach(b => b.onclick = async () => { try { await setup.join({ ...o, station: b.dataset.s }); } catch (x) { $('#e').textContent = x.message; } });
}
start();
