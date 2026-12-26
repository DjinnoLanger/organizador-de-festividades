// Arma los archivos finales: dist/Codigo.gs (para Google Apps Script) y dist/sitio/demo.html (modo prueba)
const fs = require('fs'), path = require('path');
const leer = f => fs.readFileSync(path.join(__dirname, f), 'utf8');
const logica = leer('src/logica.js').replace(/\nif \(typeof module[^\n]*\n?/, '\n');
const servidor = leer('src/servidor.js');
const firma = leer('src/firma.js').replace(/\nif \(typeof module[^\n]*\n?/, '\n');
const app = leer('src/app.html');
if (!app.includes('<!--BACKEND-->')) throw new Error('falta marca BACKEND');

const adaptadorGAS = `<script>
window.API_COMISIONES = (function () {
  function llamar(fn, args) {
    return new Promise(function (ok, mal) {
      var r = google.script.run.withSuccessHandler(ok).withFailureHandler(function (e) {
        var m = String((e && e.message) || e || 'Error').replace(/^(Error|Exception|ScriptError):\\s*/i, '');
        mal(new Error(m));
      });
      r[fn].apply(r, args);
    });
  }
  return {
    estado: function () { return llamar('obtenerEstado', []); },
    accion: function (a) { return llamar('ejecutar', [a]); },
    entrarAdmin: function (u, c) { return llamar('entrarAdmin', [u, c]); },
    guardarClave: function (u, a, n) { return llamar('guardarClave', [u, a, n]); },
    guardarEvento: function (u, c, d, e) { return llamar('guardarEvento', [u, c, d, e]); },
    registrar: function (n, t) { return llamar('registrar', [n, t]); },
    obtenerParticipantes: function (u, c) { return llamar('obtenerParticipantes', [u, c]); },
    borrarParticipante: function (u, c, n) { return llamar('borrarParticipante', [u, c, n]); }
  };
})();
</script>`;

const htmlGAS = app.replace('<!--BACKEND-->', adaptadorGAS);
const gs = `// =====================================================================
//  Organizador de festividades
//  Pega TODO este archivo en Código.gs de un proyecto nuevo de
//  script.google.com y luego impleméntalo como aplicación web.
//  No contiene contraseñas: la del administrador se crea en la app.
// =====================================================================

${logica}

${firma}

${servidor}

// La página completa (no hace falta tocarla).
var HTML_APP = ${JSON.stringify(htmlGAS)};
`;

const adaptadorDemo = `<div style="background:#5a4a8a;color:#fff;font-weight:700;text-align:center;padding:8px 14px;font-size:15px">Modo prueba: los cambios quedan solo en este navegador. La versión real se comparte entre todos. <a href="index.html" style="color:#fff">Volver a los pasos</a></div>
<script>
${logica}
window.MODO_APP = 'demo';
window.API_COMISIONES = (function () {
  var K = 'demo-festividades-v1', mem = null;
  function cargar() {
    if (mem) return mem;
    try { mem = JSON.parse(localStorage.getItem(K) || 'null'); } catch (e) {}
    if (!mem) mem = { comisiones: ordenarComisiones(comisionesIniciales('2026-12-31', '2027-01-01')), historial: [], clave: '',
      evento: { nombre: 'Año Nuevo Familia Norambuena', desde: '2026-12-31', hasta: '2027-01-01', hora: '20:00', descripcion: '' } };
    if (!mem.participantes) mem.participantes = [];
    return mem;
  }
  function guardar() { try { localStorage.setItem(K, JSON.stringify(mem)); } catch (e) {} }
  function pub() { var m = cargar(); return JSON.parse(JSON.stringify({ comisiones: m.comisiones, historial: m.historial.slice(0, 25), url: '', ahora: new Date().toISOString(), hayClave: !!m.clave, evento: m.evento })); }
  function demora(f) { return new Promise(function (ok, mal) { setTimeout(function () { try { ok(f()); } catch (e) { mal(e); } }, 250); }); }
  function revisar(u, c) { var m = cargar(); if (!m.clave) throw new Error('Primero hay que crear la contraseña del administrador.'); if (String(u).trim().toLowerCase() !== 'norambuena' || c !== m.clave) throw new Error('Usuario o contraseña incorrectos.'); }
  return {
    estado: function () { return demora(pub); },
    accion: function (a) { return demora(function () {
      var m = cargar(), admin = ['guardar', 'borrar', 'asignar', 'quitarPersona'].indexOf(a.tipo) >= 0;
      if (admin) { revisar(a.usuario, a.clave); a.nombre = a.nombre || 'Norambuena'; }
      if (a.tipo === 'guardar' && m.evento && a.datos && Array.isArray(a.datos.horarios)) a.datos.horarios.forEach(function (h) { if (h.fecha < m.evento.desde || h.fecha > m.evento.hasta) throw new Error('Cada horario debe caer entre los días del evento.'); });
      var t = aplicarAccion(m.comisiones, a, new Date().toISOString(), admin);
      m.historial.unshift({ en: new Date().toISOString(), texto: t }); guardar(); return pub();
    }); },
    entrarAdmin: function (u, c) { return demora(function () { revisar(u, c); return true; }); },
    guardarClave: function (u, a, n) { return demora(function () {
      var m = cargar();
      if (String(u).trim().toLowerCase() !== 'norambuena') throw new Error('Solo el usuario Norambuena puede ser administrador.');
      if (n.length < 6) throw new Error('La contraseña debe tener entre 6 y 60 caracteres.');
      if (m.clave) revisar(u, a);
      m.clave = n; guardar(); return true;
    }); },
    guardarEvento: function (u, c, d, ej) { return demora(function () {
      revisar(u, c); var m = cargar();
      m.evento = { nombre: limpiarTexto(d.nombre, 80), desde: d.desde, hasta: d.hasta || d.desde, hora: d.hora || '', descripcion: limpiarTexto(d.descripcion, 200) };
      if (ej && !m.comisiones.length) m.comisiones = ordenarComisiones(comisionesIniciales(m.evento.desde, m.evento.hasta));
      guardar(); return pub();
    }); },
    registrar: function (n, t) { return demora(function () {
      var m = cargar(), tel = normalizarTelefono(t); n = limpiarNombre(n);
      if (!tel) return true;
      m.participantes = m.participantes.filter(function (p) { return !mismoNombre(p.nombre, n); });
      m.participantes.push({ nombre: n, whatsapp: tel }); guardar(); return true;
    }); },
    obtenerParticipantes: function (u, c) { return demora(function () { revisar(u, c); return JSON.parse(JSON.stringify(cargar().participantes)); }); },
    borrarParticipante: function (u, c, n) { return demora(function () {
      revisar(u, c); var m = cargar();
      m.participantes = m.participantes.filter(function (p) { return !mismoNombre(p.nombre, n); }); guardar();
      return JSON.parse(JSON.stringify(m.participantes));
    }); }
  };
})();
</script>`;
const demo = app.replace('<!--BACKEND-->', adaptadorDemo).replace('<title>Organizador de festividades</title>', '<title>Organizador de festividades (prueba)</title>');

const adaptadorPWA = `<script src="config.js"></script>
<script>
(function () {
  var valida = function (u) { return /^https:\\/\\/script\\.google\\.com\\/macros\\/s\\/[A-Za-z0-9_-]+\\/exec$/.test(u || ''); };
  var q = new URLSearchParams(location.search).get('api');
  var api = (window.CONFIG_APP && CONFIG_APP.api) || '';
  try {
    if (valida(q)) localStorage.setItem('comisiones.api', q);
    if (!valida(api)) api = valida(q) ? q : (localStorage.getItem('comisiones.api') || '');
  } catch (e) { if (!valida(api)) api = valida(q) ? q : ''; }
  if (!valida(api)) api = '';
  if (q && history.replaceState) history.replaceState(null, '', location.pathname);
  window.API_URL = api;
  window.MODO_APP = 'pwa';
  function llamar(fn, args) {
    if (!api) return Promise.reject(new Error('Falta el enlace de la app. Ábrela desde el enlace que te mandaron.'));
    return fetch(api, { method: 'POST', body: JSON.stringify({ fn: fn, args: args }), headers: { 'Content-Type': 'text/plain;charset=utf-8' } })
      .then(function (r) { return r.json(); })
      .then(function (d) { if (!d || !d.ok) throw new Error((d && d.error) || 'Error'); return d.r; });
  }
  var f = function (n) { return function () { return llamar(n, Array.prototype.slice.call(arguments)); }; };
  window.API_COMISIONES = { estado: f('obtenerEstado'), accion: f('ejecutar'), entrarAdmin: f('entrarAdmin'), guardarClave: f('guardarClave'),
    guardarEvento: f('guardarEvento'), registrar: f('registrar'), obtenerParticipantes: f('obtenerParticipantes'), borrarParticipante: f('borrarParticipante'),
    clavePublicaAvisos: f('clavePublicaAvisos'), suscribir: f('suscribir'), desuscribir: f('desuscribir'), probarAviso: f('probarAviso') };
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
fs.mkdirSync(path.join(__dirname, 'dist/app-instalable'), { recursive: true });
fs.writeFileSync(path.join(__dirname, 'dist/app-instalable/index.html'), pwa);
for (const f of fs.readdirSync(path.join(__dirname, 'src/pwa'))) fs.copyFileSync(path.join(__dirname, 'src/pwa', f), path.join(__dirname, 'dist/app-instalable', f));

fs.mkdirSync(path.join(__dirname, 'dist/sitio'), { recursive: true });
fs.writeFileSync(path.join(__dirname, 'dist/Codigo.gs'), gs);
fs.writeFileSync(path.join(__dirname, 'dist/sitio/codigo.txt'), gs);
fs.writeFileSync(path.join(__dirname, 'dist/sitio/demo.html'), demo);
fs.copyFileSync(path.join(__dirname, 'src/guia.html'), path.join(__dirname, 'dist/sitio/index.html'));
console.log('Codigo.gs', gs.length, 'demo', demo.length);
