/* Cafe Manager on the web: records are kept online in Firebase (Firestore).
   Every café lives at /cafes/{owner's Google account id}/{collection}/{id} as { j: "<json>", day }.
   JSON text is used because Firestore cannot store lists inside lists, which menu recipes need.
   The object made by db() has the few functions the engine in core.js asks for. */
(function () {
  const CONFIG = window.CAFE_FIREBASE || { projectId: 'cafe-manager-na', appId: '1:1075706873773:web:ca4313a99d83759bf8c324', apiKey: 'AIzaSyD1XTiFM3bG6YK5qq_hZGWJD-6VWErEYNA', authDomain: 'cafe-manager-na.web.app' };
  const load = s => new Promise((ok, no) => { const e = document.createElement('script'); e.src = s; e.onload = ok; e.onerror = () => no(Error('Could not load ' + s)); document.head.append(e); });
  let au, fs, kept = false, starting;
  const start = () => starting || (starting = (async () => {
    await load('vendor/firebase-app-compat.js'); await load('vendor/firebase-auth-compat.js'); await load('vendor/firebase-firestore-compat.js');
    firebase.initializeApp(CONFIG); au = firebase.auth(); fs = firebase.firestore();
    if (CONFIG.emulator) { au.useEmulator('http://127.0.0.1:9099', { disableWarnings: true }); fs.useEmulator('127.0.0.1', 8080); }
    try { await fs.enablePersistence({ synchronizeTabs: true }); kept = true; } catch { }
    await new Promise(r => { const u = au.onAuthStateChanged(() => { u(); r(); }); });
  })().catch(e => { starting = null; throw e; }));
  const WORDS = { 'auth/popup-closed-by-user': 'The Google window was closed before you finished.', 'auth/cancelled-popup-request': 'The Google window was closed before you finished.', 'auth/popup-blocked': 'Your browser blocked the Google window. Allow pop-ups for this page and try again.', 'auth/network-request-failed': 'Google could not be reached. Check the internet and try again.' };
  async function signIn() {
    const p = new firebase.auth.GoogleAuthProvider(); p.setCustomParameters({ prompt: 'select_account' });
    try { await au.signInWithPopup(p); } catch (e) { throw Error(WORDS[e.code] || e.message); }
  }
  const open = d => ({ id: d.id, exists: d.exists, data: () => JSON.parse(d.data().j) });
  function db(onRefused) {
    const home = 'cafes/' + au.currentUser.uid;
    /* A write is safe once it is in this browser's own store; Firestore sends it when the internet returns. */
    const settle = p => kept ? Promise.race([p, new Promise(r => setTimeout(r, 4000))]) : p;
    const pack = d => ({ j: JSON.stringify(d), day: d.day || '' });
    const watch = p => { p.catch(e => onRefused && onRefused(e)); return settle(p); };
    const query = (q) => ({
      where: (f, op, v) => query(q.where(f, op, v)), limit: n => query(q.limit(n)),
      get: async () => ({ docs: (await q.get()).docs.map(open) }),
      onSnapshot: (ok, bad) => q.onSnapshot(s => ok({ metadata: s.metadata, docChanges: () => s.docChanges().map(c => ({ type: c.type, doc: open(c.doc) })) }), bad)
    });
    const api = {
      kind: 'web', doc: k => ({ set: d => watch(fs.doc(home + '/' + k).set(pack(d))), delete: () => watch(fs.doc(home + '/' + k).delete()), get: async () => open(await fs.doc(home + '/' + k).get()) }),
      collection: c => query(fs.collection(home + '/' + c)),
      async readAll(cols) { const o = {}; await Promise.all(cols.map(async c => { o[c] = {}; (await fs.collection(home + '/' + c).get()).docs.forEach(d => o[c][d.id] = JSON.parse(d.data().j)); })); return o; },
      async replaceAll(cols, data) {
        const now = await api.readAll(cols), jobs = [];
        cols.forEach(c => { const next = data[c] || {}; Object.keys(now[c]).forEach(id => next[id] || jobs.push(b => b.delete(fs.doc(`${home}/${c}/${id}`)))); Object.entries(next).forEach(([id, d]) => jobs.push(b => b.set(fs.doc(`${home}/${c}/${id}`), pack(d)))); });
        for (let i = 0; i < jobs.length; i += 100) { const b = fs.batch(); jobs.slice(i, i + 100).forEach(f => f(b)); await b.commit(); }
      }
    };
    return api;
  }
  window.CafeCloud = {
    start, signIn, db, user: () => au && au.currentUser, signOut: () => au.signOut(),
    /* the caller has already emptied the café */
    async removeAccount() { try { await au.currentUser.delete(); } catch (e) { if (e.code !== 'auth/requires-recent-login') throw e; await au.currentUser.reauthenticateWithPopup(new firebase.auth.GoogleAuthProvider()); await au.currentUser.delete(); } }
  };
})();
