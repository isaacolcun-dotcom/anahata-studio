// Ayudas de presentación compartidas por la vista del estudio y la de estudiante.
// ── HTML seguro: todo valor insertado se escapa salvo lo creado con html`` ──
export class Safe { constructor(s) { this.s = s; } }
export const esc = v => String(v).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
export const out = v => v instanceof Safe ? v.s : Array.isArray(v) ? v.map(out).join('') : v == null || v === false ? '' : esc(v);
export const html = (p, ...v) => new Safe(p.reduce((a, s, i) => a + s + (i < v.length ? out(v[i]) : ''), ''));
export const $ = (s, r = document) => r.querySelector(s);

export const money = v => `$${Number(v).toLocaleString('es-MX')}`;
export const date = (d, o) => new Date(d).toLocaleDateString('es-MX', o);
export const cap = s => s[0].toUpperCase() + s.slice(1);
export const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
export const TYPE = { yoga: 'Yoga', pole: 'Pole' };
export const icon = d => html`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
