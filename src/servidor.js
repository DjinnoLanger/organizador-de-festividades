// ============================================================
//  ORGANIZADOR DE FESTIVIDADES · SERVIDOR (Google Apps Script)
//  Guarda todo en una planilla de Google que este mismo código
//  crea en tu Drive la primera vez que se abre.
//  Puede haber varios eventos; cada uno tiene su administrador.
// ============================================================

var TITULO_APP = 'Organizador de festividades';
var USUARIO_MASTER = 'Norambuena';   // administrador general: crea eventos y entra a todos
var HOJA = 'Comisiones';
var HOJA_HISTORIAL = 'Historial';
var HOJA_PARTICIPANTES = 'Participantes';   // nombres y WhatsApp: solo los ven los administradores
var HOJA_AVISOS = 'Avisos';                 // teléfonos con la app instalada y avisos activados
var HOJA_EVENTOS = 'Eventos';
// Dirección donde queda la app instalable (GitHub Pages). Cámbiala si usas otra.
var URL_APP_INSTALABLE = 'https://djinnolanger.github.io/organizador-de-festividades/';
var COLUMNAS = ['id', 'orden', 'nombre', 'descripcion', 'fecha', 'hora', 'cupos', 'personas', 'hechoPor', 'hechoEn', 'calificaciones', 'pasos', 'creadaPor', 'grupo', 'momento', 'minimo', 'evento', 'estado'];
var COL_EVENTOS = ['id', 'nombre', 'desde', 'hasta', 'hora', 'descripcion', 'admin', 'claveAdmin', 'creado'];
var COL_HISTORIAL = ['fecha', 'qué pasó', 'evento'];
var COL_PARTICIPANTES = ['nombre', 'whatsapp', 'actualizado', 'evento'];
var COL_AVISOS = ['nombre', 'suscripcion', 'creado', 'evento'];

function doGet(e) {
  var ss = libro_();
  activarRevisionAvisos_();
  var pedido = String((e && e.parameter && e.parameter.e) || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40);
  var ev = buscarEvento_(ss, resolverEvento_(ss, pedido));
  return HtmlService.createHtmlOutput(HTML_APP.replace('"__EVENTO_INICIAL__"', JSON.stringify(pedido)))
    .setTitle(ev ? ev.nombre : TITULO_APP)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

// ---------- Planilla ----------
function libro_() {
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty('PLANILLA_ID'), ss = null;
  if (id) { try { ss = SpreadsheetApp.openById(id); } catch (e) { ss = null; } }
  if (!ss) {
    var lock = LockService.getScriptLock();
    lock.waitLock(30000);
    try {
      id = props.getProperty('PLANILLA_ID');
      if (id) { try { ss = SpreadsheetApp.openById(id); } catch (e) { ss = null; } }
      if (!ss) {
        ss = SpreadsheetApp.create(TITULO_APP + ' · datos');
        ss.getSheets()[0].setName(HOJA);
        props.setProperty('PLANILLA_ID', ss.getId());
        props.setProperty('MIGRADO_EVENTOS', '1');
      }
    } finally { lock.releaseLock(); }
  }
  if (!props.getProperty('MIGRADO_EVENTOS')) migrar_(ss);
  return ss;
}

// Abre una hoja; si falta la crea, y deja sus encabezados al día.
function hoja_(ss, nombre, columnas) {
  var h = ss.getSheetByName(nombre);
  if (!h) { h = ss.insertSheet(nombre); h.setFrozenRows(1); }
  h.getRange(1, 1, 1, columnas.length).setValues([columnas]).setFontWeight('bold');
  return h;
}
function filas_(h, n) {
  var total = h.getLastRow() - 1;
  if (total < 1) return [];
  return h.getRange(2, 1, total, n).getDisplayValues();
}
function reescribir_(h, n, filas) {
  var viejas = Math.max(0, h.getLastRow() - 1);
  if (viejas) h.getRange(2, 1, viejas, n).clearContent();
  if (filas.length) h.getRange(2, 1, filas.length, n).setNumberFormat('@').setValues(filas);   // todo como texto: "21:00" no se vuelve hora
}

// Una sola vez: lo que se cargó cuando había un solo evento pasa a ser el primer evento.
function migrar_(ss) {
  var props = PropertiesService.getScriptProperties();
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    if (props.getProperty('MIGRADO_EVENTOS')) return;
    var viejo = null;
    try { viejo = JSON.parse(props.getProperty('EVENTO') || 'null'); } catch (e) { viejo = null; }
    var hc = ss.getSheetByName(HOJA);
    var hayTareas = hc && hc.getLastRow() > 1;
    if (viejo || hayTareas) {
      var hoy = Utilities.formatDate(new Date(), ZONA_HORARIA, 'yyyy-MM-dd');
      var id = 'e1';
      escribirEventos_(ss, [{ id: id, nombre: (viejo && viejo.nombre) || 'Mi evento', desde: (viejo && viejo.desde) || hoy, hasta: (viejo && viejo.hasta) || hoy,
        hora: (viejo && viejo.hora) || '', descripcion: (viejo && viejo.descripcion) || '', admin: USUARIO_MASTER, claveAdmin: '', creado: new Date().toISOString() }]);
      [[HOJA, COLUMNAS, COLUMNAS.indexOf('evento')], [HOJA_HISTORIAL, COL_HISTORIAL, 2], [HOJA_PARTICIPANTES, COL_PARTICIPANTES, 3], [HOJA_AVISOS, COL_AVISOS, 3]].forEach(function (x) {
        var h = ss.getSheetByName(x[0]);
        if (!h || h.getLastRow() < 2) return;
        if (x[0] === HOJA) {   // en la hoja vieja la columna "estado" estaba donde ahora va "evento"
          var filas = filas_(h, x[1].length).map(function (f) { if (f[0]) { f[x[2]] = id; } return f; });
          hoja_(ss, x[0], x[1]); reescribir_(h, x[1].length, filas);
        } else {
          var fs = filas_(h, x[1].length).map(function (f) { if (f[0] && !f[x[2]]) f[x[2]] = id; return f; });
          hoja_(ss, x[0], x[1]); reescribir_(h, x[1].length, fs);
        }
      });
    }
    props.deleteProperty('EVENTO');
    props.setProperty('MIGRADO_EVENTOS', '1');
  } finally { lock.releaseLock(); }
}

