// Lo que una estudiante puede ver y hacer. Se ejecuta en el servidor: nunca salen datos de otras personas.
import * as L from '../../js/logic.js';

export const DAYS_AHEAD = 14;
export const CANCEL_HOURS = 2;
const ZONE = '-07:00'; // Sonora, sin horario de verano
const p2 = n => String(n).padStart(2, '0');
const startOf = (dk, slot) => { const m = L.slotMinutes(slot.time); return m && new Date(`${dk}T${p2(Math.floor(m.start / 60))}:${p2(m.start % 60)}:00${ZONE}`); };
const studioDay = now => new Date(now.getTime() - 7 * 36e5).toISOString().slice(0, 10);
const cancelUntil = start => new Date(start - CANCEL_HOURS * 36e5);

export function findStudent(D, email) {
  const l = email ? D.students.filter(s => L.sameEmail(s.email, email)) : [];
  return l.length === 1 ? l[0] : null; // si el correo está repetido no se adivina
}
function upcoming(D, now) {
  const first = L.fromKey(studioDay(now)), days = [];
  for (let i = 0; i < DAYS_AHEAD; i++) {
    const day = L.addDays(first, i), dk = L.dayKey(day);
    days.push({ dk, classes: L.classesOn(D, day).map(c => ({ ...c, key: L.apptKey(dk, c.slot.id), start: startOf(dk, c.slot) })).filter(c => c.start > now) });
  }
  return days;
}
function bookings(D, sid, now) {
  const today = studioDay(now), l = [];
  for (const [key, appts] of Object.entries(D.appointments)) {
    const i = key.indexOf('_'), dk = key.slice(0, i), slot = D.slots.find(s => s.id === key.slice(i + 1));
    const a = dk >= today && slot && appts.find(x => x.studentId === sid), start = a && startOf(dk, slot);
    if (start > now) l.push({ key, dk, time: slot.time, type: D.schedule[L.dayName(L.fromKey(dk))]?.[slot.id] || '', start, apptId: a.id, confirmed: a.confirmed });
  }
  return l.sort((a, b) => a.start - b.start);
}
const free = (D, stu, now) => Math.max(0, L.remaining(stu) - bookings(D, stu.id, now).filter(b => !b.confirmed).length);

export function studentView(D, sid, now = new Date()) {
  const stu = D.students.find(s => s.id === sid);
  return {
    name: stu.name, remaining: L.remaining(stu), available: free(D, stu, now), capacity: L.MAX_CUPO, cancelHours: CANCEL_HOURS,
    packages: stu.packages.map(p => ({ label: p.label, remaining: p.remaining, total: p.total, purchasedAt: p.purchasedAt, expiresAt: L.expiresAt(p).toISOString() })).reverse(),
    receipts: D.receipts.filter(r => r.studentId === sid).map(({ folio, date, pkgLabel, classes, amount, savedAmount, payMethod, studentName, phone }) => ({ folio, date, pkgLabel, classes, amount, savedAmount, payMethod, studentName, phone })),
    bookings: bookings(D, sid, now).map(({ key, dk, time, type, start, confirmed }) => ({ key, dk, time, type, confirmed, start: start.toISOString(), cancelUntil: cancelUntil(start).toISOString() })),
    days: upcoming(D, now).map(({ dk, classes }) => ({ dk, classes: classes.map(c => ({ key: c.key, time: c.slot.time, type: c.type, taken: c.appts.length, mine: c.appts.some(a => a.studentId === sid) })) })),
  };
}
export const bookSelf = (sid, key, now = new Date()) => D => {
  if (!upcoming(D, now).some(d => d.classes.some(c => c.key === key))) throw new L.UserError('Esta clase ya no se puede reservar.');
  const stu = D.students.find(s => s.id === sid);
  if (!(D.appointments[key] || []).some(a => a.studentId === sid) && free(D, stu, now) < 1) throw new L.UserError('No tienes clases disponibles para reservar. Pide un paquete en el estudio.');
  return L.book(key, sid)(D);
};
export const cancelSelf = (sid, key, now = new Date()) => D => {
  const b = bookings(D, sid, now).find(x => x.key === key);
  if (!b) throw new L.UserError('Esta reserva ya no existe.');
  if (b.confirmed) throw new L.UserError('El estudio ya confirmó tu asistencia. Comunícate con el estudio.');
  if (now > cancelUntil(b.start)) throw new L.UserError(`Solo se puede cancelar hasta ${CANCEL_HOURS} horas antes. Comunícate con el estudio.`);
  return L.undoCheckIn(key, b.apptId, true)(D);
};
