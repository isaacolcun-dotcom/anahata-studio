import { VIGENCIA_DIAS } from './logic.js';
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const money = v => `$${Number(v).toLocaleString('es-MX')}`;

/** Abre el recibo listo para imprimir. Devuelve false si el navegador bloqueó la ventana. */
export function printReceipt(r) {
  const w = window.open('', '_blank', 'width=620,height=860');
  if (!w) return false;
  const rows = [['Estudiante', r.studentName], ['Teléfono', r.phone || 'Sin teléfono'], ['Fecha', new Date(r.date).toLocaleDateString('es-MX', { day: 'numeric', month: 'long', year: 'numeric' })],
    ['Paquete', r.pkgLabel], ['Clases', r.classes], ['Vigencia', `${VIGENCIA_DIAS} días`], ['Forma de pago', r.payMethod === 'transferencia' ? 'Transferencia' : 'Efectivo']];
  if (r.savedAmount > 0) rows.push(['Descuento', `−${money(r.savedAmount)}`]);
  w.document.write(`<!DOCTYPE html><html lang="es"><meta charset="utf-8"><title>Recibo ${esc(r.folio)}</title><style>
@font-face{font-family:AS;src:url(${new URL('fonts/alegreya-sans-400.woff2', document.baseURI)})}@font-face{font-family:AS;font-weight:700;src:url(${new URL('fonts/alegreya-sans-700.woff2', document.baseURI)})}
body{font:17px/1.5 AS,sans-serif;color:#23291C;max-width:440px;margin:40px auto;padding:0 20px}h1{font-size:34px;margin:0;color:#4E5F34;line-height:1.1}p{margin:4px 0}
dl{margin:28px 0;border-top:2px solid #4E5F34}dl div{display:flex;justify-content:space-between;gap:20px;padding:9px 0;border-bottom:1px solid #D5DCC8}dt{color:#5C6650}dd{margin:0;font-weight:700;text-align:right}
.t{display:flex;justify-content:space-between;align-items:baseline;font-size:20px}.t b{font-size:40px}footer{margin-top:36px;color:#5C6650}</style>
<h1>Anahata</h1><p>Movimiento con el corazón</p><p>Recibo de pago ${esc(r.folio)}</p><dl>${rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
<p class="t">Total pagado <b>${money(r.amount)}</b></p><footer><p>200 casi esq. con Paris, frente al Cinépolis</p><p>(644) 260-2332, @anahata.est</p><p>¡Gracias por tu confianza!</p></footer></html>`);
  w.document.close(); setTimeout(() => { w.focus(); w.print(); }, 500);
  return true;
}
