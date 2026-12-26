import { FieldValue, Firestore } from '@google-cloud/firestore';
import { createHandler } from './_lib/handler.js';
import { createVerifier } from './_lib/token.js';

let handler;
export default function estudiante(req, res) {
  if (!handler) {
    // Clave privada: vive solo en las variables de entorno de Vercel, nunca en el repositorio.
    const key = process.env.FIREBASE_SERVICE_ACCOUNT;
    if (!key) return res.status(503).json({ error: 'La vista de estudiante aún no está configurada.' });
    try {
      const { project_id: projectId, client_email, private_key } = JSON.parse(key);
      if (!projectId || !client_email || !private_key) throw new Error();
      handler = createHandler({ verify: createVerifier(projectId), db: new Firestore({ projectId, credentials: { client_email, private_key } }), timestamp: () => FieldValue.serverTimestamp() });
    } catch { // no se registra el error: podría incluir parte de la clave
      console.error('FIREBASE_SERVICE_ACCOUNT no es válida'); return res.status(503).json({ error: 'La vista de estudiante aún no está configurada.' });
    }
  }
  return handler(req, res);
}