// ---------- Eventos ----------
function leerEventos_(ss) {
  return filas_(hoja_(ss, HOJA_EVENTOS, COL_EVENTOS), COL_EVENTOS.length).filter(function (f) { return f[0]; }).map(function (f) {
    return { id: f[0], nombre: f[1], desde: f[2], hasta: f[3], hora: f[4], descripcion: f[5], admin: f[6], claveAdmin: f[7], creado: f[8] };
  });
}
function escribirEventos_(ss, lista) {
  reescribir_(hoja_(ss, HOJA_EVENTOS, COL_EVENTOS), COL_EVENTOS.length, lista.map(function (v) {
    return [v.id, v.nombre, v.desde, v.hasta, v.hora || '', v.descripcion || '', v.admin || '', v.claveAdmin || '', v.creado || ''];
  }));
}
function buscarEvento_(ss, id) {
  if (!id) return null;
  var ev = null;
  leerEventos_(ss).forEach(function (v) { if (v.id === id) ev = v; });
  return ev;
}
// El evento pedido; si no se pidió ninguno y hay uno solo, ese.
function resolverEvento_(ss, pedido) {
  var evs = leerEventos_(ss);
  for (var i = 0; i < evs.length; i++) if (evs[i].id === pedido) return pedido;
  return evs.length === 1 ? evs[0].id : '';
}
function eventoPublico_(v) {
  return v ? { id: v.id, nombre: v.nombre, desde: v.desde, hasta: v.hasta, hora: v.hora, descripcion: v.descripcion, admin: v.admin } : null;
}

function revisarHorarios_(ev, d) {
  if (!ev || !d || !Array.isArray(d.horarios)) return;
  d.horarios.forEach(function (h) {
    if (h && h.fecha && (h.fecha < ev.desde || h.fecha > ev.hasta)) throw new Error('Cada horario debe caer entre los días del evento.');
  });
}

