// ============================================================
//  SERVIDOR (Google Apps Script)
//  Guarda las comisiones en una planilla de Google que este
//  mismo código crea en tu Drive la primera vez que se abre.
// ============================================================

var TITULO_APP = 'Organizador de festividades';
var USUARIO_ADMIN = 'Norambuena';   // único usuario que entra al administrador
var HOJA = 'Comisiones';
var HOJA_HISTORIAL = 'Historial';
var HOJA_PARTICIPANTES = 'Participantes';
var HOJA_AVISOS = 'Avisos';               // teléfonos con la app instalada y avisos activados
// Dirección donde queda la app instalable (GitHub Pages). Cámbiala si usas otra.
var URL_APP_INSTALABLE = 'https://djinnolanger.github.io/organizador-de-festividades/';   // nombres y WhatsApp: solo los ve el administrador
var COLUMNAS = ['id', 'orden', 'nombre', 'descripcion', 'fecha', 'hora', 'cupos', 'personas', 'hechoPor', 'hechoEn', 'calificaciones', 'pasos', 'creadaPor', 'grupo', 'momento', 'minimo', 'estado'];

function doGet() {
  libro_();
  activarRevisionAvisos_();
  var ev = evento_();
  return HtmlService.createHtmlOutput(HTML_APP)
    .setTitle(ev ? ev.nombre : TITULO_APP)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

// Abre la planilla; si no existe, la crea con las comisiones de partida.
function libro_() {
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty('PLANILLA_ID');
  if (id) {
    try { return SpreadsheetApp.openById(id); } catch (e) { /* se borró: se crea otra */ }
  }
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    id = props.getProperty('PLANILLA_ID');
    if (id) { try { return SpreadsheetApp.openById(id); } catch (e) {} }
    var ss = SpreadsheetApp.create(TITULO_APP + ' · datos');
    var hoja = ss.getSheets()[0];
    hoja.setName(HOJA);
    hoja.getRange(1, 1, 1, COLUMNAS.length).setValues([COLUMNAS]).setFontWeight('bold');
    hoja.setFrozenRows(1);
    var historial = ss.insertSheet(HOJA_HISTORIAL);
    historial.getRange(1, 1, 1, 2).setValues([['fecha', 'qué pasó']]).setFontWeight('bold');
    historial.setFrozenRows(1);
    hojaParticipantes_(ss);
    props.setProperty('PLANILLA_ID', ss.getId());
    return ss;
  } finally {
    lock.releaseLock();
  }
}

function leer_(ss) {
  var hoja = ss.getSheetByName(HOJA);
  var n = hoja.getLastRow() - 1;
  if (n < 1) return [];
  var filas = hoja.getRange(2, 1, n, COLUMNAS.length).getDisplayValues();
  var lista = [];
  filas.forEach(function (f) {
    if (!f[0]) return;
    var votos = [];
    var pasos = [];
    try { votos = JSON.parse(f[10] || '[]'); } catch (e) { votos = []; }
    try { pasos = JSON.parse(f[11] || '[]'); } catch (e) { pasos = []; }
    lista.push({
      id: f[0], orden: Number(f[1]) || 0, nombre: f[2], descripcion: f[3], fecha: f[4], hora: f[5],
      cupos: Number(f[6]) || 0,
      personas: f[7] ? f[7].split(',').map(function (p) { return p.trim(); }).filter(String) : [],
      hechoPor: f[8], hechoEn: f[9], votos: Array.isArray(votos) ? votos : [], pasos: Array.isArray(pasos) ? pasos : [], creadaPor: f[12], grupo: f[13] || f[0], momento: momentoDe(f[14], f[5]), minimo: Number(f[15]) || 0
    });
  });
  return ordenarComisiones(lista);
}

