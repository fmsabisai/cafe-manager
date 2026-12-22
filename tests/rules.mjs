// A café can only be opened by the Google account that made it.
import fs from 'node:fs'; import { initializeTestEnvironment, assertSucceeds as yes, assertFails as no } from '@firebase/rules-unit-testing'; import { doc, setDoc, getDoc, deleteDoc, collection, getDocs, setLogLevel } from 'firebase/firestore'; setLogLevel('silent');
const env = await initializeTestEnvironment({ projectId: 'demo-cafe-rules', firestore: { host: '127.0.0.1', port: 8080, rules: fs.readFileSync('firestore.rules', 'utf8') } }), as = (u, p = 'google.com') => env.authenticatedContext(u, { firebase: { sign_in_provider: p } }).firestore();
const A = as('ana'), ok = { j: '{}', day: '' }; let n = 0; const t = async p => { await p; n++; };
await t(yes(setDoc(doc(A, 'cafes/ana/config/shop'), ok))); await t(yes(getDocs(collection(A, 'cafes/ana/config'))));
for (const X of [as('ben'), as('ana', 'anonymous'), env.unauthenticatedContext().firestore()]) { await t(no(getDoc(doc(X, 'cafes/ana/config/shop')))); await t(no(setDoc(doc(X, 'cafes/ana/config/shop'), ok))); await t(no(deleteDoc(doc(X, 'cafes/ana/config/shop')))); await t(no(getDocs(collection(X, 'cafes/ana/sales')))); }
await t(no(setDoc(doc(A, 'cafes/ana/other/x'), ok))); await t(no(setDoc(doc(A, 'cafes/ana/config/x'), { ...ok, z: 1 }))); await t(no(setDoc(doc(A, 'cafes/ana/config/x'), { j: 5, day: '' }))); await t(yes(deleteDoc(doc(A, 'cafes/ana/config/shop'))));
console.log(n + ' access checks passed'); await env.cleanup(); process.exit(0);
