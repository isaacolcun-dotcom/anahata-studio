// Reglas del estudio. Funciones puras: reciben los datos y devuelven solo los campos que cambian.
// No tocan la pantalla ni Firebase, por eso se pueden probar con `node --test tests/`.

export const DAYS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
export const MAX_CUPO = 10;
export const VIGENCIA_DIAS = 30;
export const PKG_COLORS = ['#C4856A', '#8FAF8F', '#7BA898', '#B8A9C9', '#D4A96A', '#6B8FAF', '#AF8F6B'];
export const FIELDS = ['students', 'attendance', 'appointments', 'receipts', 'packages', 'slots', 'schedule'];

const DEFAULT_PKGS = [
  { id: 'pkg_12', name: '12 Clases', classes: 12, price: 800, color: '#8FAF8F', active: true, promo: null },
  { id: 'pkg_8', name: '8 Clases', classes: 8, price: 600, color: '#C4856A', active: true, promo: null },
  { id: 'pkg_1', name: 'Clase Suelta', classes: 1, price: 100, color: '#B8A9C9', active: true, promo: null },
];
const DEFAULT_SLOTS = [
  ['s1', '7:00–8:00'], ['s2', '8:10–9:10'], ['s3', '9:20–10:20'], ['s4', '10:30–11:30'],
  ['s5', '17:00–18:00'], ['s6', '18:10–19:10'], ['s7', '19:20–20:20'], ['s8', '20:30–21:30'],
].map(([id, time]) => ({ id, time }));
const dayPlan = (...t) => Object.fromEntries(t.map((v, i) => [`s${i + 1}`, v]));
const A = () => dayPlan('yoga', 'yoga', 'pole', 'pole', 'yoga', 'yoga', 'pole', 'pole');
const B = () => dayPlan('yoga', 'yoga', 'pole', 'pole', 'pole', 'pole', 'yoga', 'yoga');
const DEFAULT_SCHEDULE = { Lun: A(), Mar: B(), 'Mié': A(), Jue: B(), Vie: A(), 'Sáb': dayPlan('yoga', 'yoga', 'pole', 'pole') };

// Mismo formato que la versión anterior: no hace falta migrar nada.
export function normalize(d = {}) {
  return {
    students: (d.students || []).map(s => ({ ...s, packages: s.packages || [] })),
    attendance: d.attendance || {},
    appointments: d.appointments || {},
    receipts: d.receipts || [],
    packages: d.packages || DEFAULT_PKGS,
    slots: d.slots || DEFAULT_SLOTS,
    schedule: d.schedule || DEFAULT_SCHEDULE,
  };
}

/** Error cuyo mensaje se puede mostrar tal cual a la persona. */
export class UserError extends Error {}
const fail = m => { throw new UserError(m); };
export const uid = () => crypto.randomUUID().replaceAll('-', '').slice(0, 12);

// ── Fechas (siempre en hora local, no UTC) ─────────────────────────
const pad = n => String(n).padStart(2, '0');
export const dayKey = d => { d = new Date(d); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
export const fromKey = k => new Date(`${k}T12:00:00`);
export const addDays = (d, n) => { const r = new Date(d); r.setDate(r.getDate() + n); return r; };
export const monday = d => { const r = new Date(d); r.setHours(12, 0, 0, 0); return addDays(r, -((r.getDay() + 6) % 7)); };
export const dayName = d => DAYS[new Date(d).getDay() - 1] || null;
export function slotMinutes(time) {
  const m = /(\d{1,2}):(\d{2})\D+(\d{1,2}):(\d{2})/.exec(time || '');
  return m ? { start: +m[1] * 60 + +m[2], end: +m[3] * 60 + +m[4] } : null;
}

// ── Consultas ──────────────────────────────────────────────────────
export const remaining = s => s.packages.reduce((a, p) => a + p.remaining, 0);
export const expiresAt = p => addDays(p.purchasedAt, VIGENCIA_DIAS);
export const apptKey = (dk, slotId) => `${dk}_${slotId}`;
export function classesOn(D, date) {
  const plan = D.schedule[dayName(date)] || {}, dk = dayKey(date);
  return D.slots.filter(s => plan[s.id]).map(s => ({ dk, slot: s, type: plan[s.id], appts: D.appointments[apptKey(dk, s.id)] || [] }));
}
export function calcPromo(pkg) {
  const p = pkg.promo?.active ? pkg.promo : null, base = { price: pkg.price, extra: 0, saved: 0, label: null };
  if (!p) return base;
  if (p.type === 'pct') { const saved = Math.round(pkg.price * p.value / 100); return { ...base, price: pkg.price - saved, saved, label: `${p.value}% desc.` }; }
  if (p.type === 'fijo') return { ...base, price: p.value, saved: pkg.price - p.value, label: 'Precio esp.' };
  if (p.type === 'gratis') return { ...base, extra: p.value, label: `+${p.value} clases gratis` };
  if (p.type === '2x1') return { ...base, extra: pkg.classes, label: '2×1' };
  return base;
}
export function summary(D, from, to) {
  const inside = k => k >= from && k <= to;
  const receipts = D.receipts.filter(r => inside(dayKey(r.date)));
  const sum = l => l.reduce((a, r) => a + r.amount, 0);
  const visits = {};
  for (const [k, ids] of Object.entries(D.attendance)) if (inside(k.split('_')[0])) for (const id of ids) visits[id] = (visits[id] || 0) + 1;
  const byPkg = {};
  for (const r of receipts) { const p = byPkg[r.pkgDefId] ||= { name: D.packages.find(x => x.id === r.pkgDefId)?.name || r.pkgLabel, count: 0, amount: 0 }; p.count++; p.amount += r.amount; }
  const transfer = sum(receipts.filter(r => r.payMethod === 'transferencia')), total = sum(receipts);
  return {
    receipts, total, transfer, cash: total - transfer,
    saved: receipts.reduce((a, r) => a + (r.savedAmount || 0), 0),
    attendance: Object.values(visits).reduce((a, b) => a + b, 0),
    top: Object.entries(visits).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([id, count]) => ({ count, name: D.students.find(s => s.id === id)?.name || 'Estudiante eliminada' })),
    packages: Object.values(byPkg).sort((a, b) => b.amount - a.amount),
  };
}