// Crea un evento (solo el administrador general) o cambia sus datos (también su propio administrador).
// datos.admin y datos.claveAdmin: usuario y contraseña del administrador de ese evento (los pone el administrador general).
function guardarEvento(usuario, clave, datos, ejemplos) {
  datos = datos || {};
  var ss = libro_();
  var rol = datos.id ? revisarAdmin_(ss, String(datos.id), usuario, clave) : (revisarMaster_(usuario, clave), 'master');
  var nombre = limpiarTexto(datos.nombre, 80);
  if (!nombre) throw new Error('Escribe el nombre del evento.');
  var desde = limpiarTexto(datos.desde, 10), hasta = limpiarTexto(datos.hasta, 10) || desde;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(desde) || !/^\d{4}-\d{2}-\d{2}$/.test(hasta)) throw new Error('Elige el primer y el último día del evento.');
  var dias = Math.round((Date.UTC(+hasta.slice(0, 4), +hasta.slice(5, 7) - 1, +hasta.slice(8)) - Date.UTC(+desde.slice(0, 4), +desde.slice(5, 7) - 1, +desde.slice(8))) / 864e5) + 1;
  if (dias < 1) throw new Error('El último día no puede ser antes del primero.');
  if (dias > 5) throw new Error('El evento puede durar de 1 a 5 días.');
  var hora = limpiarTexto(datos.hora, 5);
  if (hora && !/^([01]\d|2[0-3]):[0-5]\d$/.test(hora)) throw new Error('La hora de inicio no es válida.');
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var evs = leerEventos_(ss), ev = null;
    evs.forEach(function (v) { if (v.id === String(datos.id || '')) ev = v; });
    var nuevo = !ev;
    if (nuevo) { ev = { id: 'e' + nuevaId().slice(1, 9), creado: new Date().toISOString(), admin: '', claveAdmin: '' }; evs.push(ev); }
    ev.nombre = nombre; ev.desde = desde; ev.hasta = hasta; ev.hora = hora; ev.descripcion = limpiarTexto(datos.descripcion, 200);
    if (rol === 'master') {
      var admin = limpiarNombre(datos.admin) || ev.admin || USUARIO_MASTER;
      var cambiaAdmin = !mismoNombre(admin, ev.admin || '');
      var esMaster = mismoNombre(admin, USUARIO_MASTER);
      var nueva = String(datos.claveAdmin || '');
      if (nueva) {
        if (esMaster) throw new Error('El usuario ' + USUARIO_MASTER + ' ya usa su propia contraseña. Deja la contraseña vacía o elige otro usuario.');
        if (nueva.length < 6 || nueva.length > 60) throw new Error('La contraseña del administrador debe tener entre 6 y 60 caracteres.');
        ev.claveAdmin = resumenClave_(nueva);
      } else if (cambiaAdmin || nuevo) {
        if (!esMaster) throw new Error('Ponle una contraseña al administrador del evento.');
        ev.claveAdmin = '';
      }
      ev.admin = admin;
    }
    escribirEventos_(ss, evs);
    if (ejemplos && nuevo) escribirEvento_(ss, ev.id, ordenarComisiones(comisionesIniciales(desde, hasta)));
    anotar_(ss, ev.id, (nuevo ? 'Se creó el evento «' : 'Se cambiaron los datos del evento «') + nombre + '»');
  } finally { lock.releaseLock(); }
  activarRevisionAvisos_();
  return estadoPublico_(ss, ev.id);
}

// ---------- Tareas ----------
function leer_(ss, eventoId) {
  var lista = [];
  filas_(hoja_(ss, HOJA, COLUMNAS), COLUMNAS.length).forEach(function (f) {
    if (!f[0]) return;
    if (eventoId && f[16] !== eventoId) return;
    var votos = [], pasos = [];
    try { votos = JSON.parse(f[10] || '[]'); } catch (e) { votos = []; }
    try { pasos = JSON.parse(f[11] || '[]'); } catch (e) { pasos = []; }
    lista.push({
      id: f[0], orden: Number(f[1]) || 0, nombre: f[2], descripcion: f[3], fecha: f[4], hora: f[5],
      cupos: Number(f[6]) || 0,
      personas: f[7] ? f[7].split(',').map(function (p) { return p.trim(); }).filter(String) : [],
      hechoPor: f[8], hechoEn: f[9], votos: Array.isArray(votos) ? votos : [], pasos: Array.isArray(pasos) ? pasos : [],
      creadaPor: f[12], grupo: f[13] || f[0], momento: momentoDe(f[14], f[5]), minimo: Number(f[15]) || 0, evento: f[16]
    });
  });
  return ordenarComisiones(lista);
}

