// Vista de estudiante: reservar, cancelar y consultar sus clases y recibos.
import { $, Safe, TYPE, cap, date, html, icon, money, out, plural } from './html.js';
import { printReceipt } from './receipt.js';

const TABS = [['reservar', 'Reservar', 'M4 9h16M8 3v4m8-4v4M4 5h16v15H4Z'], ['clases', 'Mis clases', 'M12 7v5l3 2M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z'], ['recibos', 'Recibos', 'M6 3h12v18l-3-2-3 2-3-2-3 2ZM9 8h6m-6 4h6']];
const day = k => new Date(`${k}T12:00:00`);
const longDay = k => cap(date(day(k), { weekday: 'long', day: 'numeric', month: 'long' }));
const split = t => t.split(/[–-]/);
const ui = { tab: 'reservar', dk: null };
let api, V = null, busy = null, timer;

function toast(text, bad) {
  const t = $('#toast'); t.textContent = text; t.className = bad ? 'show bad' : 'show';
  clearTimeout(timer); timer = setTimeout(() => { t.className = ''; }, bad ? 7000 : 3500);
}
const places = c => html`<span class="spots" aria-hidden="true">${Array.from({ length: V.capacity }, (_, i) => html`<i class="${i < c.taken ? c.mine && i === 0 ? 'in' : 'taken' : ''}"></i>`)}</span>`;
function classRow(c) {
  const [a, b] = split(c.time), full = c.taken >= V.capacity, left = V.capacity - c.taken, kind = TYPE[c.type] || c.type;
  return html`<li class="class-row student ${c.type} ${c.mine ? 'now' : ''}"><span class="when"><b>${a}</b><small>${b && `a ${b}`}</small></span><span class="kind">${kind}<small>${c.mine ? 'Tu lugar está reservado' : full ? 'Clase llena' : left === 1 ? 'Queda 1 lugar' : `Quedan ${left} lugares`}</small></span>${places(c)}
    ${c.mine ? html`<button class="btn" data-do="tab" data-tab="clases">Ver reserva</button>` : full ? html`<span class="muted">Llena</span>` : html`<button class="btn primary" data-do="reservar" data-key="${c.key}" aria-label="Reservar ${kind} a las ${a}" ${busy || !V.available ? new Safe('disabled') : ''}>${busy === c.key ? 'Reservando…' : 'Reservar'}</button>`}</li>`;
}
const balance = () => html`<section class="balance"><p><b class="big">${V.available}</b> ${V.available === 1 ? 'clase' : 'clases'} por reservar</p><p>${V.available ? (() => { const p = V.packages.filter(x => x.remaining).at(-1); if (!p) return ''; const late = new Date(p.expiresAt) < new Date(); return `Tu paquete ${late ? 'venció' : 'vence'} el ${date(p.expiresAt, { day: 'numeric', month: 'long' })}.`; })() : V.remaining ? 'Ya reservaste todas las clases que te quedan.' : 'Pide un paquete en el estudio para volver a reservar.'}</p></section>`;

