// Interfaz. Dibuja los datos y envía cada cambio al almacén (store.js).
import * as L from './logic.js';
import { UserError } from './logic.js';
import { printReceipt } from './receipt.js';
import { $, Safe, TYPE, cap, date, html, icon, money, out, plural } from './html.js';

const TABS = [['hoy', 'Hoy', 'M12 7v5l3 2M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z'], ['calendario', 'Calendario', 'M4 9h16M8 3v4m8-4v4M4 5h16v15H4Z'],
  ['estudiantes', 'Estudiantes', 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 8c.5-4 3.500-5 7-5s6.500 1 7 5'], ['ventas', 'Ventas', 'M6 3h12v18l-3-2-3 2-3-2-3 2ZM9 8h6m-6 4h6'],
  ['paquetes', 'Paquetes', 'M4 8l8-4 8 4v8l-8 4-8-4Zm0 0 8 4 8-4m-8 4v8']];
const GEAR = 'M4 7h9m4 0h3M4 17h3m4 0h9M15 4.500v5m-6 5v5';
const ALIAS = { calendar: 'calendario', students: 'estudiantes' };

let store, D = null, cached = true, busy = false, online = navigator.onLine;
const wanted = new URLSearchParams(location.search).get('tab');
const ui = { tab: ALIAS[wanted] || 'hoy', week: L.monday(new Date()), day: null, q: '', filter: 'todas', period: 'semana', at: new Date(), limit: 50 };

// ── Avisos y cambios ───────────────────────────────────────────────
let toastTimer;
function toast(text, bad) {
  const t = $('#toast'); t.textContent = text; t.className = bad ? 'show bad' : 'show';
  // Un aviso debe verse también encima de un diálogo abierto.
  if (t.showPopover) { if (t.matches(':popover-open')) t.hidePopover(); t.showPopover(); }
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.className = ''; t.hidePopover?.(); }, bad ? 7000 : 3500);
}
async function save(change, done) {
  if (busy) return false;
  busy = true; status(); document.body.classList.add('saving');
  try { await store.mutate(change); if (done) toast(done); return true; }
  catch (e) {
    if (!(e instanceof UserError)) console.error(e);
    toast(e instanceof UserError ? e.message
      : e.code === 'permission-denied' ? 'Firebase no permitió guardar. Revisa las reglas de Firestore.'
        : 'No se guardó el cambio. Revisa tu conexión e inténtalo de nuevo.', true);
    return false;
  } finally { busy = false; document.body.classList.remove('saving'); status(); }
}
function status() {
  const s = $('#status'); if (!s) return;
  const off = !online || cached;
  s.className = off ? 'off' : ''; s.textContent = busy ? 'Guardando…' : !online ? 'Sin conexión: solo lectura' : cached ? 'Conectando…' : 'En línea';
}

// ── Diálogos ───────────────────────────────────────────────────────
let live = null; // vuelve a dibujar el diálogo abierto cuando cambian los datos (solo si no es un formulario)
function openDialog(content, { onSubmit, refresh } = {}) {
  const d = $('#dialog'); d.innerHTML = out(content); d.onsubmit = null; live = refresh || null;
  if (onSubmit) d.onsubmit = async e => { e.preventDefault(); if (await onSubmit(new FormData(e.target), e.target) !== false) closeDialog(); };
  if (!d.open) d.showModal();
  d.scrollTop = 0;
}
const closeDialog = () => { live = null; $('#dialog').close(); };
const head = (title, sub) => html`<header class="dlg-head"><div><h2>${title}</h2>${sub && html`<p>${sub}</p>`}</div><button type="button" class="icon" data-do="close" aria-label="Cerrar">✕</button></header>`;
const foot = (label, extra) => html`<footer class="dlg-foot">${extra}<span class="grow"></span><button type="button" class="btn" data-do="close">Cancelar</button><button class="btn primary">${label}</button></footer>`;
function ask(title, body, action, word) {
  return new Promise(res => {
    const d = $('#confirm');
    d.innerHTML = out(html`<form method="dialog"><h2>${title}</h2><p>${body}</p>${word && html`<label class="field">Escribe ${word} para confirmar<input name="w" autocomplete="off"></label>`}
      <footer class="dlg-foot"><span class="grow"></span><button class="btn" value="no" formnovalidate>Cancelar</button><button class="btn danger" value="yes" ${word ? new Safe('disabled') : ''}>${action}</button></footer></form>`);
    if (word) $('input', d).oninput = e => { $('[value=yes]', d).disabled = e.target.value.trim().toUpperCase() !== word; };
    d.returnValue = 'no'; d.onclose = () => res(d.returnValue === 'yes'); d.showModal();
  });
}
const field = (label, name, value = '', attrs = '') => html`<label class="field">${label}<input name="${name}" value="${value}" ${new Safe(attrs)}></label>`;
const radios = (name, value, opts) => html`<div class="choices">${opts.map(([v, l, sub]) => html`<label><input type="radio" name="${name}" value="${v}" ${v === value ? new Safe('checked') : ''} required><span><b>${l}</b>${sub && html`<small>${sub}</small>`}</span></label>`)}</div>`;

// ── Piezas ─────────────────────────────────────────────────────────
// Los 10 lugares de la clase: vacío, agendada (contorno) y confirmada (relleno).
const spots = appts => html`<span class="spots" aria-hidden="true">${Array.from({ length: L.MAX_CUPO }, (_, i) => { const a = appts[i];
  return html`<i class="${a ? a.confirmed ? 'in' : 'booked' : ''}" title="${a ? a.studentName : ''}">${a && html`<span>${a.studentName[0]?.toUpperCase()}</span>`}</i>`; })}</span>`;
