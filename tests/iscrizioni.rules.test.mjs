// Test delle regole delle iscrizioni delle squadre ai tornei (teams.tours, teamContacts, teamCodes) nell'emulatore Firestore.
// Uso (dalla cartella principale): npm i --no-save @firebase/rules-unit-testing@4 firebase@11, poi
//   npx firebase-tools emulators:exec --only firestore --project demo-teams "node tests/iscrizioni.rules.test.mjs"
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { doc, setDoc, updateDoc, getDoc, getDocs, query, collection, where, writeBatch } from 'firebase/firestore';
import fs from 'fs';
const env = await initializeTestEnvironment({ projectId: 'demo-teams', firestore: { rules: fs.readFileSync(process.argv[2] || 'firestore.rules', 'utf8'), host: '127.0.0.1', port: 8089 } });
await env.clearFirestore();
await env.withSecurityRulesDisabled(async c => {
  const db = c.firestore();
  for (const u of ['u1', 'u2', 'u3', 'u4']) await setDoc(doc(db, 'members', u), { first: 'A', last: 'B', gender: 'M' });
  await setDoc(doc(db, 'roles', 'org'), { tour: true });
  await setDoc(doc(db, 'bans', 'u3'), { tour: true });
  await setDoc(doc(db, 'vtours', 'open'), { name: 'Start', level: 'START', status: 'live', reg: { open: true, until: '', untilMs: 0 } });
  await setDoc(doc(db, 'vtours', 'open2'), { name: 'Start 2', level: 'START', status: 'draft', reg: { open: true, until: '2099-01-01', untilMs: 4070908800000 } });
  await setDoc(doc(db, 'vtours', 'master'), { name: 'Master', level: 'MASTER', status: 'live', reg: { open: true, untilMs: 0 } });
  await setDoc(doc(db, 'vtours', 'closed'), { name: 'Chiuso', level: 'START', status: 'live', reg: { open: false } });
  await setDoc(doc(db, 'vtours', 'expired'), { name: 'Scaduto', level: 'START', status: 'live', reg: { open: true, until: '2020-01-01', untilMs: 1577923199000 } });
  await setDoc(doc(db, 'vtours', 'done'), { name: 'Finito', level: 'START', status: 'done', reg: { open: true, untilMs: 0 } });
});
const u1 = env.authenticatedContext('u1', { email_verified: true }).firestore();
const u2 = env.authenticatedContext('u2', { email_verified: false }).firestore();
const u3 = env.authenticatedContext('u3', { email_verified: true }).firestore();
const u4 = env.authenticatedContext('u4', { email_verified: true }).firestore();
const org = env.authenticatedContext('org', { email_verified: true }).firestore();
const anon = env.unauthenticatedContext().firestore();
let ok = 0, ko = 0;
const t = async (name, p) => { try { await p; ok++; console.log('✔', name); } catch (e) { ko++; console.log('✘', name, e.message.slice(0, 120)); } };
const team = (uid, tours, extra) => Object.assign({ name: 'Fenicotteri', level: 'START', kind: 'X', captainUid: uid, captainName: 'Luca Bianchi', memberUids: [], status: 'pending', tours, created: 1, updated: 1 }, extra || {});
const reg = (db, uid, id, tm, phone) => { const b = writeBatch(db); b.set(doc(db, 'teams', id), tm); b.set(doc(db, 'rosters', id), { captainUid: uid, players: [], updated: 1 }); if (phone) b.set(doc(db, 'teamContacts', id), { name: 'Luca Bianchi', phone, updated: 1 }); return b.commit(); };