function escribir_(ss, lista) {
  var hoja = ss.getSheetByName(HOJA);
  hoja.getRange(1, 1, 1, COLUMNAS.length).setValues([COLUMNAS]).setFontWeight('bold');   // encabezados al día si se agregó una columna
  var viejas = Math.max(0, hoja.getLastRow() - 1);
  if (viejas) hoja.getRange(2, 1, viejas, COLUMNAS.length).clearContent();
  if (!lista.length) return;
  var filas = lista.map(function (c) {
    return [c.id, String(c.orden), c.nombre, c.descripcion, c.fecha, c.hora, String(c.cupos), c.personas.join(', '),
            c.hechoPor, c.hechoEn, JSON.stringify(c.votos), JSON.stringify(c.pasos || []), c.creadaPor, c.grupo || c.id, momentoDe(c.momento, c.hora), String(c.minimo || 0), NOMBRE_ESTADO[estadoDe(c)]];
  });
  var rango = hoja.getRange(2, 1, filas.length, COLUMNAS.length);
  rango.setNumberFormat('@');   // todo como texto: así "21:00" no se vuelve hora
  rango.setValues(filas);
}

function historial_(ss, max) {
  var hoja = ss.getSheetByName(HOJA_HISTORIAL);
  var n = hoja.getLastRow() - 1;
  if (n < 1) return [];
  var desde = Math.max(2, hoja.getLastRow() - max + 1);
  return hoja.getRange(desde, 1, hoja.getLastRow() - desde + 1, 2).getDisplayValues()
    .map(function (f) { return { en: f[0], texto: f[1] }; }).reverse();
}

function estadoPublico_(ss) {
  return { comisiones: leer_(ss), historial: historial_(ss, 25), url: ScriptApp.getService().getUrl(),
           ahora: new Date().toISOString(), appInstalable: URL_APP_INSTALABLE, evento: evento_(), hayClave: !!PropertiesService.getScriptProperties().getProperty('CLAVE_ADMIN') };
}

// Lo llama la página para leer todo.
function obtenerEstado() {
  return estadoPublico_(libro_());
}

// Lo llama la página para hacer un cambio. Uno a la vez, para que nadie pise a otro.
function ejecutar(accion) {
  var ss = libro_();
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var lista = leer_(ss);
    var ahora = new Date().toISOString();
    var tipo = accion && accion.tipo;
    var esAdmin = false;
    if (tipo === 'guardar' || tipo === 'borrar' || tipo === 'asignar' || tipo === 'quitarPersona') {
      revisarClave_(accion.usuario, accion.clave);
      esAdmin = true;
      accion.nombre = accion.nombre || USUARIO_ADMIN;
    }
    delete accion.clave;
    if (tipo === 'guardar') revisarHorarios_(accion.datos);
    var texto = aplicarAccion(lista, accion, ahora, esAdmin);
    escribir_(ss, lista);
    var historial = ss.getSheetByName(HOJA_HISTORIAL);
    historial.getRange(historial.getLastRow() + 1, 1, 1, 2).setNumberFormat('@').setValues([[ahora, texto]]);
    if (historial.getLastRow() > 400) historial.deleteRows(2, historial.getLastRow() - 300);
    SpreadsheetApp.flush();
    if (tipo === 'calificar' && Number(accion.estrellas) > 0) {
      var cm = null;
      lista.forEach(function (x) { if (x.id === accion.id) cm = x; });
      var n = parseInt(accion.estrellas, 10), com = limpiarTexto(accion.comentario, 100);
      if (cm) try { avisarA_(ss, cm.personas, { titulo: cm.nombre + ': ' + n + (n === 1 ? ' estrella' : ' estrellas'), texto: limpiarNombre(accion.nombre) + (com ? ' dice: ' + com : ' calificó tu tarea.'), id: cm.id }); } catch (e) {}
    }
    return estadoPublico_(ss);
  } finally {
    lock.releaseLock();
  }
}

// ---------- El evento (nombre, días y hora de inicio) ----------
function evento_() {
  try { return JSON.parse(PropertiesService.getScriptProperties().getProperty('EVENTO') || 'null'); } catch (e) { return null; }
}

function revisarHorarios_(d) {
  var ev = evento_();
  if (!ev || !d || !Array.isArray(d.horarios)) return;
  d.horarios.forEach(function (h) {
    if (h && h.fecha && (h.fecha < ev.desde || h.fecha > ev.hasta)) throw new Error('Cada horario debe caer entre los días del evento.');
  });
}

