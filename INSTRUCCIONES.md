# 🌸 Anahata Studio — Instrucciones de instalación

Sigue estos pasos para tener tu app funcionando en la web e instalable en teléfono.
Tiempo estimado: **30–45 minutos**.

---

## PASO 1 — Crear proyecto en Firebase (base de datos gratuita)

1. Ve a **https://console.firebase.google.com**
2. Inicia sesión con tu cuenta de Google
3. Haz clic en **"Agregar proyecto"**
4. Nombre del proyecto: `anahata-studio` (o el que prefieras)
5. Desactiva Google Analytics (no es necesario) → clic en **"Crear proyecto"**

### Activar Firestore (la base de datos)

1. En el menú izquierdo busca **"Compilación" → "Firestore Database"**
2. Clic en **"Crear base de datos"**
3. Selecciona **"Comenzar en modo de prueba"** → Siguiente
4. Elige la región más cercana (ej: `us-central1`) → Listo

### Obtener tu configuración Firebase

1. En Firebase, haz clic en el ⚙️ (engrane) junto a "Descripción general del proyecto"
2. Selecciona **"Configuración del proyecto"**
3. Baja hasta la sección **"Tus apps"**
4. Haz clic en el ícono **`</>`** (web)
5. Nombre de la app: `Anahata Web` → clic en "Registrar app"
6. Verás un bloque de código como este:

```js
const firebaseConfig = {
  apiKey: "AIzaSy...",
  authDomain: "anahata-studio.firebaseapp.com",
  projectId: "anahata-studio",
  storageBucket: "anahata-studio.appspot.com",
  messagingSenderId: "123456789",
  appId: "1:123456789:web:abcdef"
};
```

7. **Copia estos valores** — los necesitarás en el siguiente paso.

---

## PASO 2 — Agregar tu configuración

Abre `js/session.js` y reemplaza los valores con los de tu proyecto Firebase.

---

## PASO 3 — Agregar los íconos de la app

La app necesita dos archivos de ícono para instalarse correctamente en teléfonos:

- `icon-192.png` — 192×192 píxeles
- `icon-512.png` — 512×512 píxeles

**Opción fácil:** Usa una foto del logo de Anahata y renómbrala.
Puedes redimensionarla gratis en: **https://squoosh.app**

Coloca los dos archivos PNG en la misma carpeta que `index.html`.

---

## PASO 4 — Publicar la app en internet (hosting gratuito)

Usaremos **Vercel** — es gratuito y muy sencillo.

1. Ve a **https://vercel.com** y crea una cuenta gratuita (puedes usar tu cuenta de Google)
2. Haz clic en **"Add New → Project"**
3. Selecciona **"Deploy from CLI"** o usa la opción de arrastrar archivos:
   - Haz clic en **"Upload"** o arrastra la carpeta completa del proyecto
4. Vercel te dará una URL como: `https://anahata-studio.vercel.app`
5. ¡Listo! Esa es la dirección de tu app.

### Dominio personalizado (opcional)
Si quieres usar `anahata.com.mx` o similar:
- Compra el dominio en **Namecheap.com** (~$200 MXN/año)
- En Vercel → Settings → Domains → agrega tu dominio

---

## PASO 5 — Instalar la app en tu teléfono

### En Android (Chrome):
1. Abre la URL de tu app en Chrome
2. Aparecerá un banner en la parte inferior: **"Agregar a pantalla de inicio"**
3. Si no aparece: toca los tres puntos ⋮ → "Agregar a pantalla de inicio"
4. La app se instalará como si fuera nativa

### En iPhone (Safari):
1. Abre la URL en Safari
2. Toca el ícono de compartir (cuadro con flecha hacia arriba)
3. Selecciona **"Agregar a la pantalla de inicio"**
4. Ponle nombre y toca "Agregar"

---

## Inicio de sesión y vista de estudiante

Haz los pasos 1 a 3 **antes** de publicar y el 4 justo después.

1. **Firebase → Authentication → Método de acceso:** activa Google. En **Configuración → Dominios autorizados**, agrega la dirección de tu app en Vercel.
2. **Firebase → Configuración del proyecto → Cuentas de servicio:** genera una clave privada. Es un archivo secreto: no lo subas a GitHub ni lo envíes por mensaje.
3. **Vercel → Settings → Environment Variables:** crea `FIREBASE_SERVICE_ACCOUNT` y pega el contenido completo del archivo. Después borra el archivo.
4. **Firebase → Firestore → Reglas:** copia `firestore.rules`, cambia el correo de ejemplo por los del estudio y publica. Hasta este paso los datos siguen sin protección.

Cada estudiante entra en `/estudiante/` con el correo de Google que aparece en su ficha.

## Copia de seguridad

En **Ajustes → Descargar copia** se guarda un archivo con todos los datos. Contiene nombres y teléfonos:
guárdalo en un lugar privado. Con **Restaurar una copia** se reemplazan los datos actuales por los del archivo.

---

## Preguntas frecuentes

**¿Los datos están seguros?**
Se guardan en los servidores de Google (Firebase). Quién puede leerlos depende de las reglas de Firestore: consulta la sección Seguridad.

**¿Funciona sin internet?**
Puedes consultar los datos ya cargados. Para guardar cambios hace falta conexión; así un dispositivo desactualizado no reemplaza lo que guardó otro.

**¿Puedo usarlo en múltiples dispositivos?**
Sí. Como los datos están en Firebase, si abres la app en tu teléfono y en la computadora del estudio, verás exactamente lo mismo en tiempo real.

**¿Cuánto cuesta Firebase?**
El plan gratuito (Spark) incluye 50,000 lecturas y 20,000 escrituras por día — más que suficiente para un estudio pequeño.

**¿Qué pasa si se llena el plan gratuito?**
Firebase te avisará. El plan de pago (Blaze) cobra aproximadamente $0.06 USD por cada 100,000 lecturas adicionales — centavos.

---

📍 200 casi esq con Paris. Frente al Cinépolis  
📱 (644) 260-2332 · 📷 @anahata.est
