// Opens the web version against the Firebase emulators with an invented Google account. Used by the tests and the guide pictures.
import { launch, wait } from './browser.mjs'; import { serve } from './serve.mjs';
export const handy = p => Object.assign(p, {
  tap: async (sel, text) => { await p.waitForFunction((s, t) => { const top = [...document.querySelectorAll('dialog[open]')].pop() || document, e = [...top.querySelectorAll(s)].find(x => x.offsetParent !== null && !x.disabled && (!t || x.textContent.includes(t))); if (!e) return false; e.click(); return true; }, { timeout: 12000, polling: 60 }, sel, text || ''); await wait(180); },
  fill: async (sel, v) => { await p.waitForSelector(sel, { timeout: 12000 }); await p.$eval(sel, (e, v) => { e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); }, String(v)); await wait(80); },
  see: t => p.waitForFunction(t => document.body.innerText.toLowerCase().includes(t.toLowerCase()), { timeout: 12000, polling: 100 }, t), until: (f, ...a) => p.waitForFunction(f, { timeout: 12000, polling: 100 }, ...a)
});
export async function studio() {
  const site = await serve(), b = await launch(), errors = [];
  const device = async (who, w = 1360, h = 850, mobile = false) => {
    const ctx = await b.createBrowserContext(), p = handy(await ctx.newPage()); await p.setViewport({ width: w, height: h, isMobile: mobile, hasTouch: mobile, deviceScaleFactor: 1.5 }); await p.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'light' }]);
    p.on('pageerror', e => errors.push(who + ': ' + e.message)); p.on('console', m => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && errors.push(who + ': ' + m.text()));
    await p.evaluateOnNewDocument(n => { window.CAFE_FIREBASE = { apiKey: 'demo', projectId: 'demo-cafe', appId: '1:1:web:1', authDomain: 'localhost', emulator: true }; addEventListener('DOMContentLoaded', () => { if (!window.CafeCloud) return; CafeCloud.signIn = () => firebase.auth().signInWithCredential(firebase.auth.GoogleAuthProvider.credential(JSON.stringify({ sub: n, email: n + '@example.com', email_verified: true, name: n[0].toUpperCase() + n.slice(1) + ' Example' }))); window.print = () => { }; }); }, who);
    await p.goto(site.url, { waitUntil: 'load' }); await p.see('PCs in use'); return p;
  };
  return { device, errors, url: site.url, close: async () => { await b.close(); site.close(); } };
}
export const LOGO = `<svg xmlns="http://www.w3.org/2000/svg" width="420" height="300" viewBox="0 0 420 300"><rect width="420" height="300" rx="40" fill="#0b6e4f"/><circle cx="130" cy="150" r="78" fill="#ffd166"/><path d="M92 128h76v34a30 30 0 0 1-30 30h-16a30 30 0 0 1-30-30z" fill="#0b6e4f"/><text x="232" y="140" font-family="Arial" font-weight="900" font-size="58" fill="#fff">ETO</text><text x="232" y="206" font-family="Arial" font-weight="900" font-size="58" fill="#ffd166">NET</text></svg>`;
export const giveLogo = async (p, sel = '#logofile') => { await p.waitForSelector(sel); await p.evaluate((sel, svg) => { const d = new DataTransfer(); d.items.add(new File([svg], 'logo.svg', { type: 'image/svg+xml' })); const top = [...document.querySelectorAll('dialog[open]')].pop() || document, i = top.querySelector(sel); i.files = d.files; i.dispatchEvent(new Event('change', { bubbles: true })); }, sel, LOGO); await p.waitForFunction(() => document.querySelector('.logopick img')); };
