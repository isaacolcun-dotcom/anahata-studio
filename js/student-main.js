import { session } from './session.js';
import { startStudent } from './student.js';

session(window.firebase, { title: 'Tus clases en Anahata', text: 'Entra con el correo de Google que registraste en el estudio.' }, (user, auth) => {
  async function call(method, body) {
    let res;
    try {
      res = await fetch('/api/estudiante', { method, headers: { Authorization: `Bearer ${await user.getIdToken()}`, ...(body && { 'Content-Type': 'application/json' }) }, body: body && JSON.stringify(body) });
    } catch { throw new Error('Sin conexión. Conéctate a internet e inténtalo de nuevo.'); }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new Error(data.error || 'No se pudo completar. Inténtalo de nuevo.'), { code: data.code });
    return data;
  }
  startStudent({ account: user.email, load: () => call('GET'), act: (action, key) => call('POST', { action, key }), signOut: async () => { await auth.signOut(); location.reload(); } });
});