// Crea o cambia el evento. Con "ejemplos", agrega las tareas de muestra de Año Nuevo si no hay ninguna.
function guardarEvento(usuario, clave, datos, ejemplos) {
  revisarClave_(usuario, clave);
  datos = datos || {};
  var nombre = limpiarTexto(datos.nombre, 80);
  if (!nombre) throw new Error('Escribe el nombre del evento.');
  var desde = limpiarTexto(datos.desde, 10), hasta = limpiarTexto(datos.hasta, 10) || desde;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(desde) || !/^\d{4}-\d{2}-\d{2}$/.test(hasta)) throw new Error('Elige el primer y el último día del evento.');
  var dias = Math.round((Date.UTC(+hasta.slice(0, 4), +hasta.slice(5, 7) - 1, +hasta.slice(8)) - Date.UTC(+desde.slice(0, 4), +desde.slice(5, 7) - 1, +desde.slice(8))) / 864e5) + 1;
  if (dias < 1) throw new Error('El último día no puede ser antes del primero.');
  if (dias > 5) throw new Error('El evento puede durar de 1 a 5 días.');
  var hora = limpiarTexto(datos.hora, 5);
  if (hora && !/^([01]\d|2[0-3]):[0-5]\d$/.test(hora)) throw new Error('La hora de inicio no es válida.');
  var ev = { nombre: nombre, desde: desde, hasta: hasta, hora: hora, descripcion: limpiarTexto(datos.descripcion, 200) };
  var ss = libro_(), lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var nuevo = !evento_();
    PropertiesService.getScriptProperties().setProperty('EVENTO', JSON.stringify(ev));
    var lista = leer_(ss);
    if (ejemplos && !lista.length) escribir_(ss, ordenarComisiones(comisionesIniciales(desde, hasta)));
    var historial = ss.getSheetByName(HOJA_HISTORIAL);
    historial.getRange(historial.getLastRow() + 1, 1, 1, 2).setNumberFormat('@')
      .setValues([[new Date().toISOString(), (nuevo ? 'El administrador creó el evento «' : 'El administrador cambió el evento «') + nombre + '»']]);
  } finally { lock.releaseLock(); }
  return estadoPublico_(ss);
}

// ---------- Participantes y WhatsApp ----------
function hojaParticipantes_(ss) {
  var h = ss.getSheetByName(HOJA_PARTICIPANTES);
  if (!h) {
    h = ss.insertSheet(HOJA_PARTICIPANTES);
    h.getRange(1, 1, 1, 3).setValues([['nombre', 'whatsapp', 'actualizado']]).setFontWeight('bold');
    h.setFrozenRows(1);
  }
  return h;
}

function leerParticipantes_(ss) {
  var h = hojaParticipantes_(ss), n = h.getLastRow() - 1;
  if (n < 1) return [];
  return h.getRange(2, 1, n, 3).getDisplayValues()
    .filter(function (f) { return f[0]; })
    .map(function (f) { return { nombre: f[0], whatsapp: f[1], actualizado: f[2] }; });
}

function escribirParticipantes_(ss, lista) {
  var h = hojaParticipantes_(ss), viejas = Math.max(0, h.getLastRow() - 1);
  if (viejas) h.getRange(2, 1, viejas, 3).clearContent();
  if (!lista.length) return;
  h.getRange(2, 1, lista.length, 3).setNumberFormat('@')
    .setValues(lista.map(function (p) { return [p.nombre, p.whatsapp, p.actualizado]; }));
}

// Lo llama la página cuando alguien escribe su nombre y, si quiere, su WhatsApp.
function registrar(nombre, telefono) {
  nombre = limpiarNombre(nombre);
  if (!nombre) throw new Error('Escribe tu nombre.');
  var tel = normalizarTelefono(telefono);
  if (!tel) return true;   // sin número no se guarda nada
  var ss = libro_();
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var lista = leerParticipantes_(ss), ahora = new Date().toISOString(), hallado = false;
    lista.forEach(function (p) { if (mismoNombre(p.nombre, nombre)) { p.whatsapp = tel; p.actualizado = ahora; hallado = true; } });
    if (!hallado) lista.push({ nombre: nombre, whatsapp: tel, actualizado: ahora });
    escribirParticipantes_(ss, lista);
    return true;
  } finally { lock.releaseLock(); }
}

// Solo el administrador ve los números.
function obtenerParticipantes(usuario, clave) {
  revisarClave_(usuario, clave);
  return leerParticipantes_(libro_());
}

function borrarParticipante(usuario, clave, nombre) {
  revisarClave_(usuario, clave);
  var ss = libro_();
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    escribirParticipantes_(ss, leerParticipantes_(ss).filter(function (p) { return !mismoNombre(p.nombre, nombre); }));
    return leerParticipantes_(ss);
  } finally { lock.releaseLock(); }
}

