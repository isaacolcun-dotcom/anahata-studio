// Inicio de sesión con Google, compartido por las dos vistas.
import { $, html, out } from './html.js';

// Estos valores identifican el proyecto y no son secretos: lo que protege los datos son las reglas de Firestore.
const CONFIG = {
  apiKey: 'AIzaSyDh5Tf348VS71KfQOocRSnYq1q9Q5YqYpo', authDomain: 'hanahata-79d88.firebaseapp.com', projectId: 'hanahata-79d88',
  storageBucket: 'hanahata-79d88.firebasestorage.app', messagingSenderId: '730963561138', appId: '1:730963561138:web:708eca70e88611e790d7ab',
};
const ERRORS = {
  'auth/popup-blocked': 'El navegador bloqueó la ventana de Google. Permite las ventanas emergentes e inténtalo de nuevo.',
  'auth/network-request-failed': 'Sin conexión. Conéctate a internet para entrar.',
  'auth/unauthorized-domain': 'Falta autorizar esta dirección en Firebase, en Authentication, Configuración, Dominios autorizados.',
  'auth/operation-not-allowed': 'Falta activar el acceso con Google en Firebase, en Authentication.',
};

export function loginScreen({ title, text, onLogin }) {
  const logo = $('link[rel="apple-touch-icon"]').href;
  $('#app').innerHTML = out(html`<main class="login"><img src="${logo}" alt="" width="112" height="112"><h1>${title}</h1><p>${text}</p><button class="btn primary" id="login">Entrar con Google</button><p id="login-error" role="alert"></p></main>`);
  $('#login').onclick = async e => {
    e.target.disabled = true; $('#login-error').textContent = '';
    try { await onLogin(); } catch (err) {
      if (!['auth/popup-closed-by-user', 'auth/cancelled-popup-request'].includes(err.code)) { console.error(err); $('#login-error').textContent = ERRORS[err.code] || 'No se pudo entrar. Inténtalo de nuevo.'; }
    } finally { e.target.disabled = false; }
  };
}

export function session(firebase, texts, onUser) {
  firebase.initializeApp(CONFIG);
  const auth = firebase.auth(); auth.languageCode = 'es';
  let started = false;
  auth.onAuthStateChanged(user => {
    if (user) { if (!started) { started = true; onUser(user, auth); } } else if (!started) loginScreen({ ...texts, onLogin: () => {
      const google = new firebase.auth.GoogleAuthProvider(); google.setCustomParameters({ prompt: 'select_account' });
      return auth.signInWithPopup(google);
    } });
  });
  if ('serviceWorker' in navigator) navigator.serviceWorker.register(new URL('../sw.js', import.meta.url)).catch(() => {});
}
