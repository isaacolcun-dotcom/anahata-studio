import { start } from './app.js';
import { firebaseStore } from './store.js';

// Estos valores identifican el proyecto y no son secretos: lo que protege los datos son las reglas de Firestore.
start(firebaseStore(window.firebase, {
  apiKey: 'AIzaSyDh5Tf348VS71KfQOocRSnYq1q9Q5YqYpo',
  authDomain: 'hanahata-79d88.firebaseapp.com',
  projectId: 'hanahata-79d88',
  storageBucket: 'hanahata-79d88.firebasestorage.app',
  messagingSenderId: '730963561138',
  appId: '1:730963561138:web:708eca70e88611e790d7ab',
}));
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