// ---------- Clave del administrador ----------
// Se guarda solo como resumen (hash), nunca la clave tal cual.
function resumenClave_(clave) {
  var props = PropertiesService.getScriptProperties();
  var sal = props.getProperty('SAL');
  if (!sal) { sal = Utilities.getUuid(); props.setProperty('SAL', sal); }
  var b = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, sal + '|' + String(clave), Utilities.Charset.UTF_8);
  return Utilities.base64Encode(b);
}

function revisarClave_(usuario, clave) {
  var props = PropertiesService.getScriptProperties();
  var guardada = props.getProperty('CLAVE_ADMIN');
  if (!guardada) throw new Error('Primero hay que crear la contraseña del administrador.');
  var cache = CacheService.getScriptCache();
  var fallos = Number(cache.get('fallos') || 0);
  if (fallos >= 5) throw new Error('Demasiados intentos equivocados. Espera 10 minutos.');
  var usuarioOk = String(usuario || '').trim().toLowerCase() === USUARIO_ADMIN.toLowerCase();
  if (!usuarioOk || resumenClave_(clave) !== guardada) {
    cache.put('fallos', String(fallos + 1), 600);
    throw new Error('Usuario o contraseña incorrectos.');
  }
}

// Crea la clave la primera vez, o la cambia si mandas la actual.
function guardarClave(usuario, actual, nueva) {
  nueva = String(nueva || '');
  if (String(usuario || '').trim().toLowerCase() !== USUARIO_ADMIN.toLowerCase()) throw new Error('Solo el usuario ' + USUARIO_ADMIN + ' puede ser administrador.');
  if (nueva.length < 6 || nueva.length > 60) throw new Error('La contraseña debe tener entre 6 y 60 caracteres.');
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var props = PropertiesService.getScriptProperties();
    if (props.getProperty('CLAVE_ADMIN')) revisarClave_(usuario, actual);
    props.setProperty('CLAVE_ADMIN', resumenClave_(nueva));
    return true;
  } finally { lock.releaseLock(); }
}

function entrarAdmin(usuario, clave) {
  revisarClave_(usuario, clave);
  return true;
}

// ---------- API para la app instalable (GitHub Pages) ----------
function funcionesApi_() {
  return { obtenerEstado: obtenerEstado, ejecutar: ejecutar, entrarAdmin: entrarAdmin, guardarClave: guardarClave,
    guardarEvento: guardarEvento, registrar: registrar, obtenerParticipantes: obtenerParticipantes, borrarParticipante: borrarParticipante,
    clavePublicaAvisos: clavePublicaAvisos, suscribir: suscribir, desuscribir: desuscribir,
    avisosPendientes: avisosPendientes, probarAviso: probarAviso };
}

function doPost(e) {
  var salida;
  try {
    var pedido = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    var api = funcionesApi_();
    if (!Object.prototype.hasOwnProperty.call(api, pedido.fn)) throw new Error('Función desconocida.');
    var args = Array.isArray(pedido.args) ? pedido.args : [];
    salida = { ok: true, r: api[pedido.fn].apply(null, args) };
  } catch (err) {
    salida = { ok: false, error: String((err && err.message) || err) };
  }
  return ContentService.createTextOutput(JSON.stringify(salida)).setMimeType(ContentService.MimeType.JSON);
}

// ---------- Avisos con sonido (Web Push, gratis) ----------
function b64url_(bytes) { return Utilities.base64EncodeWebSafe(bytes).replace(/=+$/, ''); }
function textoABytes_(t) { return Utilities.newBlob(t).getBytes(); }

function clavesVapid_() {
  var props = PropertiesService.getScriptProperties();
  var d = props.getProperty('VAPID_D'), pub = props.getProperty('VAPID_PUB');
  if (d && pub) return { d: d, pub: pub };
  var semilla = [];
  for (var i = 0; i < 4; i++) semilla = semilla.concat(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, Utilities.getUuid() + Date.now() + Math.random()));
  var k = P256.crearClave(semilla);
  props.setProperty('VAPID_D', k.d);
  props.setProperty('VAPID_PUB', b64url_(k.pub));
  return { d: k.d, pub: b64url_(k.pub) };
}

