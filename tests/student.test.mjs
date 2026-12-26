import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../js/logic.js';
import { bookSelf, cancelSelf, findStudent, studentView } from '../api/_lib/student.js';
import { createHandler } from '../api/_lib/handler.js';

const now = new Date('2026-12-28T19:00:00Z'); // lunes 28, 12:00 en Sonora
const pkg = remaining => ({ id: 'p' + remaining, label: '8 Clases', total: 8, remaining, purchasedAt: '2026-12-20T18:00:00Z' });
const data = () => L.normalize({ students: [{ id: 'a', name: 'Ana', email: 'Ana@Gmail.com', phone: '111', packages: [pkg(2)] }, { id: 'b', name: 'Beatriz Secreta', email: 'b@x.com', phone: '999', packages: [pkg(0)] }],
  appointments: { '2026-12-28_s5': [{ id: 'z', studentId: 'b', studentName: 'Beatriz Secreta', confirmed: false }] }, receipts: [{ id: 'r', folio: 'F-B', studentId: 'b', studentName: 'Beatriz Secreta', amount: 1, date: '2026-12-20' }] });
const TODAY = '2026-12-28_s5', TOMORROW = '2026-12-29_s5';

test('la vista no contiene datos de otras estudiantes', () => {
  const v = studentView(data(), 'a', now), s = JSON.stringify(v);
  assert.doesNotMatch(s, /Beatriz|999|F-B|b@x/); assert.equal(v.days[0].classes.find(c => c.key === TODAY).taken, 1);
  assert.equal(v.days[0].classes[0].key, TODAY); // las clases de la mañana ya pasaron
});
test('reserva solo clases futuras y sin pasarse de su saldo', () => {
  let D = data(); const book = k => { D = { ...D, ...bookSelf('a', k, now)(D) }; };
  assert.throws(() => book('2026-12-28_s1'), /ya no se puede/); assert.throws(() => book('2027-03-01_s1'), /ya no se puede/);
  book(TODAY); book(TOMORROW); assert.equal(studentView(D, 'a', now).available, 0);
  assert.throws(() => book('2026-12-30_s5'), /No tienes clases/); assert.throws(() => bookSelf('b', TOMORROW, now)(D), /No tienes clases/);
});
test('cancela hasta 2 horas antes, en hora de Sonora', () => {
  let D = data(); D = { ...D, ...bookSelf('a', TODAY, now)(D) }; // empieza a las 17:00
  assert.throws(() => cancelSelf('a', TODAY, new Date('2026-12-28T22:01:00Z'))(D), /2 horas/);
  const ok = cancelSelf('a', TODAY, new Date('2026-12-28T21:59:00Z'))(D); assert.deepEqual(ok.appointments[TODAY].map(a => a.studentId), ['b']);
});
test('correo: ignora mayúsculas y no adivina si está repetido', () => {
  const D = data(); assert.equal(findStudent(D, 'ana@gmail.com').id, 'a'); assert.equal(findStudent(D, ''), null);
  D.students.push({ ...D.students[0], id: 'c' }); assert.equal(findStudent(D, 'ana@gmail.com'), null);
  assert.throws(() => L.saveStudent(null, { name: 'X', email: 'B@x.com' })(D), /ya usa ese correo/);
});
test('el servidor exige sesión, registro y solicitudes válidas', async () => {
  let doc = data(), writes = 0;
  const db = { collection: () => ({ doc: () => ({}) }), runTransaction: f => f({ get: async () => ({ exists: true, data: () => doc }), update: (_, p) => { writes++; doc = { ...doc, ...p }; } }) };
  const users = { ana: { email: 'ana@gmail.com', email_verified: true }, otra: { email: 'otra@gmail.com', email_verified: true }, falsa: { email: 'ana@gmail.com', email_verified: false } };
  const h = createHandler({ db, timestamp: () => 0, verify: async t => users[t] || assert.fail() });
  const call = async (token, method = 'GET', body) => { const r = {}; await h({ method, body, headers: { authorization: token && `Bearer ${token}` } }, { setHeader() {}, status(c) { r.code = c; return this; }, json(b) { r.body = b; } }); return r; };
  assert.equal((await call()).code, 401); assert.equal((await call('otra')).code, 403); assert.equal((await call('falsa')).code, 403);
  assert.equal((await call('ana')).body.name, 'Ana');
  for (const b of [undefined, { action: 'constructor', key: TODAY }, { action: 'reservar', key: '__proto__' }]) assert.equal((await call('ana', 'POST', b)).code, 400);
  assert.equal(writes, 0);
  const key = L.dayKey(L.addDays(L.monday(new Date()), 8)) + '_s5'; // martes próximo
  assert.equal((await call('ana', 'POST', { action: 'reservar', key })).code, 200); assert.equal(writes, 1);
  assert.equal((await call('ana', 'POST', { action: 'reservar', key })).code, 409); assert.equal(writes, 1);
});
