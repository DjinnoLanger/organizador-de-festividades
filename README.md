# Organizador de festividades

App familiar y gratis para organizar eventos de 1 a 5 días (por ejemplo, «Año Nuevo Familia Norambuena»).

- El administrador general (usuario **Norambuena**) crea eventos y a cada uno le asigna su propio administrador, con usuario y contraseña creados en la app. Cada administrador maneja solo su evento: tareas con descripción, micro tareas, cupos y uno o varios días y horas límite, e invita con el enlace de ese evento.
- Cada persona se registra con su nombre (y su WhatsApp, opcional, que solo ven los administradores de ese evento), se anota en tareas y marca los checks de cada micro tarea.
- Otras personas califican las tareas listas de 1 a 5 estrellas, con comentario.
- Avisos gratis: botones de WhatsApp con el recordatorio escrito para cada persona, alarma en Google Calendar, y notificaciones con sonido en la app instalable (Web Push con VAPID, sin Firebase ni servicios pagados).

## Cómo está hecha

- `src/logica.js`: reglas de tareas, checks y calificaciones (las usa el servidor y el modo prueba).
- `src/firma.js`: firma ES256 en JavaScript puro para los avisos push.
- `src/servidor.js`: Google Apps Script. Guarda todo en una planilla que crea sola en el Drive de quien la publica. Las contraseñas de los administradores se guardan solo como hash.
- `src/app.html`: la página (misma para Apps Script, app instalable y modo prueba).
- `src/pwa/`: manifiesto, service worker, íconos y `config.js` de la app instalable.
- `node build.js` arma `dist/Codigo.gs` (para pegar en script.google.com), `dist/app-instalable/` (para GitHub Pages) y `dist/sitio/` (guía y modo prueba).

## Publicar

1. Pega `dist/Codigo.gs` en un proyecto nuevo de script.google.com e impleméntalo como **Aplicación web**, «Ejecutar como: Yo», acceso «Cualquier usuario».
2. Abre el enlace /exec, entra a **Administrador** con el usuario Norambuena y crea la contraseña antes de compartir el enlace.
3. Para la app instalable: la raíz de `main` (y también la rama `gh-pages`) tiene una copia de `dist/app-instalable` (`index.html`, `sw.js`, `manifest.webmanifest`, íconos y `config.js`), así GitHub Pages abre la app tanto desde `main` como desde `gh-pages`. GitHub Pages gratis necesita el repositorio público (Settings > General > Danger Zone) y Pages activado (Settings > Pages > rama `gh-pages`, `/ (root)`). Pon el enlace /exec en `config.js` para que funcione en iPhone.

## Pruebas

```
cd pruebas && npm install jsdom@24 && node firma-test.js && node servidor-test.js && node cliente-test.js demo && node cliente-test.js pwa && node gas-test.js
```

Las pruebas simulan Google Apps Script; no reemplazan una prueba real en el teléfono.