export const sameEmail = (a, b) => (a || '').trim().toLowerCase() === (b || '').trim().toLowerCase();

// ── Cambios ────────────────────────────────────────────────────────
const student = (D, id) => D.students.find(s => s.id === id) || fail('Esta estudiante ya no existe.');
const patchById = (list, id, fn) => list.map(x => x.id === id ? fn(x) : x);

export const saveStudent = (id, f) => D => {
  if (!f.name) fail('Escribe el nombre de la estudiante.');
  // El correo da acceso a la vista de estudiante: no puede repetirse.
  const twin = f.email && D.students.find(s => s.id !== id && sameEmail(s.email, f.email));
  if (twin) fail(`${twin.name} ya usa ese correo.`);
  if (!id) return { students: [...D.students, { id: uid(), ...f, packages: [], createdAt: new Date().toISOString() }] };
  student(D, id);
  return { students: patchById(D.students, id, s => ({ ...s, ...f })) };
};
export const deleteStudent = id => D => ({
  students: D.students.filter(s => s.id !== id),
  // Se conservan recibos y asistencias; solo se liberan los lugares sin confirmar.
  appointments: Object.fromEntries(Object.entries(D.appointments).map(([k, l]) => [k, l.filter(a => a.confirmed || a.studentId !== id)])),
});
export const sellPackage = (studentId, pkgId, payMethod, now = new Date(), out = {}) => D => {
  const stu = student(D, studentId), def = D.packages.find(p => p.id === pkgId) || fail('Este paquete ya no existe.');
  const c = calcPromo(def), total = def.classes + c.extra, label = def.name + (c.label ? ` (${c.label})` : ''), date = now.toISOString();
  let n = now.getTime() % 1e6;
  const folio = () => `ANA-${String(n).padStart(6, '0')}`;
  while (D.receipts.some(r => r.folio === folio())) n = (n + 1) % 1e6;
  const pkg = { id: uid(), pkgDefId: pkgId, type: pkgId, label, total, remaining: total, price: c.price, purchasedAt: date, promoApplied: c.label };
  const receipt = out.receipt = {
    id: uid(), folio: folio(), studentId, studentName: stu.name, phone: stu.phone || '', pkgLabel: label, pkgDefId: pkgId, classes: total,
    amount: c.price, originalAmount: def.price, savedAmount: c.saved, payMethod, date,
  };
  return { students: patchById(D.students, studentId, s => ({ ...s, packages: [...s.packages, pkg] })), receipts: [receipt, ...D.receipts] };
};
export const deleteStudentPackage = (sid, pid) => D => ({ students: patchById(D.students, sid, s => ({ ...s, packages: s.packages.filter(p => p.id !== pid) })) });
export const savePackage = pkg => D => {
  if (!pkg.name) fail('Escribe el nombre del paquete.');
  if (!(pkg.classes >= 1)) fail('El paquete necesita al menos 1 clase.');
  if (!(pkg.price >= 0)) fail('Escribe un precio válido.');
  if (pkg.promo?.active && pkg.promo.type !== '2x1' && !(pkg.promo.value > 0)) fail('Escribe el valor de la promoción.');
  if (pkg.promo?.active && pkg.promo.type === 'pct' && pkg.promo.value > 100) fail('El descuento no puede pasar de 100%.');
  return { packages: D.packages.some(p => p.id === pkg.id) ? patchById(D.packages, pkg.id, p => ({ ...p, ...pkg })) : [...D.packages, pkg] };
};
export const deletePackage = id => D => ({ packages: D.packages.filter(p => p.id !== id) });
export const updateReceipt = (id, f) => D => {
  if (!(f.amount >= 0)) fail('Escribe un monto válido.');
  if (!D.receipts.some(r => r.id === id)) fail('Este recibo ya no existe.');
  return { receipts: patchById(D.receipts, id, r => ({ ...r, ...f })) };
};
export const deleteReceipt = id => D => ({ receipts: D.receipts.filter(r => r.id !== id) });

