// Una tantum: data, ora e palestra delle semifinali playoff del Panettone Start (dal calendario ufficiale).
// Aggiorna solo gare esistenti e non ancora giocate.
import { initializeApp, applicationDefault } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
initializeApp({ credential: applicationDefault(), projectId: process.argv[2] });
const db = getFirestore();
const M = 'Pal. Martini – Via C. Cabras, Monserrato', F = 'Pal. Fois – Via C. Cabras, Monserrato';
const set = {
  'pan26-start_p-gold-r0-s0-l1': { date: '2026-12-14', time: '20:30', place: M },     // Bim Bum Bam – Thermokaralis
  'pan26-start_p-gold-r0-s1-l1': { date: '2026-12-15', time: '20:30', place: F },     // Paoldinos Team – Airone Blu
  'pan26-start_p-silver-r0-s1-l1': { date: '2026-12-16', time: '21:45', place: M },   // Batwmen – I Giannellini
  'pan26-start_p-silver-r0-s0-l1': { date: '2026-12-17', time: '20:30', place: F }    // Bria Team – Bria Volley
};
let ok = 0;
for (const [id, d] of Object.entries(set)) {
  const ref = db.collection('vmatches').doc(id), snap = await ref.get();
  if (!snap.exists) { console.log('MANCA', id); continue; }
  const m = snap.data();
  if (m.status === 'done') { console.log('GIÀ GIOCATA, non tocco', id); continue; }
  await ref.update(Object.assign({}, d, { updated: Date.now() }));
  console.log('ok', id, m.home, '-', m.away, '→', d.date, d.time, d.place); ok++;
}
console.log('aggiornate', ok, 'su', Object.keys(set).length);
if (ok !== Object.keys(set).length) process.exit(1);