// Reemplaza las tareas de un evento sin tocar las de los demás.
function escribirEvento_(ss, eventoId, listaEvento) {
  var otras = leer_(ss, '').filter(function (c) { return c.evento !== eventoId; });
  listaEvento.forEach(function (c) { c.evento = eventoId; });
  var todas = otras.concat(listaEvento);
  reescribir_(hoja_(ss, HOJA, COLUMNAS), COLUMNAS.length, todas.map(function (c) {
    return [c.id, String(c.orden), c.nombre, c.descripcion, c.fecha, c.hora, String(c.cupos), c.personas.join(', '),
            c.hechoPor, c.hechoEn, JSON.stringify(c.votos), JSON.stringify(c.pasos || []), c.creadaPor, c.grupo || c.id,
            momentoDe(c.momento, c.hora), String(c.minimo || 0), c.evento, NOMBRE_ESTADO[estadoDe(c)]];
  }));
}

function anotar_(ss, eventoId, texto) {
  var h = hoja_(ss, HOJA_HISTORIAL, COL_HISTORIAL);
  h.getRange(h.getLastRow() + 1, 1, 1, 3).setNumberFormat('@').setValues([[new Date().toISOString(), texto, eventoId]]);
  if (h.getLastRow() > 800) h.deleteRows(2, h.getLastRow() - 600);
}
function historial_(ss, eventoId, max) {
  return filas_(hoja_(ss, HOJA_HISTORIAL, COL_HISTORIAL), 3).filter(function (f) { return f[2] === eventoId; })
    .slice(-max).reverse().map(function (f) { return { en: f[0], texto: f[1] }; });
}

function estadoPublico_(ss, eventoId) {
  var ev = buscarEvento_(ss, eventoId);
  return {
    evento: eventoPublico_(ev),
    eventos: leerEventos_(ss).map(function (v) { return { id: v.id, nombre: v.nombre, desde: v.desde, hasta: v.hasta }; }),
    comisiones: ev ? leer_(ss, ev.id) : [], historial: ev ? historial_(ss, ev.id, 25) : [],
    url: ScriptApp.getService().getUrl(), ahora: new Date().toISOString(), appInstalable: URL_APP_INSTALABLE,
    hayClave: !!PropertiesService.getScriptProperties().getProperty('CLAVE_ADMIN')
  };
}

// Lo llama la página para leer todo de un evento.
function obtenerEstado(eventoId) {
  var ss = libro_();
  return estadoPublico_(ss, resolverEvento_(ss, String(eventoId || '')));
}

// Lo llama la página para hacer un cambio. Uno a la vez, para que nadie pise a otro.
function ejecutar(accion) {
  accion = accion || {};
  var ss = libro_();
  var eid = resolverEvento_(ss, String(accion.evento || ''));
  var ev = buscarEvento_(ss, eid);
  if (!ev) throw new Error('Elige primero un evento.');
  var tipo = accion.tipo;
  var esAdmin = false;
  if (tipo === 'guardar' || tipo === 'borrar' || tipo === 'asignar' || tipo === 'quitarPersona') {
    revisarAdmin_(ss, eid, accion.usuario, accion.clave);
    esAdmin = true;
    accion.nombre = accion.nombre || limpiarNombre(accion.usuario) || USUARIO_MASTER;
  }
  delete accion.clave;
  if (tipo === 'guardar') revisarHorarios_(ev, accion.datos);
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  var lista;
  try {
    lista = leer_(ss, eid);
    var texto = aplicarAccion(lista, accion, new Date().toISOString(), esAdmin);
    escribirEvento_(ss, eid, lista);
    anotar_(ss, eid, texto);
    SpreadsheetApp.flush();
  } finally {
    lock.releaseLock();
  }
  if (tipo === 'calificar' && Number(accion.estrellas) > 0) {
    var cm = null;
    lista.forEach(function (x) { if (x.id === accion.id) cm = x; });
    var n = parseInt(accion.estrellas, 10), com = limpiarTexto(accion.comentario, 100);
    if (cm) try { avisarA_(ss, eid, cm.personas, { titulo: cm.nombre + ': ' + n + (n === 1 ? ' estrella' : ' estrellas'), texto: limpiarNombre(accion.nombre) + (com ? ' dice: ' + com : ' calificó tu tarea.'), id: cm.id }); } catch (e) {}
  }
  return estadoPublico_(ss, eid);
}