function clavePublicaAvisos() { return clavesVapid_().pub; }

var SERVICIOS_PUSH = /^https:\/\/([a-z0-9-]+\.)*(fcm\.googleapis\.com|push\.services\.mozilla\.com|push\.apple\.com|notify\.windows\.com)\//;

function hojaAvisos_(ss) {
  var h = ss.getSheetByName(HOJA_AVISOS);
  if (!h) {
    h = ss.insertSheet(HOJA_AVISOS);
    h.getRange(1, 1, 1, 3).setValues([['nombre', 'suscripcion', 'creado']]).setFontWeight('bold');
    h.setFrozenRows(1);
  }
  return h;
}
function leerAvisos_(ss) {
  var h = hojaAvisos_(ss), n = h.getLastRow() - 1;
  if (n < 1) return [];
  return h.getRange(2, 1, n, 3).getDisplayValues().filter(function (f) { return f[0] && f[1]; })
    .map(function (f) { return { nombre: f[0], endpoint: f[1], creado: f[2] }; });
}
function escribirAvisos_(ss, lista) {
  var h = hojaAvisos_(ss), viejas = Math.max(0, h.getLastRow() - 1);
  if (viejas) h.getRange(2, 1, viejas, 3).clearContent();
  if (lista.length) h.getRange(2, 1, lista.length, 3).setNumberFormat('@')
    .setValues(lista.map(function (a) { return [a.nombre, a.endpoint, a.creado]; }));
}

// La app instalable avisa: "este teléfono es de Ana y quiere avisos".
function suscribir(nombre, endpoint) {
  nombre = limpiarNombre(nombre);
  endpoint = String(endpoint || '');
  if (!nombre) throw new Error('Escribe tu nombre antes de activar los avisos.');
  if (!SERVICIOS_PUSH.test(endpoint) || endpoint.length > 1000) throw new Error('Este navegador no entregó una suscripción válida.');
  var ss = libro_(), lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var lista = leerAvisos_(ss).filter(function (a) { return a.endpoint !== endpoint; });
    lista.push({ nombre: nombre, endpoint: endpoint, creado: new Date().toISOString() });
    escribirAvisos_(ss, lista);
  } finally { lock.releaseLock(); }
  activarRevisionAvisos_();
  return true;
}

function desuscribir(endpoint) {
  var ss = libro_(), lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try { escribirAvisos_(ss, leerAvisos_(ss).filter(function (a) { return a.endpoint !== String(endpoint); })); }
  finally { lock.releaseLock(); }
  return true;
}

function claveCola_(endpoint) {
  return 'cola:' + b64url_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(endpoint))).slice(0, 40);
}

// El teléfono pregunta qué decir cuando le llega un aviso.
function avisosPendientes(endpoint) {
  var cache = CacheService.getScriptCache(), k = claveCola_(endpoint);
  var cola = JSON.parse(cache.get(k) || '[]');
  cache.remove(k);
  return cola;
}

function jwtVapid_(aud) {
  var cache = CacheService.getScriptCache(), ck = 'jwt:' + aud;
  var guardado = cache.get(ck);
  if (guardado) return guardado;
  var claves = clavesVapid_();
  var cab = b64url_(textoABytes_(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  var cuerpo = b64url_(textoABytes_(JSON.stringify({ aud: aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: URL_APP_INSTALABLE })));
  var datos = cab + '.' + cuerpo;
  var hash = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, datos, Utilities.Charset.UTF_8);
  var azar = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, Utilities.getUuid() + Math.random());
  var jwt = datos + '.' + b64url_(P256.firmar(claves.d, hash, azar));
  cache.put(ck, jwt, 6 * 3600);
  return jwt;
}

// Guarda el mensaje para ese teléfono y le manda un "toque" para que lo muestre con sonido.
function enviarAviso_(endpoint, mensaje) {
  var cache = CacheService.getScriptCache(), k = claveCola_(endpoint);
  var cola = JSON.parse(cache.get(k) || '[]');
  cola.push(mensaje);
  cache.put(k, JSON.stringify(cola.slice(-10)), 6 * 3600);
  var aud = endpoint.match(/^https:\/\/[^\/]+/)[0];
  var r = UrlFetchApp.fetch(endpoint, {
    method: 'post', payload: '', muteHttpExceptions: true,
    headers: { TTL: '3600', Urgency: 'high', Authorization: 'vapid t=' + jwtVapid_(aud) + ', k=' + clavesVapid_().pub }
  });
  return r.getResponseCode();
}