const countText = l => !l.length ? 'Sin reservas' : l.length >= L.MAX_CUPO ? 'Clase llena' : `${l.length} de ${L.MAX_CUPO}`;
function classRow(c) {
  const [from, to] = c.slot.time.split(/[–-]/), m = L.slotMinutes(c.slot.time), n = new Date(), min = n.getHours() * 60 + n.getMinutes();
  const today = c.dk === L.dayKey(n), now = today && m && min >= m.start && min < m.end, past = c.dk < L.dayKey(n) || (today && m && min >= m.end);
  const ok = c.appts.filter(a => a.confirmed).length;
  return html`<li><button class="class-row ${c.type} ${now ? 'now' : ''} ${past ? 'past' : ''}" data-do="class" data-key="${L.apptKey(c.dk, c.slot.id)}">
    <span class="when"><b>${from}</b><small>${now ? 'Ahora' : to ? `a ${to}` : ''}</small></span><span class="kind">${TYPE[c.type] || c.type}</span>${spots(c.appts)}
    <span class="count"><b>${countText(c.appts)}</b><small>${c.appts.length ? plural(ok, 'confirmada') : ''}</small></span></button></li>`;
}
const ended = c => { const m = L.slotMinutes(c.slot.time), n = new Date(); return m && c.dk === L.dayKey(n) && n.getHours() * 60 + n.getMinutes() >= m.end; };
const classList = day => { const l = L.classesOn(D, day), old = l.filter(ended), rest = l.filter(c => !ended(c)); return l.length ? html`${old.length > 0 && html`<details ${ui.old ? new Safe('open') : ''}><summary data-do="old">${old.length === 1 ? '1 clase terminada' : `${old.length} clases terminadas`}</summary><ul class="classes">${old.map(classRow)}</ul></details>`}<ul class="classes">${rest.map(classRow)}</ul>` : html`<p class="empty">No hay clases este día.</p>`; };
const legend = html`<p class="legend"><i class="booked"></i> Agendada <i class="in"></i> Asistencia confirmada <i></i> Lugar libre</p>`;
const left = s => { const n = L.remaining(s); return html`<span class="left ${n === 0 ? 'zero' : n === 1 ? 'low' : ''}"><b>${n}</b> ${n === 1 ? 'clase' : 'clases'}</span>`; };