// ---------- Participantes y WhatsApp ----------
function leerParticipantes_(ss) {
  return filas_(hoja_(ss, HOJA_PARTICIPANTES, COL_PARTICIPANTES), 4).filter(function (f) { return f[0]; })
    .map(function (f) { return { nombre: f[0], whatsapp: f[1], actualizado: f[2], evento: f[3] }; });
}
function escribirParticipantes_(ss, lista) {
  reescribir_(hoja_(ss, HOJA_PARTICIPANTES, COL_PARTICIPANTES), 4, lista.map(function (p) { return [p.nombre, p.whatsapp, p.actualizado, p.evento]; }));
}

// Lo llama la página cuando alguien escribe su nombre y, si quiere, su WhatsApp.
function registrar(eventoId, nombre, telefono) {
  nombre = limpiarNombre(nombre);
  if (!nombre) throw new Error('Escribe tu nombre.');
  var tel = normalizarTelefono(telefono);
  if (!tel) return true;   // sin número no se guarda nada
  var ss = libro_();
  var eid = resolverEvento_(ss, String(eventoId || ''));
  if (!eid) throw new Error('Elige primero un evento.');
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var lista = leerParticipantes_(ss), ahora = new Date().toISOString(), hallado = false;
    lista.forEach(function (p) { if (p.evento === eid && mismoNombre(p.nombre, nombre)) { p.whatsapp = tel; p.actualizado = ahora; hallado = true; } });
    if (!hallado) lista.push({ nombre: nombre, whatsapp: tel, actualizado: ahora, evento: eid });
    escribirParticipantes_(ss, lista);
    return true;
  } finally { lock.releaseLock(); }
}

// Solo los administradores ven los números.
function obtenerParticipantes(eventoId, usuario, clave) {
  var ss = libro_();
  revisarAdmin_(ss, eventoId, usuario, clave);
  return leerParticipantes_(ss).filter(function (p) { return p.evento === eventoId; });
}

function borrarParticipante(eventoId, usuario, clave, nombre) {
  var ss = libro_();
  revisarAdmin_(ss, eventoId, usuario, clave);
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    escribirParticipantes_(ss, leerParticipantes_(ss).filter(function (p) { return !(p.evento === eventoId && mismoNombre(p.nombre, nombre)); }));
    return leerParticipantes_(ss).filter(function (p) { return p.evento === eventoId; });
  } finally { lock.releaseLock(); }
}

// ---------- Contraseñas ----------
// Se guardan solo como resumen (hash), nunca tal cual.
function resumenClave_(clave) {
  var props = PropertiesService.getScriptProperties();
  var sal = props.getProperty('SAL');
  if (!sal) { sal = Utilities.getUuid(); props.setProperty('SAL', sal); }
  var b = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, sal + '|' + String(clave), Utilities.Charset.UTF_8);
  return Utilities.base64Encode(b);
}

function contarFallo_(llave) {
  var cache = CacheService.getScriptCache();
  cache.put(llave, String(Number(cache.get(llave) || 0) + 1), 600);
}
function bloqueado_(llave) {
  if (Number(CacheService.getScriptCache().get(llave) || 0) >= 5) throw new Error('Demasiados intentos equivocados. Espera 10 minutos.');
}

function esMaster_(usuario, clave) {
  var guardada = PropertiesService.getScriptProperties().getProperty('CLAVE_ADMIN');
  return !!guardada && mismoNombre(usuario || '', USUARIO_MASTER) && resumenClave_(clave) === guardada;
}

function revisarMaster_(usuario, clave) {
  if (!PropertiesService.getScriptProperties().getProperty('CLAVE_ADMIN')) throw new Error('Primero hay que crear la contraseña del administrador general.');
  bloqueado_('fallos');
  if (!esMaster_(usuario, clave)) { contarFallo_('fallos'); throw new Error('Usuario o contraseña incorrectos.'); }
  CacheService.getScriptCache().remove('fallos');
  return 'master';
}

// Devuelve 'master' (administrador general) o 'evento' (administrador de ese evento).
function revisarAdmin_(ss, eventoId, usuario, clave) {
  var llave = 'fallos:' + String(eventoId || '');
  bloqueado_(llave);
  var rol = '';
  if (esMaster_(usuario, clave)) rol = 'master';
  else {
    var ev = buscarEvento_(ss, String(eventoId || ''));
    if (ev && ev.claveAdmin && mismoNombre(usuario || '', ev.admin) && resumenClave_(clave) === ev.claveAdmin) rol = 'evento';
  }
  if (rol) { CacheService.getScriptCache().remove(llave); return rol; }
  contarFallo_(llave);
  throw new Error('Usuario o contraseña incorrectos.');
}