function avisarA_(ss, nombres, mensaje) {
  var subs = leerAvisos_(ss), muertas = [];
  subs.forEach(function (s) {
    if (!estaEn(nombres, s.nombre)) return;
    try {
      var cod = enviarAviso_(s.endpoint, mensaje);
      if (cod === 404 || cod === 410) muertas.push(s.endpoint);
    } catch (e) { /* se intenta en la próxima */ }
  });
  if (muertas.length) escribirAvisos_(ss, subs.filter(function (s) { return muertas.indexOf(s.endpoint) < 0; }));
}

function probarAviso(endpoint) {
  endpoint = String(endpoint || '');
  var ss = libro_();
  var esta = leerAvisos_(ss).some(function (a) { return a.endpoint === endpoint; });
  if (!esta) throw new Error('Primero activa los avisos en este teléfono.');
  var cache = CacheService.getScriptCache(), k = 'prueba:' + claveCola_(endpoint);
  if (cache.get(k)) throw new Error('Espera un minuto antes de probar otra vez.');
  cache.put(k, '1', 60);
  var cod = enviarAviso_(endpoint, { titulo: 'Así suenan los avisos', texto: 'Te avisaré 30 minutos antes de la hora de cada tarea tuya.' });
  if (cod >= 300) throw new Error('El servicio de avisos respondió ' + cod + '. Desactiva y vuelve a activar los avisos.');
  return true;
}

// Se ejecuta sola cada 5 minutos: avisa 30 minutos antes y a la hora límite de cada tarea pendiente.
function revisarAvisos() {
  var ahora = Date.now();
  if (ahora > Date.UTC(2027, 0, 2, 12)) { borrarRevisionAvisos_(); return; }
  var ss = libro_(), props = PropertiesService.getScriptProperties();
  leer_(ss).forEach(function (c) {
    var L = limiteMs(c);
    if (!L || !c.personas.length || c.hechoPor) return;
    var etapas = [
      { t: L - 30 * 60000, tipo: 'antes', titulo: 'En 30 minutos: ' + c.nombre, texto: 'Hasta las ' + c.hora + '. ' + (c.pasos.length ? 'Checks listos: ' + pasosListos(c) + ' de ' + c.pasos.length + '.' : (c.descripcion || '')) },
      { t: L, tipo: 'hora', titulo: 'Es la hora: ' + c.nombre, texto: 'Si ya está lista, márcala como hecha en la app.' }
    ];
    etapas.forEach(function (et) {
      var marca = 'av:' + c.id + ':' + c.fecha + ' ' + c.hora + ':' + et.tipo;
      if (ahora < et.t || ahora > et.t + 20 * 60000 || props.getProperty(marca)) return;
      props.setProperty(marca, '1');
      avisarA_(ss, c.personas, { titulo: et.titulo, texto: et.texto, id: c.id });
    });
  });
}

function activarRevisionAvisos_() {
  var props = PropertiesService.getScriptProperties();
  if (props.getProperty('REVISION_ACTIVA')) return;
  try {
    var ya = ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === 'revisarAvisos'; });
    if (!ya) ScriptApp.newTrigger('revisarAvisos').timeBased().everyMinutes(5).create();
    props.setProperty('REVISION_ACTIVA', '1');
  } catch (e) { /* si falla, ejecuta instalarAvisos desde el editor */ }
}
function borrarRevisionAvisos_() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'revisarAvisos') ScriptApp.deleteTrigger(t); });
  PropertiesService.getScriptProperties().deleteProperty('REVISION_ACTIVA');
}

// Si los avisos no llegan a la hora, elige esta función en el editor y toca Ejecutar.
function instalarAvisos() {
  PropertiesService.getScriptProperties().deleteProperty('REVISION_ACTIVA');
  activarRevisionAvisos_();
  Logger.log('Revisión de avisos activa: ' + ScriptApp.getProjectTriggers().length + ' activador(es).');
}

// Opcional: ejecútala desde el editor para ver el enlace de la planilla.
function verPlanilla() {
  Logger.log(libro_().getUrl());
}
