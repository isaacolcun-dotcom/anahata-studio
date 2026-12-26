import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import { createHandler } from './_lib/handler.js';

let handler;
export default function estudiante(req, res) {
  if (!handler) {
    // Clave privada: vive solo en las variables de entorno de Vercel, nunca en el repositorio.
    const key = process.env.FIREBASE_SERVICE_ACCOUNT;
    if (!key) return res.status(503).json({ error: 'La vista de estudiante aún no está configurada.' });
    try {
      const app = getApps()[0] || initializeApp({ credential: cert(JSON.parse(key)) });
      handler = createHandler({ verify: t => getAuth(app).verifyIdToken(t), db: getFirestore(app), timestamp: () => FieldValue.serverTimestamp() });
    } catch { // no se registra el error: podría incluir parte de la clave
      console.error('FIREBASE_SERVICE_ACCOUNT no es válida'); return res.status(503).json({ error: 'La vista de estudiante aún no está configurada.' });
    }
  }
  return handler(req, res);
}