const views = {
  reservar() {
    const days = V.days.filter(d => d.classes.length), sel = days.find(d => d.dk === ui.dk) || days[0];
    return html`<div class="page-head"><h1>Hola, ${V.name.split(' ')[0]}</h1></div>${balance()}
      ${sel ? html`<div class="day-strip scroll-days">${days.map(d => html`<button data-do="day" data-dk="${d.dk}" aria-pressed="${d === sel}">${cap(date(day(d.dk), { weekday: 'short' }).replace('.', ''))}<b>${day(d.dk).getDate()}</b>${d.classes.some(c => c.mine) && html`<span class="sr">, tienes reserva</span><em></em>`}</button>`)}</div>
      <h2>${longDay(sel.dk)}</h2><ul class="classes">${sel.classes.map(classRow)}</ul>` : html`<p class="empty">No hay clases programadas en los próximos días.</p>`}`;
  },
  clases() {
    const now = new Date();
    return html`<div class="page-head"><h1>Mis clases</h1></div><h2>Próximas reservas</h2>
      ${V.bookings.length ? html`<ul class="rows gap-top">${V.bookings.map(b => html`<li class="with-action"><div class="row"><span class="grow"><b>${TYPE[b.type] || 'Clase'}, ${split(b.time)[0]}</b><small>${longDay(b.dk)}</small></span></div>${b.confirmed ? html`<span class="tag">Confirmada</span>` : now < new Date(b.cancelUntil) ? html`<button class="btn" data-do="cancelar" data-key="${b.key}" ${busy ? new Safe('disabled') : ''}>${busy === b.key ? 'Cancelando…' : 'Cancelar'}</button>` : html`<small class="late">Ya no se puede cancelar</small>`}</li>`)}</ul>
        <p class="muted note">Puedes cancelar hasta ${V.cancelHours} horas antes de la clase.</p>` : html`<p class="empty">No tienes reservas. <button class="rowlink" data-do="tab" data-tab="reservar">Reservar una clase</button></p>`}
      <h2 class="table-title">Mis paquetes</h2>${V.packages.length ? html`<section class="panel"><ul class="pkgs">${V.packages.map(p => html`<li><span class="grow"><b>${p.label}</b><small>${p.remaining ? `${new Date(p.expiresAt) < now ? 'Venció' : 'Vence'} el ${date(p.expiresAt, { day: 'numeric', month: 'long' })}` : 'Terminado'}</small><span class="meter"><i style="width:${p.remaining / p.total * 100}%"></i></span></span><span class="left"><b>${p.remaining}</b> de ${p.total}</span></li>`)}</ul></section>` : html`<p class="empty">Aún no tienes paquetes.</p>`}`;
  },
  recibos() {
    return html`<div class="page-head"><h1>Recibos</h1></div>${V.receipts.length ? html`<ul class="rows">${V.receipts.map((r, i) => html`<li class="with-action"><div class="row"><span class="grow"><b>${r.pkgLabel}</b><small>${date(r.date, { day: 'numeric', month: 'long', year: 'numeric' })}, folio ${r.folio}</small></span><span class="price"><b>${money(r.amount)}</b></span></div><button class="btn" data-do="print" data-i="${i}" aria-label="Imprimir recibo ${r.folio}">Imprimir</button></li>`)}</ul>` : html`<p class="empty">Tus recibos aparecerán aquí cuando compres un paquete.</p>`}`;
  },
};
function render() {
  const nav = c => html`<nav class="${c}" aria-label="Secciones">${TABS.map(([id, l, d]) => html`<button data-do="tab" data-tab="${id}" ${ui.tab === id ? new Safe('aria-current="page"') : ''}>${icon(d)}<span>${l}</span></button>`)}</nav>`;
  const x = $('.scroll-days')?.scrollLeft || 0;
  $('#app').innerHTML = out(html`<header class="side"><div class="brand"><img src="${$('link[rel="apple-touch-icon"]').href}" alt="" width="44" height="44"><b>Anahata</b></div>${nav('main-nav')}<div class="side-foot"><button class="settings" data-do="salir" aria-label="Cerrar sesión">${icon('M10 4H5v16h5m4-12 4 4-4 4m4-4H9')}<span>Cerrar sesión</span></button></div></header><main class="narrow">${views[ui.tab]()}</main>${nav('tab-bar three')}`);
  if ($('.scroll-days')) $('.scroll-days').scrollLeft = x;
}
const message = (text, action, label) => { $('#app').innerHTML = out(html`<div class="splash"><img src="${$('link[rel="apple-touch-icon"]').href}" alt="" width="96" height="96"><p role="status">${text}</p>${action && html`<button class="btn" data-do="${action}">${label}</button>`}</div>`); };
async function load(quiet) {
  if (!quiet) message('Cargando tus clases…');
  try { V = await api.load(); render(); }
  catch (e) {
    if (quiet && V) return;
    if (e.code === 'sin-registro') message(`${e.message} Pide al estudio que lo agregue a tus datos, o entra con otro.`, 'salir', 'Usar otra cuenta');
    else message(e.message, e.code === 'sesion' ? 'salir' : 'reload', e.code === 'sesion' ? 'Volver a entrar' : 'Intentar de nuevo');
  }
}
async function act(action, key, done) {
  if (busy) return;
  busy = key; render();
  try { V = await api.act(action, key); busy = null; render(); toast(done); }
  catch (e) { busy = null; toast(e.message, true); await load(true); render(); }
}
const actions = {
  tab: d => { ui.tab = d.tab; render(); scrollTo(0, 0); }, day: d => { ui.dk = d.dk; render(); }, reload: () => load(), salir: () => api.signOut(),
  reservar: d => act('reservar', d.key, 'Clase reservada'),
  print: d => { if (!printReceipt(V.receipts[d.i])) toast('Permite las ventanas emergentes para imprimir el recibo.', true); },
  cancelar: d => {
    const b = V.bookings.find(x => x.key === d.key), c = $('#confirm');
    c.innerHTML = out(html`<form method="dialog"><h2>¿Cancelar esta clase?</h2><p>${TYPE[b.type] || 'Clase'}, ${longDay(b.dk)} a las ${split(b.time)[0]}. Tu lugar quedará libre para otra persona.</p><footer class="dlg-foot"><span class="grow"></span><button class="btn" value="no">Conservar</button><button class="btn danger" value="yes">Cancelar clase</button></footer></form>`);
    c.returnValue = 'no'; c.onclose = () => { if (c.returnValue === 'yes') act('cancelar', d.key, 'Reserva cancelada'); }; c.showModal();
  },
};
export function startStudent(a) {
  api = a;
  document.addEventListener('click', e => { const b = e.target.closest('[data-do]'); if (b) actions[b.dataset.do]?.({ ...b.dataset }); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && V && !busy && !$('#confirm').open) load(true); });
  load();
}