// Contraseña del administrador general: se crea la primera vez, o se cambia con la actual.
function guardarClave(usuario, actual, nueva) {
  nueva = String(nueva || '');
  if (!mismoNombre(usuario || '', USUARIO_MASTER)) throw new Error('El administrador general es el usuario ' + USUARIO_MASTER + '.');
  if (nueva.length < 6 || nueva.length > 60) throw new Error('La contraseña debe tener entre 6 y 60 caracteres.');
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var props = PropertiesService.getScriptProperties();
    if (props.getProperty('CLAVE_ADMIN')) revisarMaster_(usuario, actual);
    props.setProperty('CLAVE_ADMIN', resumenClave_(nueva));
    return true;
  } finally { lock.releaseLock(); }
}

// El administrador de un evento cambia su propia contraseña.
function cambiarClaveEvento(eventoId, usuario, actual, nueva) {
  var ss = libro_();
  nueva = String(nueva || '');
  if (nueva.length < 6 || nueva.length > 60) throw new Error('La contraseña debe tener entre 6 y 60 caracteres.');
  if (revisarAdmin_(ss, eventoId, usuario, actual) === 'master') return guardarClave(usuario, actual, nueva);
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var evs = leerEventos_(ss);
    evs.forEach(function (v) { if (v.id === eventoId) v.claveAdmin = resumenClave_(nueva); });
    escribirEventos_(ss, evs);
    return true;
  } finally { lock.releaseLock(); }
}

function entrarAdmin(eventoId, usuario, clave) {
  var ss = libro_();
  if (!eventoId) return { rol: revisarMaster_(usuario, clave) };
  return { rol: revisarAdmin_(ss, String(eventoId), usuario, clave) };
}

// ---------- API para la app instalable (GitHub Pages) ----------
function funcionesApi_() {
  return { obtenerEstado: obtenerEstado, ejecutar: ejecutar, entrarAdmin: entrarAdmin, guardarClave: guardarClave,
    cambiarClaveEvento: cambiarClaveEvento, guardarEvento: guardarEvento, registrar: registrar,
    obtenerParticipantes: obtenerParticipantes, borrarParticipante: borrarParticipante,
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
// Base64 para URL hecho a mano: acepta bytes de 0 a 255 y también los de -128 a 127 que entrega Google.
function b64url_(bytes) {
  var A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_', out = '';
  for (var i = 0; i < bytes.length; i += 3) {
    var a = bytes[i] & 255, b = i + 1 < bytes.length ? bytes[i + 1] & 255 : 0, c = i + 2 < bytes.length ? bytes[i + 2] & 255 : 0;
    var n = (a << 16) | (b << 8) | c;
    out += A.charAt((n >> 18) & 63) + A.charAt((n >> 12) & 63);
    if (i + 1 < bytes.length) out += A.charAt((n >> 6) & 63);
    if (i + 2 < bytes.length) out += A.charAt(n & 63);
  }
  return out;
}
function textoABytes_(t) { return Utilities.newBlob(t).getBytes(); }

function clavesVapid_() {
  var props = PropertiesService.getScriptProperties();
  var d = props.getProperty('VAPID_D'), pub = props.getProperty('VAPID_PUB');
  if (d && pub) {
    var correcta = b64url_(P256.publica(d));
    if (correcta === pub) return { d: d, pub: pub };
    // La clave pública guardada no calzaba: se corrige y los teléfonos vuelven a activar los avisos solos.
    props.setProperty('VAPID_PUB', correcta);
    try { escribirAvisos_(libro_(), []); } catch (e) {}
    return { d: d, pub: correcta };
  }
  var semilla = [];
  for (var i = 0; i < 4; i++) semilla = semilla.concat(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, Utilities.getUuid() + Date.now() + Math.random()));
  var k = P256.crearClave(semilla);
  props.setProperty('VAPID_D', k.d);
  props.setProperty('VAPID_PUB', b64url_(k.pub));
  return { d: k.d, pub: b64url_(k.pub) };
}

function clavePublicaAvisos() { return clavesVapid_().pub; }

var SERVICIOS_PUSH = /^https:\/\/([a-z0-9-]+\.)*(fcm\.googleapis\.com|push\.services\.mozilla\.com|push\.apple\.com|notify\.windows\.com)\//;

function leerAvisos_(ss) {
  return filas_(hoja_(ss, HOJA_AVISOS, COL_AVISOS), 4).filter(function (f) { return f[0] && f[1]; })
    .map(function (f) { return { nombre: f[0], endpoint: f[1], creado: f[2], evento: f[3] }; });
}
function escribirAvisos_(ss, lista) {
  reescribir_(hoja_(ss, HOJA_AVISOS, COL_AVISOS), 4, lista.map(function (a) { return [a.nombre, a.endpoint, a.creado, a.evento]; }));
}

// La app instalable avisa: "este teléfono es de Ana, en este evento, y quiere avisos".
function suscribir(eventoId, nombre, endpoint) {
  nombre = limpiarNombre(nombre);
  endpoint = String(endpoint || '');
  if (!nombre) throw new Error('Escribe tu nombre antes de activar los avisos.');
  if (!SERVICIOS_PUSH.test(endpoint) || endpoint.length > 1000) throw new Error('Este navegador no entregó una suscripción válida.');
  var ss = libro_();
  var eid = resolverEvento_(ss, String(eventoId || ''));
  if (!eid) throw new Error('Elige primero un evento.');
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var lista = leerAvisos_(ss).filter(function (a) { return !(a.endpoint === endpoint && a.evento === eid); });
    lista.push({ nombre: nombre, endpoint: endpoint, creado: new Date().toISOString(), evento: eid });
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
    method: 'post', muteHttpExceptions: true,
    headers: { TTL: '3600', Urgency: 'high', Authorization: 'vapid t=' + jwtVapid_(aud) + ', k=' + clavesVapid_().pub }
  });
  var cod = r.getResponseCode();
  if (cod >= 300) CacheService.getScriptCache().put('ultimoErrorPush', cod + ' ' + String(r.getContentText()).slice(0, 200), 3600);
  return cod;
}

