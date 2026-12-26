// Conexión con Firebase. Usa el mismo documento de siempre: estudio/principal.
import { normalize, UserError } from './logic.js';

export function firebaseStore(firebase, user) {
  const db = firebase.firestore();
  db.enablePersistence({ synchronizeTabs: true }).catch(() => {});
  return {
    ...documentStore(db, () => firebase.firestore.FieldValue.serverTimestamp()),
    account: user.email,
    async signOut() {
      await firebase.auth().signOut();
      await db.terminate().then(() => db.clearPersistence()).catch(() => {});
      location.reload();
    },
  };
}

export function documentStore(db, timestamp, isOnline = () => navigator.onLine) {
  const ref = db.collection('estudio').doc('principal');
  return {
    subscribe(onData, onError) {
      return ref.onSnapshot({ includeMetadataChanges: true }, snap => {
        const cached = snap.metadata.fromCache;
        // Sin conexión y sin copia local no sabemos qué hay guardado: nunca lo tratamos como vacío.
        if (!snap.exists && cached) return onData(null, { cached });
        onData(normalize(snap.exists ? snap.data() : {}), { cached });
      }, onError);
    },
    // Cada cambio lee primero lo último del servidor y escribe solo los campos que tocó.
    // Si otro dispositivo guardó a la vez, Firebase repite la operación con los datos nuevos.
    async mutate(change) {
      if (!isOnline()) throw new UserError('Sin conexión. Conéctate a internet para guardar cambios.');
      await db.runTransaction(async tx => {
        const snap = await tx.get(ref), patch = change(normalize(snap.exists ? snap.data() : {}));
        if (!Object.keys(patch).length) return;
        const data = { ...patch, updatedAt: timestamp() };
        if (snap.exists) tx.update(ref, data); else tx.set(ref, data);
      });
    },
  };
}
