/* Cafe Manager on Windows: records are kept on the main computer and shared over the café's own network.
   Same functions as db() in cloud.js, so the engine does not know the difference. */
(function () {
  window.LanDb = function ({ url, token }, onLink) {
    const subs = new Set(); let es = null, up = null, cid = 0;
    const call = async (method, path, body) => {
      const c = new AbortController(), t = setTimeout(() => c.abort(), 15000);
      try {
        const r = await fetch(url + path, { method, signal: c.signal, headers: { Authorization: 'Bearer ' + token, ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
        const j = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(Error(j.error || 'The main computer refused this (' + r.status + ')'), { status: r.status }); return j;
      } finally { clearTimeout(t); }
    };
    const link = (x, why) => { if (up !== x) { up = x; onLink(x, why); } };
    const fits = (s, d) => !s.since || (d && d.day >= s.since);
    async function fill(s) {
      const mark = ++cid; s.mark = mark; s.wait = [];
      try {
        const got = await call('GET', `/api/col?c=${s.col}&since=${s.since || ''}`); if (s.mark !== mark || !subs.has(s)) return;
        const ch = Object.entries(got).map(([id, d]) => ({ type: s.ids.has(id) ? 'modified' : 'added', doc: { id, data: () => d } }));
        s.ids.forEach(id => got[id] || ch.push({ type: 'removed', doc: { id, data: () => null } }));
        s.ids = new Set(Object.keys(got)); s.ok({ metadata: { fromCache: false }, docChanges: () => ch }); const w = s.wait; s.wait = null; w.forEach(m => pass(s, m));
      } catch (e) { if (s.mark === mark && subs.has(s)) setTimeout(() => s.mark === mark && fill(s), 3000); }
    }
    function pass(s, m) {
      if (s.wait) return s.wait.push(m);
      const gone = !m.d || !fits(s, m.d); if (gone && !s.ids.has(m.id)) return;
      const type = gone ? 'removed' : s.ids.has(m.id) ? 'modified' : 'added'; gone ? s.ids.delete(m.id) : s.ids.add(m.id);
      s.ok({ metadata: { fromCache: false }, docChanges: () => [{ type, doc: { id: m.id, data: () => m.d } }] });
    }
    function listen() {
      if (es) return; es = new EventSource(url + '/api/events?token=' + encodeURIComponent(token));
      es.addEventListener('hello', e => { const skew = Math.abs(Date.now() - JSON.parse(e.data).now); link(true, skew > 90000 ? 'The clock on this computer differs from the main computer by ' + Math.round(skew / 60000) + ' minutes. Set both clocks to automatic.' : ''); subs.forEach(fill); });
      es.onmessage = e => { const m = JSON.parse(e.data); subs.forEach(s => s.col === m.c && pass(s, m)); };
      es.onerror = () => { link(false); if (es.readyState === 2) { es = null; setTimeout(listen, 3000); } };
    }
    const query = (col, since, n) => ({
      where: (f, op, v) => query(col, v, n), limit: x => query(col, since, x),
      get: async () => ({ docs: Object.entries(await call('GET', `/api/col?c=${col}&since=${since || ''}`)).slice(-(n || 1e9)).map(([id, d]) => ({ id, exists: true, data: () => d })) }),
      onSnapshot(ok) { const s = { col, since, ok, ids: new Set(), wait: [] }; subs.add(s); if (up) fill(s); listen(); return () => subs.delete(s); }
    });
    return {
      kind: 'lan', call, collection: c => query(c),
      doc: k => { const p = '/api/doc?k=' + encodeURIComponent(k); return { set: d => call('PUT', p, d), delete: () => call('DELETE', p), get: async () => { const r = await call('GET', p); return { exists: !!r.d, data: () => r.d }; } }; },
      readAll: () => call('GET', '/api/all'), replaceAll: (cols, data) => call('PUT', '/api/all', data)
    };
  };
})();