export const book = (key, sid) => D => {
  const cur = D.appointments[key] || [], stu = student(D, sid);
  if (cur.some(a => a.studentId === sid)) fail(`${stu.name} ya está agendada en esta clase.`);
  if (cur.length >= MAX_CUPO) fail('La clase ya está llena.');
  return { appointments: { ...D.appointments, [key]: [...cur, { id: uid(), studentId: sid, studentName: stu.name, confirmed: false }] } };
};
export const checkIn = (key, apptId) => D => {
  const cur = D.appointments[key] || [], a = cur.find(x => x.id === apptId) || fail('Esta cita ya no existe.');
  if (a.confirmed) return {};
  const att = D.attendance[key] || [];
  if (att.includes(a.studentId)) return { appointments: { ...D.appointments, [key]: patchById(cur, apptId, x => ({ ...x, confirmed: true })) } };
  const pkg = student(D, a.studentId).packages.find(p => p.remaining > 0) || fail(`${a.studentName} no tiene clases disponibles. Véndele un paquete para registrar su asistencia.`);
  return {
    appointments: { ...D.appointments, [key]: patchById(cur, apptId, x => ({ ...x, confirmed: true, pkgId: pkg.id })) },
    attendance: { ...D.attendance, [key]: [...att, a.studentId] },
    students: patchById(D.students, a.studentId, s => ({ ...s, packages: patchById(s.packages, pkg.id, p => ({ ...p, remaining: p.remaining - 1 })) })),
  };
};
export const undoCheckIn = (key, apptId, remove = false) => D => {
  const cur = D.appointments[key] || [], a = cur.find(x => x.id === apptId);
  if (!a) return {};
  const next = remove ? cur.filter(x => x.id !== apptId) : patchById(cur, apptId, ({ pkgId, ...x }) => ({ ...x, confirmed: false }));
  const patch = { appointments: { ...D.appointments, [key]: next } }, att = D.attendance[key] || [];
  if (!a.confirmed || !att.includes(a.studentId)) return patch;
  patch.attendance = { ...D.attendance, [key]: att.filter(id => id !== a.studentId) };
  const stu = D.students.find(s => s.id === a.studentId);
  // Las citas antiguas no guardaban de qué paquete salió la clase: se usa el último con clases gastadas.
  const pkg = a.pkgId ? stu?.packages.find(p => p.id === a.pkgId) : stu && [...stu.packages].reverse().find(p => p.remaining < p.total);
  if (pkg) patch.students = patchById(D.students, stu.id, s => ({ ...s, packages: patchById(s.packages, pkg.id, p => ({ ...p, remaining: Math.min(p.remaining + 1, p.total) })) }));
  return patch;
};
export const saveSchedule = (slots, schedule) => () => {
  for (const s of slots) { const m = slotMinutes(s.time); if (!m || m.end <= m.start) fail(`Revisa el horario ${s.time}: debe terminar después de empezar.`); }
  const ids = new Set(slots.map(s => s.id));
  return {
    slots: [...slots].sort((a, b) => slotMinutes(a.time).start - slotMinutes(b.time).start),
    schedule: Object.fromEntries(Object.entries(schedule).map(([d, plan]) => [d, Object.fromEntries(Object.entries(plan).filter(([id, t]) => t && ids.has(id)))])),
  };
};
export const clearHistory = () => () => ({ receipts: [], attendance: {}, appointments: {} });

// ── Copia de seguridad ─────────────────────────────────────────────
export const makeBackup = D => ({ app: 'anahata-studio', version: 1, createdAt: new Date().toISOString(), data: Object.fromEntries(FIELDS.map(f => [f, D[f]])) });
export function readBackup(text) {
  let b; try { b = JSON.parse(text); } catch { fail('El archivo no es una copia de seguridad válida.'); }
  const d = b?.data, lists = ['students', 'receipts', 'packages', 'slots'];
  const ok = b?.app === 'anahata-studio' && d && FIELDS.every(f => d[f] && typeof d[f] === 'object' && Array.isArray(d[f]) === lists.includes(f));
  if (!ok) fail('El archivo no es una copia de seguridad de Anahata o está incompleto.');
  return { createdAt: b.createdAt, data: Object.fromEntries(FIELDS.map(f => [f, d[f]])) };
}
