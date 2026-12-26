# Anahata Studio

App para gestionar clases, estudiantes y ventas del estudio. No necesita compilarse.

- `js/logic.js`: reglas del estudio (cupo, paquetes, asistencias, fechas)
- `js/store.js`: conexión con Firebase
- `js/app.js` y `js/receipt.js`: interfaz y recibos
- `estudiante/`, `js/student.js`: vista de estudiante
- `api/`: servidor que entrega a cada estudiante solo sus datos
- `firestore.rules`: reglas de acceso del estudio
- `css/styles.css`: diseño
- `sw.js`: uso sin conexión y actualizaciones

Pruebas: `npm test`. Instalación: [INSTRUCCIONES.md](INSTRUCCIONES.md).
