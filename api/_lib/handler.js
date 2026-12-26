import { normalize, UserError } from '../../js/logic.js';
import { bookSelf, cancelSelf, findStudent, studentView } from './student.js';

const ACTIONS = { reservar: bookSelf, cancelar: cancelSelf };

/** `verify` comprueba la sesión de Google; `db` es Firestore con permisos de servidor. */
export const createHandler = ({ verify, db, timestamp }) => async (req, res) => {
  res.setHeader('Cache-Control', 'private, no-store');
  const send = (status, body) => res.status(status).json(body);
  if (!['GET', 'POST'].includes(req.method)) return send(405, { error: 'Método no permitido.' });
  let user;
  try { user = await verify((req.headers.authorization || '').replace(/^Bearer /, '')); } catch { return send(401, { error: 'Tu sesión venció. Vuelve a entrar.', code: 'sesion' }); }
  if (!user.email || !user.email_verified) return send(403, { error: 'Tu correo no está verificado.', code: 'sin-registro' });
  const change = req.method === 'POST' ? Object.hasOwn(ACTIONS, req.body?.action) && ACTIONS[req.body.action] : null;
  if (req.method === 'POST' && (!change || typeof req.body.key !== 'string' || !/^\d{4}-\d\d-\d\d_\w+$/.test(req.body.key))) return send(400, { error: 'Solicitud no válida.' });
  const ref = db.collection('estudio').doc('principal');
  try {
    const view = await db.runTransaction(async tx => {
      const snap = await tx.get(ref), D = normalize(snap.exists ? snap.data() : {}), stu = findStudent(D, user.email);
      if (!stu) return null;
      const patch = change ? change(stu.id, req.body.key)(D) : {};
      if (Object.keys(patch).length) tx.update(ref, { ...patch, updatedAt: timestamp() });
      return studentView({ ...D, ...patch }, stu.id);
    });
    return view ? send(200, view) : send(403, { error: `El correo ${user.email} no está registrado en el estudio.`, code: 'sin-registro' });
  } catch (e) {
    if (e instanceof UserError) return send(409, { error: e.message });
    console.error(e); return send(500, { error: 'El estudio no responde en este momento. Inténtalo de nuevo.' });
  }
};
