import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../js/logic.js';
import { documentStore } from '../js/store.js';

const base = () => L.normalize({ students: [
  { id: 'a', name: 'Ana', phone: '1', packages: [{ id: 'p1', total: 8, remaining: 1 }, { id: 'p2', total: 8, remaining: 8 }] },
  { id: 'b', name: 'Bea', packages: [] }] });
const run = (D, ...f) => f.reduce((d, fn) => ({ ...d, ...fn(d) }), D);
const K = '2026-12-25_s5';

test('una venta de las 9 p. m. cuenta en su día local', () => assert.equal(L.dayKey(new Date(2026, 11, 25, 21)), '2026-12-25'));
test('confirmar descuenta y quitar la cita devuelve la clase al mismo paquete', () => {
  let D = run(base(), L.book(K, 'a')); const id = D.appointments[K][0].id;
  D = run(D, L.checkIn(K, id));
  assert.deepEqual(D.students[0].packages.map(p => p.remaining), [0, 8]); assert.deepEqual(D.attendance[K], ['a']);
  assert.deepEqual(L.checkIn(K, id)(D), {});
  D = run(D, L.undoCheckIn(K, id, true));
  assert.deepEqual(D.students[0].packages.map(p => p.remaining), [1, 8]); assert.deepEqual(D.attendance[K], []); assert.equal(D.appointments[K].length, 0);
});
test('deshacer funciona con citas creadas por la versión anterior', () => {
  const D = { ...base(), appointments: { [K]: [{ id: 'x', studentId: 'a', studentName: 'Ana', confirmed: true }] }, attendance: { [K]: ['a'] } };
  assert.deepEqual(run(D, L.undoCheckIn(K, 'x')).students[0].packages.map(p => p.remaining), [2, 8]);
});
test('no confirma sin clases ni pasa del cupo', () => {
  const D = run(base(), L.book(K, 'b')); assert.throws(() => L.checkIn(K, D.appointments[K][0].id)(D), L.UserError);
  const full = { ...base(), appointments: { [K]: Array.from({ length: 10 }, (_, i) => ({ id: i, studentId: 's' + i })) } };
  assert.throws(() => L.book(K, 'a')(full), /llena/);
});
test('promociones y folios únicos', () => {
  const p = (type, value) => L.calcPromo({ price: 600, classes: 8, promo: { type, value, active: true } });
  assert.equal(p('pct', 20).price, 480); assert.equal(p('fijo', 450).saved, 150); assert.equal(p('gratis', 2).extra, 2); assert.equal(p('2x1').extra, 8);
  const now = new Date(), D = run(base(), L.sellPackage('b', 'pkg_8', 'efectivo', now), L.sellPackage('b', 'pkg_8', 'efectivo', now));
  assert.notEqual(D.receipts[0].folio, D.receipts[1].folio); assert.equal(L.remaining(D.students[1]), 16);
});
test('la copia de seguridad se puede restaurar y rechaza otros archivos', () => {
  const D = base(); assert.deepEqual(L.readBackup(JSON.stringify(L.makeBackup(D))).data, D);
  assert.throws(() => L.readBackup('{}'), L.UserError); assert.throws(() => L.readBackup('x'), L.UserError);
});

function fakeDb(doc) {
  const log = []; let version = 0, snapCb;
  const snap = () => ({ exists: !!doc, data: () => structuredClone(doc), metadata: { fromCache: false } });
  const ref = { onSnapshot: (_, cb) => { snapCb = cb; } };
  return { log, get doc() { return doc; }, emit: s => snapCb(s), collection: () => ({ doc: () => ref }),
    async runTransaction(fn) { for (;;) { const v = version, w = []; 
      await fn({ get: async () => { const s = snap(); await new Promise(r => setTimeout(r, 5)); return s; }, update: (_, d) => w.push(['update', d]), set: (_, d) => w.push(['set', d]) });
      if (v !== version) continue; for (const [op, d] of w) { log.push(op); doc = op === 'set' ? d : { ...doc, ...d }; version++; } return; } } };
}
test('dos dispositivos guardando a la vez conservan ambos cambios y los campos desconocidos', async () => {
  const db = fakeDb({ students: [], extra: 'no tocar' }), s1 = documentStore(db, () => 0, () => true), s2 = documentStore(db, () => 0, () => true);
  await Promise.all([s1.mutate(L.saveStudent(null, { name: 'Uno' })), s2.mutate(L.saveStudent(null, { name: 'Dos' }))]);
  assert.deepEqual(db.doc.students.map(s => s.name).sort(), ['Dos', 'Uno']); assert.equal(db.doc.extra, 'no tocar'); assert.ok(!db.log.includes('set'));
});
test('sin conexión no escribe ni muestra la base como vacía', async () => {
  const db = fakeDb({ students: [] }), s = documentStore(db, () => 0, () => false);
  await assert.rejects(s.mutate(L.clearHistory()), L.UserError); assert.equal(db.log.length, 0);
  let got = 'nada'; s.subscribe(d => { got = d; }); db.emit({ exists: false, metadata: { fromCache: true } }); assert.equal(got, null);
});