// ── Pantallas ──────────────────────────────────────────────────────
const views = {
  hoy() {
    const now = new Date(), dk = L.dayKey(now), classes = L.classesOn(D, now), t = L.summary(D, dk, dk);
    const low = D.students.filter(s => L.remaining(s) <= 1).sort((a, b) => L.remaining(a) - L.remaining(b));
    const booked = classes.reduce((a, c) => a + c.appts.length, 0);
    let next = now; if (!classes.length) for (let i = 1; i < 8; i++) { next = L.addDays(now, i); if (L.classesOn(D, next).length) break; }
    return html`<div class="page-head"><div><h1>${cap(date(now, { weekday: 'long', day: 'numeric', month: 'long' }))}</h1>
      <p>${classes.length ? `${plural(classes.length, 'clase')}, ${plural(booked, 'lugar reservado', 'lugares reservados')}` : 'Hoy no hay clases'}</p></div><button class="btn primary" data-do="student-new">Nueva estudiante</button></div>
      <div class="split"><section>${classes.length ? classList(now) : html`<h2>Próximas clases: ${date(next, { weekday: 'long', day: 'numeric' })}</h2>${classList(next)}`}${legend}</section>
      <aside><section class="panel"><h2>Ventas de hoy</h2><p class="big">${money(t.total)}</p>
        ${t.receipts.length ? html`<ul class="lines">${t.receipts.slice(0, 4).map(r => html`<li><button data-do="receipt" data-id="${r.id}"><span>${r.studentName}<small>${r.pkgLabel}</small></span><b>${money(r.amount)}</b></button></li>`)}</ul>` : html`<p class="muted">Aún no hay ventas.</p>`}</section>
      <section class="panel"><h2>Necesitan paquete</h2>${low.length ? html`<ul class="lines">${low.slice(0, 6).map(s => html`<li><button data-do="sell" data-id="${s.id}"><span>${s.name}<small>${L.remaining(s) ? 'Le queda 1 clase' : 'Sin clases'}</small></span><b class="link">Vender</b></button></li>`)}</ul>
        ${low.length > 6 && html`<button class="btn text" data-do="low">Ver las ${low.length}</button>`}` : html`<p class="muted">Todas tienen clases disponibles.</p>`}</section></aside></div>`;
  },
  calendario() {
    const days = L.DAYS.map((_, i) => L.addDays(ui.week, i)), tk = L.dayKey(new Date());
    const sel = days.find(d => L.dayKey(d) === ui.day) || days.find(d => L.dayKey(d) === tk) || days[0];
    let prevEnd = null;
    const rows = D.slots.map(s => {
      const m = L.slotMinutes(s.time), gap = m && prevEnd != null && m.start - prevEnd >= 120; if (m) prevEnd = m.end;
      return html`${gap && html`<tr class="gap"><td colspan="7"></td></tr>`}<tr><th scope="row">${s.time}</th>${days.map(d => {
        const type = D.schedule[L.dayName(d)]?.[s.id]; if (!type) return html`<td></td>`;
        const key = L.apptKey(L.dayKey(d), s.id), a = D.appointments[key] || [];
        return html`<td><button class="cell ${type}" data-do="class" data-key="${key}" aria-label="${TYPE[type]}, ${date(d, { weekday: 'long', day: 'numeric' })}, ${s.time}, ${countText(a)}"><b>${TYPE[type] || type}</b><span>${a.length}/${L.MAX_CUPO}</span>${spots(a)}</button></td>`; })}</tr>`;
    });
    return html`<div class="page-head"><h1>${cap(date(days[0], { month: 'long', year: 'numeric' }))}</h1><div class="tools"><button class="btn" data-do="schedule">Editar horario</button>
      <div class="stepper"><button data-do="week" data-n="-7" aria-label="Semana anterior">‹</button><button data-do="week" data-n="0">Esta semana</button><button data-do="week" data-n="7" aria-label="Semana siguiente">›</button></div></div></div>
      <div class="day-strip">${days.map(d => html`<button data-do="day" data-day="${L.dayKey(d)}" aria-pressed="${d === sel}" class="${L.dayKey(d) === tk ? 'today' : ''}">${L.dayName(d)}<b>${d.getDate()}</b></button>`)}</div>
      <div class="only-small">${classList(sel)}</div>
      <table class="week only-wide"><thead><tr><td></td>${days.map(d => html`<th scope="col" class="${L.dayKey(d) === tk ? 'today' : ''}">${L.dayName(d)} <b>${d.getDate()}</b></th>`)}</tr></thead><tbody>${rows}</tbody></table>${legend}`;
  },
  estudiantes() {
    return html`<div class="page-head"><div><h1>Estudiantes</h1><p>${plural(D.students.length, 'registrada')}</p></div><button class="btn primary" data-do="student-new">Nueva estudiante</button></div>
      <div class="filters"><label class="search"><span class="sr">Buscar por nombre o teléfono</span><input id="q" type="search" placeholder="Buscar por nombre o teléfono" value="${ui.q}"></label>
      <div class="segments">${[['todas', 'Todas'], ['pocas', 'Con 1 o ninguna clase'], ['vencidas', 'Con paquete vencido']].map(([v, l]) => html`<button data-do="filter" data-v="${v}" aria-pressed="${ui.filter === v}">${l}</button>`)}</div></div><div id="list">${studentList()}</div>`;
  },
  ventas() {
    const [from, to, label] = range(), r = L.summary(D, from, to), pct = v => r.total ? Math.round(v / r.total * 100) : 0;
    const days = []; if (ui.period === 'semana' || ui.period === 'mes') for (let d = L.fromKey(from); L.dayKey(d) <= to; d = L.addDays(d, 1)) { const k = L.dayKey(d); days.push([d, r.receipts.filter(x => L.dayKey(x.date) === k).reduce((a, x) => a + x.amount, 0)]); }
    const max = Math.max(1, ...days.map(d => d[1]));
    return html`<div class="page-head"><div><h1>Ventas</h1><p>${label}</p></div><div class="tools"><div class="segments">${[['dia', 'Día'], ['semana', 'Semana'], ['mes', 'Mes'], ['todo', 'Todo']].map(([v, l]) => html`<button data-do="period" data-v="${v}" aria-pressed="${ui.period === v}">${l}</button>`)}</div>
      ${ui.period !== 'todo' && html`<div class="stepper"><button data-do="shift" data-n="-1" aria-label="Periodo anterior">‹</button><button data-do="shift" data-n="0">Actual</button><button data-do="shift" data-n="1" aria-label="Periodo siguiente">›</button></div>`}<button class="btn" data-do="print-page">Imprimir reporte</button></div></div>
      <section class="panel sales"><div><p class="big">${money(r.total)}</p><p class="muted">${plural(r.receipts.length, 'paquete vendido', 'paquetes vendidos')}, ${plural(r.attendance, 'asistencia')}${r.saved ? `, ${money(r.saved)} en descuentos` : ''}</p>
        <div class="split-bar" aria-hidden="true"><i style="width:${pct(r.cash)}%"></i></div><p class="pay"><span><i class="k cash"></i>Efectivo <b>${money(r.cash)}</b></span><span><i class="k"></i>Transferencia <b>${money(r.transfer)}</b></span></p></div>
        ${days.length > 0 && html`<div class="bars" role="img" aria-label="Ventas por día. Día más alto: ${money(max === 1 ? 0 : max)}">${days.map(([d, v]) => html`<span title="${date(d, { day: 'numeric', month: 'short' })}: ${money(v)}"><i style="height:${v ? Math.max(4, v / max * 100) : 0}%"></i><small>${days.length > 7 ? (d.getDate() % 5 === 1 ? d.getDate() : '') : L.dayName(d) || 'Dom'}</small></span>`)}</div>`}</section>
      ${(r.packages.length > 0 || r.top.length > 0) && html`<div class="two"><section class="panel"><h2>Por paquete</h2><ul class="lines">${r.packages.map(p => html`<li><div><span>${p.name}<small>${plural(p.count, 'venta')}</small></span><b>${money(p.amount)}</b></div></li>`)}</ul></section>
      <section class="panel"><h2>Más asistencias</h2>${r.top.length ? html`<ul class="lines">${r.top.map(s => html`<li><div><span>${s.name}</span><b>${plural(s.count, 'clase')}</b></div></li>`)}</ul>` : html`<p class="muted">Sin asistencias en este periodo.</p>`}</section></div>`}
      <h2 class="table-title">Recibos</h2>${r.receipts.length ? html`<table class="receipts"><thead><tr><th>Fecha</th><th>Estudiante</th><th>Paquete</th><th>Pago</th><th>Folio</th><th class="num">Monto</th></tr></thead><tbody>${r.receipts.slice(0, ui.limit).map(x => html`<tr>
        <td>${date(x.date, { day: 'numeric', month: 'short' })}</td><td><button class="rowlink" data-do="receipt" data-id="${x.id}">${x.studentName}</button></td><td>${x.pkgLabel}</td><td>${x.payMethod === 'transferencia' ? 'Transferencia' : 'Efectivo'}</td><td>${x.folio}</td><td class="num"><b>${money(x.amount)}</b></td></tr>`)}</tbody></table>
        ${r.receipts.length > ui.limit && html`<button class="btn" data-do="more">Mostrar más recibos</button>`}` : html`<p class="empty">No hay recibos en este periodo. Se crean al vender un paquete.</p>`}`;
  },
  paquetes() {
    return html`<div class="page-head"><div><h1>Paquetes</h1><p>Precios y promociones que ofreces al vender</p></div><button class="btn primary" data-do="package">Nuevo paquete</button></div>
      ${D.packages.length ? html`<ul class="rows">${D.packages.map(p => { const c = L.calcPromo(p), n = p.classes + c.extra; return html`<li><button class="row ${p.active ? '' : 'off'}" data-do="package" data-id="${p.id}"><i class="swatch" style="background:${/^#[0-9a-f]{3,8}$/i.test(p.color) ? p.color : '#999'}"></i>
        <span class="grow"><b>${p.name}</b><small>${plural(n, 'clase')}, ${money(Math.round(c.price / n))} por clase</small></span>${!p.active && html`<span class="tag">Inactivo</span>`}${c.label && html`<span class="tag promo">${c.label}</span>`}
        <span class="price">${c.price !== p.price && html`<s>${money(p.price)}</s> `}<b>${money(c.price)}</b></span></button></li>`; })}</ul>` : html`<p class="empty">Crea tu primer paquete para empezar a vender.</p>`}`;
  },
};
const norm = s => (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const expired = s => s.packages.some(p => p.remaining > 0 && L.expiresAt(p) < new Date());
function studentList() {
  const q = norm(ui.q.trim()), digits = q.replace(/\D/g, '');
  const l = D.students.filter(s => (!q || norm(s.name).includes(q) || (digits && (s.phone || '').replace(/\D/g, '').includes(digits)))
    && (ui.filter === 'todas' || (ui.filter === 'pocas' ? L.remaining(s) <= 1 : expired(s)))).sort((a, b) => a.name.localeCompare(b.name, 'es'));
  if (!l.length) return html`<p class="empty">${D.students.length ? 'Ninguna estudiante coincide con la búsqueda.' : 'Registra a tu primera estudiante para venderle un paquete.'}</p>`;
  return html`<ul class="rows">${l.map(s => html`<li class="with-action"><button class="row" data-do="student" data-id="${s.id}"><span class="grow"><b>${s.name}</b><small>${s.phone || 'Sin teléfono'}</small>${expired(s) && html`<small class="late">Tiene un paquete vencido</small>`}</span>${left(s)}</button><button class="btn" data-do="sell" data-id="${s.id}" aria-label="Vender paquete a ${s.name}">Vender</button></li>`)}</ul>`;
}
function range() {
  const d = ui.at, long = { day: 'numeric', month: 'long', year: 'numeric' };
  if (ui.period === 'dia') return [L.dayKey(d), L.dayKey(d), cap(date(d, { weekday: 'long', ...long }))];
  if (ui.period === 'semana') { const a = L.monday(d), b = L.addDays(a, 6); return [L.dayKey(a), L.dayKey(b), `Del ${date(a, { day: 'numeric', month: 'long' })} al ${date(b, long)}`]; }
  if (ui.period === 'mes') return [L.dayKey(new Date(d.getFullYear(), d.getMonth(), 1)), L.dayKey(new Date(d.getFullYear(), d.getMonth() + 1, 0)), cap(date(d, { month: 'long', year: 'numeric' }))];
  return ['0000', '9999', 'Todo el historial'];
}
function render() {
  if (!D) return;
  const nav = where => html`<nav class="${where}" aria-label="Secciones">${TABS.map(([id, l, d]) => html`<button data-do="tab" data-tab="${id}" ${ui.tab === id ? new Safe('aria-current="page"') : ''}>${icon(d)}<span>${l}</span></button>`)}</nav>`;
  const q = document.activeElement?.id === 'q' ? document.activeElement.selectionStart : null;
  $('#app').innerHTML = out(html`<header class="side"><div class="brand"><img src="${ICON}" alt="" width="44" height="44"><b>Anahata</b></div>${nav('main-nav')}
    <div class="side-foot"><span id="status" role="status"></span><button class="settings" data-do="settings" aria-label="Ajustes y copia de seguridad">${icon(GEAR)}<span>Ajustes</span></button></div></header><main>${views[ui.tab]()}</main>${nav('tab-bar')}`);
  if (q != null) { $('#q').focus(); $('#q').setSelectionRange(q, q); }
  status();
}
const ICON = document.querySelector('link[rel="apple-touch-icon"]').href;

// ── Diálogos de cada tema ──────────────────────────────────────────
function classDialog(key) {
  const i = key.indexOf('_'), dk = key.slice(0, i), sid = key.slice(i + 1);
  const draw = () => {
    const slot = D.slots.find(s => s.id === sid), day = L.fromKey(dk), type = D.schedule[L.dayName(day)]?.[sid], a = D.appointments[key] || [];
    const free = D.students.filter(s => !a.some(x => x.studentId === s.id)).sort((x, y) => x.name.localeCompare(y.name, 'es'));
    openDialog(html`${head(`${TYPE[type] || 'Clase'}, ${slot?.time || ''}`, `${cap(date(day, { weekday: 'long', day: 'numeric', month: 'long' }))}. ${countText(a)}.`)}
      ${a.length ? html`<ul class="attendees">${a.map(x => html`<li class="${x.confirmed ? 'in' : ''}"><span class="grow"><b>${x.studentName}</b><small>${x.confirmed ? 'Asistencia confirmada' : (s => s ? `${plural(L.remaining(s), 'clase')} disponible${L.remaining(s) === 1 ? '' : 's'}` : 'Estudiante eliminada')(D.students.find(s => s.id === x.studentId))}</small></span>
        ${x.confirmed ? html`<button class="btn" data-do="undo" data-key="${key}" data-id="${x.id}">Deshacer</button>` : L.remaining(D.students.find(s => s.id === x.studentId) || { packages: [] }) === 0 && D.students.some(s => s.id === x.studentId) ? html`<button class="btn" data-do="sell" data-id="${x.studentId}">Vender paquete</button>` : html`<button class="btn primary" data-do="checkin" data-key="${key}" data-id="${x.id}">Confirmar</button>`}
        <button class="icon" data-do="unbook" data-key="${key}" data-id="${x.id}" aria-label="Quitar a ${x.studentName} de la clase">✕</button></li>`)}</ul>` : html`<p class="empty">Nadie ha reservado esta clase.</p>`}
      ${a.length < L.MAX_CUPO && free.length > 0 && html`<form class="add"><label class="field">Agendar estudiante<select name="s" required><option value="">Elige una estudiante</option>${free.map(s => html`<option value="${s.id}">${s.name} (${L.remaining(s)})</option>`)}</select></label><button class="btn primary">Agendar</button></form>`}`,
      { refresh: draw, onSubmit: async f => { await save(L.book(key, f.get('s')), 'Estudiante agendada'); return false; } });
  };
  draw();
}
function studentDialog(id) {
  const draw = () => {
    const s = D.students.find(x => x.id === id); if (!s) return closeDialog();
    openDialog(html`${head(s.name, [s.phone, s.email].filter(Boolean).join(', ') || 'Sin datos de contacto')}
      <div class="tools"><button class="btn primary" data-do="sell" data-id="${id}">Vender paquete</button><button class="btn" data-do="student-edit" data-id="${id}">Editar datos</button></div>
      <h3>Paquetes</h3>${s.packages.length ? html`<ul class="pkgs">${[...s.packages].reverse().map(p => { const e = L.expiresAt(p), late = p.remaining > 0 && e < new Date();
        return html`<li><span class="grow"><b>${p.label}</b><small>Comprado el ${date(p.purchasedAt, { day: 'numeric', month: 'long' })}. ${p.remaining ? `${late ? 'Venció' : 'Vence'} el ${date(e, { day: 'numeric', month: 'long' })}.` : 'Terminado.'}</small><span class="meter"><i style="width:${p.remaining / p.total * 100}%"></i></span></span><span class="left ${late ? 'low' : ''}"><b>${p.remaining}</b> de ${p.total}</span><button class="icon" data-do="drop-package" data-id="${id}" data-pid="${p.id}" aria-label="Eliminar paquete ${p.label}">✕</button></li>`; })}</ul>` : html`<p class="muted">Aún no ha comprado paquetes.</p>`}
      <h3>Vista de estudiante</h3>${s.email ? html`<p class="muted">Puede entrar con la cuenta de Google ${s.email}.</p><button class="btn" data-do="share">Copiar enlace de acceso</button>` : html`<p class="muted">Agrega su correo de Google en Editar datos para que pueda entrar y reservar.</p>`}
      <footer class="dlg-foot"><button class="btn danger-text" data-do="student-delete" data-id="${id}">Eliminar estudiante</button></footer>`, { refresh: draw });
  };
  draw();
}
function studentForm(id) {
  const s = D.students.find(x => x.id === id) || {};
  openDialog(html`<form>${head(id ? 'Editar datos' : 'Nueva estudiante')}${field('Nombre completo', 'name', s.name, 'required autofocus autocomplete="off"')}${field('Teléfono', 'phone', s.phone, 'type="tel" autocomplete="off"')}${field('Correo electrónico', 'email', s.email, 'type="email" autocomplete="off"')}${foot(id ? 'Guardar datos' : 'Registrar estudiante')}</form>`,
    { onSubmit: f => save(L.saveStudent(id, Object.fromEntries(['name', 'phone', 'email'].map(k => [k, f.get(k).trim()]))), id ? 'Datos guardados' : 'Estudiante registrada') });
}
function sellForm(id) {
  const s = D.students.find(x => x.id === id), list = D.packages.filter(p => p.active);
  if (!list.length) return toast('No hay paquetes activos. Crea o activa uno en Paquetes.', true);
  openDialog(html`<form>${head('Vender paquete', s.name)}<fieldset><legend>Paquete</legend>${radios('pkg', list.length === 1 ? list[0].id : '', list.map(p => { const c = L.calcPromo(p); return [p.id, `${p.name}, ${money(c.price)}`, `${plural(p.classes + c.extra, 'clase')}${c.label ? `. Promoción: ${c.label}` : ''}`]; }))}</fieldset>
    <fieldset><legend>Forma de pago</legend>${radios('pay', '', [['efectivo', 'Efectivo'], ['transferencia', 'Transferencia']])}</fieldset>${foot('Registrar venta')}</form>`,
    { onSubmit: async f => { const o = {}; if (!await save(L.sellPackage(id, f.get('pkg'), f.get('pay'), new Date(), o), 'Venta registrada')) return false;
      const r = o.receipt; sold = r; openDialog(html`${head('Venta registrada', `Folio ${r.folio}`)}<p class="big">${money(r.amount)}</p><p>${r.studentName} compró ${r.pkgLabel}.</p><footer class="dlg-foot"><span class="grow"></span><button class="btn" data-do="close">Cerrar</button><button class="btn primary" data-do="print" data-id="${r.id}">Imprimir recibo</button></footer>`); return false; } });
}
let sold = null;
function packageForm(id) {
  const p = D.packages.find(x => x.id === id) || { classes: 8, price: 600, color: L.PKG_COLORS[0], active: true }, promo = p.promo?.active ? p.promo.type : '';
  openDialog(html`<form>${head(id ? 'Editar paquete' : 'Nuevo paquete')}${field('Nombre', 'name', p.name, 'required autocomplete="off"')}
    <div class="pair">${field('Número de clases', 'classes', p.classes, 'type="number" inputmode="numeric" min="1" required')}${field('Precio en pesos', 'price', p.price, 'type="number" inputmode="decimal" min="0" step="any" required')}</div>
    <fieldset><legend>Color</legend><div class="colors">${[...new Set([p.color, ...L.PKG_COLORS])].map((c, i) => html`<label><input type="radio" name="color" value="${c}" ${c === p.color ? new Safe('checked') : ''} aria-label="Color ${i + 1}"><i style="background:${c}"></i></label>`)}</div></fieldset>
    <div class="pair"><label class="field">Promoción<select name="promo">${[['', 'Sin promoción'], ['2x1', '2×1'], ['pct', 'Descuento en %'], ['fijo', 'Precio especial'], ['gratis', 'Clases gratis']].map(([v, l]) => html`<option value="${v}" ${v === promo ? new Safe('selected') : ''}>${l}</option>`)}</select></label>
    ${field('Valor', 'value', p.promo?.value ?? '', 'type="number" inputmode="decimal" min="0" step="any"')}</div>
    <label class="check"><input type="checkbox" name="active" ${p.active ? new Safe('checked') : ''}> Disponible para vender</label>
    ${foot(id ? 'Guardar paquete' : 'Crear paquete', id && html`<button type="button" class="btn danger-text" data-do="package-delete" data-id="${id}">Eliminar</button>`)}</form>`,
    { onSubmit: f => save(L.savePackage({ id: id || L.uid(), name: f.get('name').trim(), classes: Math.round(+f.get('classes')), price: +f.get('price'), color: f.get('color'), active: f.has('active'),
      promo: f.get('promo') ? { type: f.get('promo'), value: +f.get('value') || 0, active: true } : p.promo ? { ...p.promo, active: false } : null }), id ? 'Paquete guardado' : 'Paquete creado') });
  const sel = $('#dialog [name=promo]'), val = $('#dialog [name=value]').closest('label'), names = { pct: 'Descuento (%)', fijo: 'Precio especial', gratis: 'Clases gratis' };
  const sync = () => { val.hidden = !names[sel.value]; val.firstChild.textContent = names[sel.value] || ''; }; sel.onchange = sync; sync();
}
function receiptForm(id) {
  const r = D.receipts.find(x => x.id === id); if (!r) return;
  const k = L.dayKey(r.date);
  openDialog(html`<form>${head('Recibo', r.folio)}<div class="tools"><button type="button" class="btn" data-do="print" data-id="${id}">Imprimir recibo</button></div>${field('Estudiante', 'studentName', r.studentName, 'required')}${field('Paquete', 'pkgLabel', r.pkgLabel, 'required')}
    <div class="pair">${field('Clases', 'classes', r.classes, 'type="number" min="1" required')}${field('Monto en pesos', 'amount', r.amount, 'type="number" min="0" step="any" required')}</div>
    <div class="pair">${field('Fecha', 'date', k, 'type="date" required')}<label class="field">Forma de pago<select name="payMethod"><option value="efectivo">Efectivo</option><option value="transferencia" ${r.payMethod === 'transferencia' ? new Safe('selected') : ''}>Transferencia</option></select></label></div>
    <p class="muted">Editar el recibo no cambia las clases de la estudiante.</p>${foot('Guardar recibo', html`<button type="button" class="btn danger-text" data-do="receipt-delete" data-id="${id}">Eliminar</button>`)}</form>`,
    { onSubmit: f => save(L.updateReceipt(id, { studentName: f.get('studentName').trim(), pkgLabel: f.get('pkgLabel').trim(), classes: +f.get('classes'), amount: +f.get('amount'), payMethod: f.get('payMethod'), date: f.get('date') === k ? r.date : L.fromKey(f.get('date')).toISOString() }), 'Recibo guardado') });
}
function scheduleForm() {
  const slots = structuredClone(D.slots), plan = structuredClone(D.schedule);
  const p2 = t => t?.padStart(5, '0'), short = t => t.replace(/^0/, '');
  const read = () => { document.querySelectorAll('#dialog [data-slot]').forEach(tr => { const s = slots.find(x => x.id === tr.dataset.slot), [a, b] = tr.querySelectorAll('input'); s.time = `${short(a.value)}–${short(b.value)}`;
    tr.querySelectorAll('select').forEach(x => { (plan[x.dataset.day] ||= {})[s.id] = x.value; }); }); };
  const draw = () => {
    openDialog(html`<form>${head('Editar horario', 'Elige qué clase hay en cada hora')}<div class="scroll"><table class="sched"><thead><tr><th>Empieza y termina</th>${L.DAYS.map(d => html`<th>${d}</th>`)}<th></th></tr></thead><tbody>${slots.map(s => { const [a, b] = s.time.split(/[–-]/);
      return html`<tr data-slot="${s.id}"><td><input type="time" value="${p2(a)}" aria-label="Empieza" required><input type="time" value="${p2(b)}" aria-label="Termina" required></td>${L.DAYS.map(d => { const v = plan[d]?.[s.id] || ''; return html`<td><select data-day="${d}" aria-label="${d}, ${s.time}">${[['', 'Libre'], ['yoga', 'Yoga'], ['pole', 'Pole']].map(([x, l]) => html`<option value="${x}" ${x === v ? new Safe('selected') : ''}>${l}</option>`)}</select></td>`; })}<td><button type="button" class="icon" data-slot-del="${s.id}" aria-label="Quitar ${s.time}">✕</button></td></tr>`; })}</tbody></table></div>
      ${foot('Guardar horario', html`<button type="button" class="btn" data-slot-add>Agregar hora</button>`)}</form>`, { onSubmit: () => { read(); return save(L.saveSchedule(slots, plan), 'Horario guardado'); } });
    $('#dialog').classList.add('wide');
    $('#dialog [data-slot-add]').onclick = () => { read(); slots.push({ id: 's' + L.uid(), time: '12:00–13:00' }); draw(); };
    document.querySelectorAll('[data-slot-del]').forEach(b => { b.onclick = async () => {
      const id = b.dataset.slotDel, tk = L.dayKey(new Date()), n = Object.entries(D.appointments).filter(([k, l]) => k.endsWith('_' + id) && k >= tk && l.length).reduce((a, [, l]) => a + l.length, 0);
      if (n && !await ask('¿Quitar esta hora?', `Hay ${plural(n, 'reserva')} de hoy en adelante a esta hora. Dejarán de verse en el calendario.`, 'Quitar hora')) return;
      read(); slots.splice(slots.findIndex(s => s.id === id), 1); draw(); }; });
  };
  draw();
}
function settings() {
  openDialog(html`${head('Ajustes')}<section class="setting"><h3>Copia de seguridad</h3><p>Descarga un archivo con estudiantes, paquetes, citas y recibos. Contiene datos personales: guárdalo en un lugar privado.</p><div class="tools"><button class="btn primary" data-do="backup">Descargar copia</button><button class="btn" data-do="restore">Restaurar una copia</button></div></section>
    <section class="setting"><h3>Horario de clases</h3><p>Cambia las horas y el tipo de clase de cada día.</p><button class="btn" data-do="schedule">Editar horario</button></section>
    ${installEvent && html`<section class="setting"><h3>Instalar</h3><p>Abre Anahata como una app en este dispositivo.</p><button class="btn" data-do="install">Instalar app</button></section>`}
    <section class="setting"><h3>Borrar historial</h3><p>Elimina todos los recibos, asistencias y citas. Las estudiantes y sus paquetes se conservan. Antes se descarga una copia.</p><button class="btn danger-text" data-do="clear">Borrar historial</button></section>
    ${store.signOut && html`<section class="setting"><h3>Sesión</h3><p>${store.account}. Al salir se borran los datos guardados en este dispositivo.</p><button class="btn" data-do="signout">Cerrar sesión</button></section>`}`);
}
function download() {
  const a = document.createElement('a'), n = new Date();
  a.href = URL.createObjectURL(new Blob([JSON.stringify(L.makeBackup(D), null, 1)], { type: 'application/json' }));
  a.download = `anahata-copia-${L.dayKey(n)}-${String(n.getHours()).padStart(2, '0')}${String(n.getMinutes()).padStart(2, '0')}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
const fresh = () => { if (!cached && online) return true; toast('Conéctate a internet para usar los datos más recientes.', true); return false; };

// ── Acciones ───────────────────────────────────────────────────────
let installEvent = null;
const go = p => { Object.assign(ui, p); render(); };
const actions = {
  close: closeDialog,
  tab: d => { go({ tab: d.tab, limit: 50 }); scrollTo(0, 0); },
  settings, schedule: scheduleForm, class: d => classDialog(d.key),
  old: () => { ui.old = !ui.old; },
  week: d => go({ week: +d.n ? L.addDays(ui.week, +d.n) : L.monday(new Date()), day: null }), day: d => go({ day: d.day }),
  filter: d => go({ filter: d.v }), low: () => go({ tab: 'estudiantes', filter: 'pocas', q: '' }),
  period: d => go({ period: d.v, limit: 50 }), more: () => go({ limit: ui.limit + 100 }), 'print-page': () => print(),
  shift: d => { const n = +d.n; go({ limit: 50, at: !n ? new Date() : ui.period === 'mes' ? new Date(ui.at.getFullYear(), ui.at.getMonth() + n, 1, 12) : L.addDays(ui.at, n * (ui.period === 'semana' ? 7 : 1)) }); },
  student: d => studentDialog(d.id), 'student-new': () => studentForm(), 'student-edit': d => studentForm(d.id), sell: d => sellForm(d.id),
  'student-delete': async d => { const s = D.students.find(x => x.id === d.id); if (await ask(`¿Eliminar a ${s.name}?`, `Se perderán sus datos y ${plural(L.remaining(s), 'clase')} sin usar. Sus recibos se conservan.`, 'Eliminar estudiante') && await save(L.deleteStudent(d.id), 'Estudiante eliminada')) closeDialog(); },
  'drop-package': async d => { if (await ask('¿Eliminar este paquete?', 'La estudiante perderá las clases que le quedan. El recibo se conserva.', 'Eliminar paquete')) save(L.deleteStudentPackage(d.id, d.pid), 'Paquete eliminado'); },
  package: d => packageForm(d.id),
  'package-delete': async d => { if (await ask('¿Eliminar este paquete?', 'Ya no podrás venderlo. Las estudiantes que lo compraron conservan sus clases.', 'Eliminar paquete') && await save(L.deletePackage(d.id), 'Paquete eliminado')) closeDialog(); },
  receipt: d => receiptForm(d.id),
  'receipt-delete': async d => { if (await ask('¿Eliminar este recibo?', 'Dejará de contar en tus ventas. Las clases de la estudiante no cambian.', 'Eliminar recibo') && await save(L.deleteReceipt(d.id), 'Recibo eliminado')) closeDialog(); },
  print: d => { const r = D.receipts.find(x => x.id === d.id) || sold; if (!printReceipt(r)) toast('El navegador bloqueó la ventana. Permite las ventanas emergentes e inténtalo de nuevo.', true); },
  checkin: d => save(L.checkIn(d.key, d.id), 'Asistencia confirmada'), undo: d => save(L.undoCheckIn(d.key, d.id), 'Asistencia deshecha y clase devuelta'),
  unbook: async d => { const a = (D.appointments[d.key] || []).find(x => x.id === d.id); if (a && await ask(`¿Quitar a ${a.studentName}?`, a.confirmed ? 'Se borrará su asistencia y se le devolverá la clase.' : 'Su lugar quedará libre.', 'Quitar de la clase')) save(L.undoCheckIn(d.key, d.id, true), 'Lugar liberado'); },
  backup: () => { if (fresh()) { download(); toast('Copia descargada'); } },
  restore: () => { if (!fresh()) return; const i = document.createElement('input'); i.type = 'file'; i.accept = '.json,application/json'; i.onchange = async () => { try {
    const b = L.readBackup(await i.files[0].text()), n = b.data;
    if (!await ask('¿Reemplazar todos los datos?', `La copia es del ${date(b.createdAt, { day: 'numeric', month: 'long', year: 'numeric' })} y tiene ${plural(n.students.length, 'estudiante')} y ${plural(n.receipts.length, 'recibo')}. Ahora hay ${D.students.length} y ${D.receipts.length}. Antes se descargará una copia de lo actual.`, 'Reemplazar datos', 'RESTAURAR')) return;
    download(); if (await save(() => n, 'Copia restaurada')) closeDialog(); } catch (e) { toast(e instanceof UserError ? e.message : 'No se pudo leer el archivo.', true); } }; i.click(); },
  clear: async () => { if (fresh() && await ask('¿Borrar todo el historial?', `Se eliminarán ${plural(D.receipts.length, 'recibo')} y todas las citas y asistencias. Esta acción no se puede deshacer desde la app, salvo restaurando la copia.`, 'Borrar historial', 'BORRAR')) { download(); if (await save(L.clearHistory(), 'Historial borrado')) closeDialog(); } },
  share: async () => { const u = new URL('estudiante/', document.baseURI).href; try { await navigator.clipboard.writeText(u); toast('Enlace copiado'); } catch { toast(u); } },
  signout: () => store.signOut(),
  install: async () => { await installEvent.prompt(); installEvent = null; closeDialog(); },
};

export function start(s) {
  store = s;
  document.addEventListener('click', e => { const b = e.target.closest('[data-do]'); if (b) { $('#dialog').classList.toggle('wide', b.dataset.do === 'schedule'); actions[b.dataset.do]?.({ ...b.dataset }); } });
  document.addEventListener('input', e => { if (e.target.id === 'q') { ui.q = e.target.value; $('#list').innerHTML = out(studentList()); } });
  for (const t of ['online', 'offline']) addEventListener(t, () => { online = navigator.onLine; status(); });
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvent = e; });
  $('#dialog').addEventListener('close', () => { live = null; });
  // Al volver a la app otro día, "Hoy" debe mostrar el día correcto.
  let day = L.dayKey(new Date()); document.addEventListener('visibilitychange', () => { const k = L.dayKey(new Date()); if (!document.hidden && k !== day) { day = k; ui.at = new Date(); render(); } });
  const splash = (m, out_) => { $('#app').innerHTML = out(html`<div class="splash"><img src="${ICON}" alt="" width="96" height="96"><p role="status">${m}</p>${out_ && store.signOut && html`<button class="btn" data-do="signout">Usar otra cuenta</button>`}</div>`); };
  splash('Cargando los datos del estudio…');
  store.subscribe((data, meta) => {
    cached = meta.cached;
    if (!data) return splash('No hay conexión y este dispositivo aún no tiene datos guardados. Conéctate a internet para empezar.');
    const changed = JSON.stringify(data) !== JSON.stringify(D); D = data;
    if (changed || !$('main')) { render(); if (live && $('#dialog').open) live(); } else status();
  }, e => { console.error(e); splash(e.code === 'permission-denied' ? `La cuenta ${store.account || ''} no tiene acceso a la gestión del estudio.` : 'No se pudieron cargar los datos. Vuelve a abrir la app para intentarlo de nuevo.', e.code === 'permission-denied'); });
}
