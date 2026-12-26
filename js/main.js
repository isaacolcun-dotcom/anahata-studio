import { start } from './app.js';
import { session } from './session.js';
import { firebaseStore } from './store.js';

session(window.firebase, { title: 'Gestión del estudio', text: 'Entra con la cuenta de Google autorizada por el estudio.' },
  user => start(firebaseStore(window.firebase, user)));