function avisarA_(ss, eventoId, nombres, mensaje) {
  var subs = leerAvisos_(ss), muertas = [];
  subs.forEach(function (s) {
    if (s.evento !== eventoId || !estaEn(nombres, s.nombre)) return;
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
  if (cod === 404 || cod === 410) { desuscribir(endpoint); throw new Error('Este teléfono tenía una suscripción vencida. Toca otra vez «Activar avisos con sonido».'); }
  if (cod >= 300) throw new Error('El servicio de avisos no aceptó el aviso (código ' + cod + '). Desactiva y vuelve a activar los avisos.');
  return true;
}

// Se ejecuta sola cada 5 minutos: avisa 30 minutos antes y a la hora límite de cada tarea pendiente.
function revisarAvisos() {
  var ahora = Date.now(), ss = libro_(), props = PropertiesService.getScriptProperties();
  var vigentes = leerEventos_(ss).filter(function (v) { return fechaHoraAMs(v.hasta, '23:59') + 864e5 > ahora; });
  if (!vigentes.length) { borrarRevisionAvisos_(); return; }
  var ids = vigentes.map(function (v) { return v.id; });
  leer_(ss, '').forEach(function (c) {
    var L = limiteMs(c);
    if (!L || !c.personas.length || c.hechoPor || ids.indexOf(c.evento) < 0) return;
    var etapas = [
      { t: L - 30 * 60000, tipo: 'antes', titulo: 'En 30 minutos: ' + c.nombre, texto: 'Hasta las ' + c.hora + '. ' + (c.pasos.length ? 'Checks listos: ' + pasosListos(c) + ' de ' + c.pasos.length + '.' : (c.descripcion || '')) },
      { t: L, tipo: 'hora', titulo: 'Es la hora: ' + c.nombre, texto: 'Si ya está lista, marca sus checks en la app.' }
    ];
    etapas.forEach(function (et) {
      var marca = 'av:' + c.id + ':' + c.fecha + ' ' + c.hora + ':' + et.tipo;
      if (ahora < et.t || ahora > et.t + 20 * 60000 || props.getProperty(marca)) return;
      props.setProperty(marca, '1');
      avisarA_(ss, c.evento, c.personas, { titulo: et.titulo, texto: et.texto, id: c.id });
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
