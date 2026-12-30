# Organizador de festividades

App gratis y genérica para repartir las tareas de un evento de 1 a 5 días (una cena de Año Nuevo, un cumpleaños, un paseo).

- Cualquiera con el enlace de la app crea un evento y queda como su administrador, con su nombre y una contraseña creada en la app (se guarda solo como hash).
- Al crear el evento recibe el enlace de invitación. Carga tareas con descripción, micro tareas, mínimo y máximo de personas, y uno o varios días, comidas y horas límite.
- Usuarios: cada invitado se registra con su nombre (y su WhatsApp, opcional) y queda identificado en su teléfono con un enlace personal. El administrador ve el listado con las tareas que eligió cada uno, da de alta y de baja, manda enlaces personales y puede cerrar la inscripción.
- Otras personas califican las tareas listas de 1 a 5 estrellas, con comentario.
- Avisos gratis: botones de WhatsApp con el recordatorio escrito, alarma en Google Calendar, y notificaciones con sonido en la app instalable (Web Push con VAPID, sin Firebase ni servicios pagados).
- Colores pastel y celeste, con modo oscuro.

## Cómo está hecha

- `src/logica.js`: reglas de tareas, checks y calificaciones (las usa el servidor y el modo prueba).
- `src/firma.js`: firma ES256 en JavaScript puro para los avisos push.
- `src/servidor.js`: Google Apps Script. Guarda todo en una planilla que crea sola en el Drive de quien la publica. Las contraseñas de los administradores se guardan solo como hash.
- `src/app.html`: la página (misma para Apps Script, app instalable y modo prueba).
- `src/pwa/`: manifiesto, service worker, íconos y `config.js` de la app instalable.
- `node build.js` arma `dist/Codigo.gs` (para pegar en script.google.com), `dist/app-instalable/` (para GitHub Pages) y `dist/sitio/` (guía y modo prueba).

## Publicar

1. Pega `dist/Codigo.gs` en un proyecto nuevo de script.google.com e impleméntalo como **Aplicación web**, «Ejecutar como: Yo», acceso «Cualquier usuario».
2. Abre el enlace /exec y toca **Crear un evento**. Para cambiar a una versión nueva: pega el código y usa Implementar > Administrar implementaciones > Nueva versión (el enlace no cambia).
3. Para la app instalable: la raíz de `main` (y también la rama `gh-pages`) tiene una copia de `dist/app-instalable` (`index.html`, `sw.js`, `manifest.webmanifest`, íconos y `config.js`), así GitHub Pages abre la app tanto desde `main` como desde `gh-pages`. GitHub Pages gratis necesita el repositorio público. `config.js` tiene el enlace /exec para que funcione en iPhone.

## Pruebas

```
cd pruebas && npm install jsdom@24 && node firma-test.js && node servidor-test.js && node cliente-test.js demo && node cliente-test.js pwa && node gas-test.js && node enlace-test.js && node sinls-test.js
```

Las pruebas simulan Google Apps Script; no reemplazan una prueba real en el teléfono.
