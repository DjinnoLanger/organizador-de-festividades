// Arma los archivos finales:
//   dist/Codigo.gs            para pegar en Google Apps Script
//   dist/app-instalable/      la app instalable (GitHub Pages)
//   dist/sitio/               guía, modo prueba y código para copiar
const fs = require('fs'), path = require('path');
const leer = f => fs.readFileSync(path.join(__dirname, f), 'utf8');
const sinModulo = t => t.replace(/\nif \(typeof module[^\n]*\n?/, '\n');
const logica = sinModulo(leer('src/logica.js'));
const firma = sinModulo(leer('src/firma.js'));
const servidor = leer('src/servidor.js');
const simulado = leer('src/demo/gas-simulado.js');
const app = leer('src/app.html');
if (!app.includes('<!--BACKEND-->')) throw new Error('falta marca BACKEND');
const escScript = t => t.replace(/<\/script/gi, '<\\/script');

// 1) Google Apps Script: la página llama al servidor con google.script.run
const adaptadorGAS = `<script>
window.API_COMISIONES = {
  llamar: function (fn, args) {
    return new Promise(function (ok, mal) {
      var r = google.script.run.withSuccessHandler(ok).withFailureHandler(function (e) {
        mal(new Error(String((e && e.message) || e || 'Error').replace(/^(Error|Exception|ScriptError):\\s*/i, '')));
      });
      r[fn].apply(r, args);
    });
  }
};
</script>`;
const gs = `// =====================================================================
//  Organizador de festividades
//  Pega TODO este archivo en Código.gs de script.google.com y
//  impleméntalo como aplicación web (o como versión nueva).
//  No contiene contraseñas: se crean dentro de la app.
// =====================================================================

${logica}

${firma}

${servidor}

// La página completa (no hace falta tocarla).
var HTML_APP = ${JSON.stringify(app.replace('<!--BACKEND-->', adaptadorGAS))};
`;

// 2) App instalable: llama al servidor por internet (doPost)
const adaptadorPWA = `<script src="config.js"></script>
<script>
(function () {
  var valida = function (u) { return /^https:\\/\\/script\\.google\\.com\\/macros\\/s\\/[A-Za-z0-9_-]+\\/exec$/.test(u || ''); };
  var p = new URLSearchParams(location.search), q = p.get('api'), e = p.get('e');
  var api = (window.CONFIG_APP && CONFIG_APP.api) || '';
  try {
    if (valida(q)) localStorage.setItem('comisiones.api', q);
    if (e && /^[A-Za-z0-9_-]{1,40}$/.test(e)) localStorage.setItem('comisiones.evento', e);
    if (!valida(api)) api = valida(q) ? q : (localStorage.getItem('comisiones.api') || '');
  } catch (x) { if (!valida(api)) api = valida(q) ? q : ''; }
  if (!valida(api)) api = '';
  if ((q || e) && history.replaceState) history.replaceState(null, '', location.pathname);
  window.API_URL = api;
  window.MODO_APP = 'pwa';
  window.API_COMISIONES = {
    llamar: function (fn, args) {
      if (!api) return Promise.reject(new Error('Falta el enlace de la app. Ábrela desde el enlace que te mandaron.'));
      return fetch(api, { method: 'POST', body: JSON.stringify({ fn: fn, args: args }), headers: { 'Content-Type': 'text/plain;charset=utf-8' } })
        .then(function (r) { return r.json(); })
        .then(function (d) { if (!d || !d.ok) throw new Error((d && d.error) || 'Error'); return d.r; });
    }
  };
})();
</script>`;
const cabezaPWA = `<link rel="manifest" href="manifest.webmanifest">
<meta name="theme-color" content="#2b1830">
<link rel="icon" href="icono-192.png">
<link rel="apple-touch-icon" href="apple-touch-icon.png">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="Festividades">
</head>`;
const pwa = app.replace('<!--BACKEND-->', adaptadorPWA).replace('</head>', cabezaPWA);

// 3) Modo prueba: el mismo servidor corre en el navegador, con una planilla imitada
const adaptadorDemo = `<div style="background:#5a4a8a;color:#fff;font-weight:700;text-align:center;padding:8px 14px;font-size:15px">Modo prueba: los cambios quedan solo en este navegador. La versión real se comparte entre todos. <a href="index.html" style="color:#fff">Volver a los pasos</a></div>
<script>
${escScript(simulado)}
${escScript(logica)}
${escScript(firma)}
${escScript(servidor)}
(function () {
  window.MODO_APP = 'demo';
  // Primera vez: un evento de ejemplo, administrado por Norambuena (la contraseña se crea en la prueba).
  var ss = libro_();
  if (!leerEventos_(ss).length) {
    escribirEventos_(ss, [{ id: 'e1', nombre: 'Año Nuevo Familia Norambuena', desde: '2026-12-31', hasta: '2027-01-01', hora: '20:00', descripcion: '', admin: USUARIO_MASTER, claveAdmin: '', creado: new Date().toISOString() }]);
    escribirEvento_(ss, 'e1', ordenarComisiones(comisionesIniciales('2026-12-31', '2027-01-01')));
    GAS_SIMULADO.guardar();
  }
  var permitidas = funcionesApi_();
  window.API_COMISIONES = {
    llamar: function (fn, args) {
      return new Promise(function (ok, mal) {
        setTimeout(function () {
          try {
            if (!Object.prototype.hasOwnProperty.call(permitidas, fn)) throw new Error('Función desconocida.');
            var r = permitidas[fn].apply(null, args || []);
            GAS_SIMULADO.guardar();
            ok(r === undefined ? r : JSON.parse(JSON.stringify(r)));
          } catch (e) { mal(e); }
        }, 200);
      });
    }
  };
})();
</script>`;
const demo = app.replace('<!--BACKEND-->', adaptadorDemo).replace('<title>Organizador de festividades</title>', '<title>Organizador de festividades (prueba)</title>');

fs.mkdirSync(path.join(__dirname, 'dist/app-instalable'), { recursive: true });
fs.mkdirSync(path.join(__dirname, 'dist/sitio'), { recursive: true });
fs.writeFileSync(path.join(__dirname, 'dist/Codigo.gs'), gs);
fs.writeFileSync(path.join(__dirname, 'dist/app-instalable/index.html'), pwa);
for (const f of fs.readdirSync(path.join(__dirname, 'src/pwa'))) fs.copyFileSync(path.join(__dirname, 'src/pwa', f), path.join(__dirname, 'dist/app-instalable', f));
fs.writeFileSync(path.join(__dirname, 'dist/sitio/codigo.txt'), gs);
fs.writeFileSync(path.join(__dirname, 'dist/sitio/demo.html'), demo);
fs.copyFileSync(path.join(__dirname, 'src/guia.html'), path.join(__dirname, 'dist/sitio/index.html'));
console.log('Codigo.gs', gs.length, 'demo', demo.length, 'app', pwa.length);