await t('utente registrato (senza ruolo capitano) iscrive una squadra a un torneo aperto, con telefono', assertSucceeds(reg(u1, 'u1', 'r1', team('u1', { open: 'pending' }), '347 1234567')));
await t('anche a un torneo in bozza con le iscrizioni aperte e la data di chiusura futura', assertSucceeds(reg(u1, 'u1', 'r2', team('u1', { open2: 'pending' }))));
await t('non entra già omologata', assertFails(reg(u1, 'u1', 'r3', team('u1', { open: 'ok' }, { status: 'ok' }))));
await t('non entra con l\'iscrizione già "ok"', assertFails(reg(u1, 'u1', 'r3', team('u1', { open: 'ok' }))));
await t('torneo con le iscrizioni chiuse: no', assertFails(reg(u1, 'u1', 'r3', team('u1', { closed: 'pending' }))));
await t('torneo con la data di chiusura passata: no', assertFails(reg(u1, 'u1', 'r3', team('u1', { expired: 'pending' }))));
await t('torneo concluso: no', assertFails(reg(u1, 'u1', 'r3', team('u1', { done: 'pending' }))));
await t('torneo che non esiste: no', assertFails(reg(u1, 'u1', 'r3', team('u1', { nope: 'pending' }))));
await t('livello diverso da quello del torneo: no', assertFails(reg(u1, 'u1', 'r3', team('u1', { master: 'pending' }))));
await t('due tornei insieme: no', assertFails(reg(u1, 'u1', 'r3', team('u1', { open: 'pending', open2: 'pending' }))));
await t('senza nome del capitano: no', assertFails(reg(u1, 'u1', 'r3', team('u1', { open: 'pending' }, { captainName: '' }))));
await t('a nome di un altro utente: no', assertFails(reg(u1, 'u4', 'r3', team('u4', { open: 'pending' }))));
await t('email non confermata: no', assertFails(reg(u2, 'u2', 'r3', team('u2', { open: 'pending' }))));
await t('utente in lista nera dei tornei: no', assertFails(reg(u3, 'u3', 'r3', team('u3', { open: 'pending' }))));
await t('visitatore non registrato: no', assertFails(setDoc(doc(anon, 'teams', 'r3'), team('', { open: 'pending' }))));
// telefono: lo scrive chi iscrive, lo leggono solo gli admin
await t('chi ha iscritto non rilegge il telefono', assertFails(getDoc(doc(u1, 'teamContacts', 'r1'))));
await t('un altro utente non legge il telefono', assertFails(getDoc(doc(u4, 'teamContacts', 'r1'))));
await t('l\'admin tornei legge il telefono', assertSucceeds(getDoc(doc(org, 'teamContacts', 'r1'))));
await t('chi ha iscritto non cambia il telefono dopo', assertFails(setDoc(doc(u1, 'teamContacts', 'r1'), { name: 'X', phone: '333', updated: 2 })));
await t('nessuno mette il telefono a una squadra di un altro', assertFails(setDoc(doc(u4, 'teamContacts', 'r2'), { name: 'X', phone: '333', updated: 2 })));
// codice del capitano creato da chi iscrive
const mkCode = (db, uid, code, teamId, codeUid) => { const b = writeBatch(db); b.set(doc(db, 'teamCodes', code), { teamId, uid: codeUid, captainUid: uid, created: 1, by: '' }); b.update(doc(db, 'teams', teamId), { codeUid, updated: 2 }); return b.commit(); };
await t('un altro utente non crea il codice della squadra', assertFails(mkCode(u4, 'u4', 'XXXX-0001', 'r1', 'acc0')));
await t('chi ha iscritto crea il codice del capitano', assertSucceeds(mkCode(u1, 'u1', 'ABCD-0001', 'r1', 'acc1')));
await t('un secondo codice no (lo rifà solo l\'admin)', assertFails(mkCode(u1, 'u1', 'ABCD-0002', 'r1', 'acc2')));
await t('il codice punta allo stesso account messo nella squadra', assertFails(mkCode(u1, 'u1', 'ABCD-0003', 'r2', 'altro').catch(() => { throw new Error('ok'); }).then(() => { const b = writeBatch(u1); b.set(doc(u1, 'teamCodes', 'ABCD-0004'), { teamId: 'r2', uid: 'accA', captainUid: 'u1', created: 1, by: '' }); b.update(doc(u1, 'teams', 'r2'), { codeUid: 'accB', updated: 2 }); return b.commit(); })));
await t('chi ha iscritto vede i codici delle sue squadre', assertSucceeds(getDocs(query(collection(u1, 'teamCodes'), where('captainUid', '==', 'u1')))));
await t('un altro utente non vede quei codici', assertFails(getDocs(query(collection(u4, 'teamCodes'), where('captainUid', '==', 'u1')))));
await t('nessuno vede tutti i codici', assertFails(getDocs(collection(u1, 'teamCodes'))));
// la stessa squadra si iscrive a un altro torneo
await t('stessa squadra iscritta a un altro torneo aperto dello stesso livello', assertSucceeds(updateDoc(doc(u1, 'teams', 'r1'), { tours: { open: 'pending', open2: 'pending' }, updated: 3 })));
await env.withSecurityRulesDisabled(c => setDoc(doc(c.firestore(), 'vtours', 'open3'), { name: 'Start 3', level: 'START', status: 'live', reg: { open: true, untilMs: 0 } }));
await t('non si iscrive già omologata', assertFails(updateDoc(doc(u1, 'teams', 'r1'), { tours: { open: 'pending', open2: 'pending', open3: 'ok' }, updated: 4 })));
await t('non si omologa da sola', assertFails(updateDoc(doc(u1, 'teams', 'r1'), { tours: { open: 'ok', open2: 'pending' }, updated: 4 })));
await t('non cambia stato', assertFails(updateDoc(doc(u1, 'teams', 'r1'), { status: 'ok', updated: 4 })));
await t('livello diverso: no', assertFails(updateDoc(doc(u1, 'teams', 'r1'), { tours: { open: 'pending', open2: 'pending', master: 'pending' }, updated: 4 })));
await t('iscrizioni chiuse: no', assertFails(updateDoc(doc(u1, 'teams', 'r1'), { tours: { open: 'pending', open2: 'pending', closed: 'pending' }, updated: 4 })));
await t('un altro utente non iscrive la squadra', assertFails(updateDoc(doc(u4, 'teams', 'r1'), { tours: { open: 'pending', open2: 'pending', open3: 'pending' }, updated: 4 })));
await t('non si toglie da un torneo da sola (lo fa l\'admin)', assertFails(updateDoc(doc(u1, 'teams', 'r1'), { tours: { open: 'pending' }, updated: 4 })));
// l'admin decide tutto
await t('l\'admin omologa (stato ok)', assertSucceeds(updateDoc(doc(org, 'teams', 'r1'), { tours: { open: 'ok', open2: 'pending' }, status: 'ok', updated: 5 })));
await t('l\'admin sposta la squadra in un altro torneo e categoria', assertSucceeds(updateDoc(doc(org, 'teams', 'r2'), { tours: { master: 'pending' }, level: 'MASTER', updated: 5 })));
await t('l\'admin cambia il telefono', assertSucceeds(setDoc(doc(org, 'teamContacts', 'r1'), { name: 'Luca', phone: '333 1112223', updated: 6 })));
await t('l\'admin iscrive direttamente una squadra omologata', assertSucceeds(reg(org, '', 'ra', team('', { open: 'ok' }, { status: 'ok' }), '070 123456')));
await t('dopo l\'omologazione chi ha iscritto non tocca più il livello', assertFails(updateDoc(doc(u1, 'teams', 'r1'), { level: 'MASTER', updated: 7 })));
console.log(`\n${ok} ok, ${ko} falliti`);
await env.cleanup();
process.exit(ko ? 1 : 0);
