// =====================================================================
//  Servidor (Google Apps Script)
//  Cualquiera que tenga el enlace de la app puede crear un evento y queda como su administrador.
//  Cada evento tiene su enlace de invitación, sus usuarios, sus tareas y sus avisos.
//  Las contraseñas se crean en la app y se guardan solo como resumen (hash).
// =====================================================================

var TITULO_APP = 'Organizador de festividades';
var NOMBRE_PLANILLA = 'Organizador de festividades · datos (nueva)';
var PROP_PLANILLA = 'PLANILLA_V3';   // planilla nueva: la app parte de cero (la anterior queda en tu Drive)
var HOJA = 'Tareas';
var HOJA_EVENTOS = 'Eventos';
var HOJA_USUARIOS = 'Usuarios';      // nombres y WhatsApp: los números solo los ve el administrador del evento
var HOJA_HISTORIAL = 'Historial';
var HOJA_AVISOS = 'Avisos';          // teléfonos con la app instalada y avisos activados
var URL_APP_INSTALABLE = 'https://djinnolanger.github.io/organizador-de-festividades/';
var COLUMNAS = ['id', 'orden', 'nombre', 'descripcion', 'fecha', 'hora', 'cupos', 'personas', 'hechoPor', 'hechoEn', 'calificaciones', 'pasos', 'creadaPor', 'grupo', 'momento', 'minimo', 'evento', 'estado'];
var COL_EVENTOS = ['id', 'nombre', 'desde', 'hasta', 'hora', 'descripcion', 'admin', 'claveAdmin', 'creado', 'inscripcion'];
var COL_USUARIOS = ['evento', 'id', 'nombre', 'whatsapp', 'token', 'estado', 'creado', 'origen'];
var COL_HISTORIAL = ['fecha', 'qué pasó', 'evento'];
var COL_AVISOS = ['evento', 'usuario', 'nombre', 'suscripcion', 'creado'];
var MAX_EVENTOS_HORA = 20;   // freno para que nadie llene la planilla creando eventos

function doGet(e) {
  var ss = libro_();
  activarRevisionAvisos_();
  var p = (e && e.parameter) || {};
  var ini = { e: limpiarId_(p.e), u: limpiarId_(p.u) };
  var ev = ini.e ? buscarEvento_(ss, ini.e) : null;
  return HtmlService.createHtmlOutput(HTML_APP.replace('"__INICIAL__"', JSON.stringify(ini)))
    .setTitle(ev ? ev.nombre : TITULO_APP)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

function limpiarId_(s) { return String(s || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40); }
function azar_(n) {
  var A = 'abcdefghijkmnpqrstuvwxyz23456789', s = '';
  var b = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, Utilities.getUuid() + Math.random() + Date.now());
  for (var i = 0; i < n; i++) s += A.charAt((b[i % b.length] & 255) % A.length);
  return s;
}

// ---------- Planilla ----------
function libro_() {
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty(PROP_PLANILLA), ss = null;
  if (id) { try { ss = SpreadsheetApp.openById(id); } catch (e) { ss = null; } }
  if (ss) return ss;
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    id = props.getProperty(PROP_PLANILLA);
    if (id) { try { ss = SpreadsheetApp.openById(id); } catch (e) { ss = null; } }
    if (!ss) {
      ss = SpreadsheetApp.create(NOMBRE_PLANILLA);
      ss.getSheets()[0].setName(HOJA);
      props.setProperty(PROP_PLANILLA, ss.getId());
    }
  } finally { lock.releaseLock(); }
  return ss;
}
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
function conLlave_(fn) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try { return fn(); } finally { lock.releaseLock(); }
}

// ---------- Eventos ----------
function leerEventos_(ss) {
  return filas_(hoja_(ss, HOJA_EVENTOS, COL_EVENTOS), COL_EVENTOS.length).filter(function (f) { return f[0]; }).map(function (f) {
    return { id: f[0], nombre: f[1], desde: f[2], hasta: f[3], hora: f[4], descripcion: f[5], admin: f[6], claveAdmin: f[7], creado: f[8], inscripcion: f[9] !== 'cerrada' };
  });
}
function escribirEventos_(ss, lista) {
  reescribir_(hoja_(ss, HOJA_EVENTOS, COL_EVENTOS), COL_EVENTOS.length, lista.map(function (v) {
    return [v.id, v.nombre, v.desde, v.hasta, v.hora || '', v.descripcion || '', v.admin || '', v.claveAdmin || '', v.creado || '', v.inscripcion === false ? 'cerrada' : 'abierta'];
  }));
}
function buscarEvento_(ss, id) {
  id = String(id || '');
  if (!id) return null;
  var ev = null;
  leerEventos_(ss).forEach(function (v) { if (v.id === id) ev = v; });
  return ev;
}
function eventoDe_(ss, id) {
  var ev = buscarEvento_(ss, id);
  if (!ev) throw new Error('No encontré ese evento. Revisa el enlace.');
  return ev;
}
function eventoPublico_(v) {
  return v ? { id: v.id, nombre: v.nombre, desde: v.desde, hasta: v.hasta, hora: v.hora, descripcion: v.descripcion, admin: v.admin, inscripcion: v.inscripcion } : null;
}
function revisarDatosEvento_(datos) {
  var nombre = limpiarTexto(datos.nombre, 80);
  if (!nombre) throw new Error('Escribe el nombre del evento.');
  var desde = limpiarTexto(datos.desde, 10), hasta = limpiarTexto(datos.hasta, 10) || desde;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(desde) || !/^\d{4}-\d{2}-\d{2}$/.test(hasta)) throw new Error('Elige el primer y el último día del evento.');
  var dias = Math.round((Date.UTC(+hasta.slice(0, 4), +hasta.slice(5, 7) - 1, +hasta.slice(8)) - Date.UTC(+desde.slice(0, 4), +desde.slice(5, 7) - 1, +desde.slice(8))) / 864e5) + 1;
  if (dias < 1) throw new Error('El último día no puede ser antes del primero.');
  if (dias > 5) throw new Error('El evento puede durar de 1 a 5 días.');
  var hora = limpiarTexto(datos.hora, 5);
  if (hora && !/^([01]\d|2[0-3]):[0-5]\d$/.test(hora)) throw new Error('La hora de inicio no es válida.');
  return { nombre: nombre, desde: desde, hasta: hasta, hora: hora, descripcion: limpiarTexto(datos.descripcion, 200) };
}
function revisarHorarios_(ev, d) {
  if (!ev || !d || !Array.isArray(d.horarios)) return;
  d.horarios.forEach(function (h) {
    if (h && h.fecha && (h.fecha < ev.desde || h.fecha > ev.hasta)) throw new Error('Cada horario debe caer entre los días del evento.');
  });
}

// Cualquiera con el enlace de la app crea un evento y queda como su administrador.
// datos: {nombre, desde, hasta, hora, descripcion, admin, clave}
function crearEvento(datos, ejemplos) {
  datos = datos || {};
  var d = revisarDatosEvento_(datos);
  var admin = limpiarNombre(datos.admin);
  if (!admin) throw new Error('Escribe tu nombre: quedarás como administrador del evento.');
  var clave = String(datos.clave || '');
  if (clave.length < 6 || clave.length > 60) throw new Error('La contraseña debe tener entre 6 y 60 caracteres.');
  var cache = CacheService.getScriptCache(), n = Number(cache.get('creados') || 0);
  if (n >= MAX_EVENTOS_HORA) throw new Error('Se crearon muchos eventos en poco rato. Intenta en una hora.');
  cache.put('creados', String(n + 1), 3600);
  var ss = libro_();
  var ev = { id: 'e' + azar_(11), nombre: d.nombre, desde: d.desde, hasta: d.hasta, hora: d.hora, descripcion: d.descripcion,
    admin: admin, claveAdmin: resumenClave_(clave), creado: new Date().toISOString(), inscripcion: true };
  var token = conLlave_(function () {
    var evs = leerEventos_(ss); evs.push(ev); escribirEventos_(ss, evs);
    var u = nuevoUsuario_(ev.id, admin, '', 'admin');
    var us = leerUsuarios_(ss); us.push(u); escribirUsuarios_(ss, us);
    if (ejemplos) escribirEvento_(ss, ev.id, ordenarComisiones(comisionesIniciales(d.desde, d.hasta)));
    anotar_(ss, ev.id, admin + ' creó el evento «' + d.nombre + '»');
    return u.token;
  });
  activarRevisionAvisos_();
  var r = estadoPublico_(ss, ev.id, token);
  r.token = token;
  return r;
}

// El administrador cambia los datos del evento o cierra la inscripción con el enlace.
function guardarEvento(eventoId, usuario, clave, datos) {
  var ss = libro_();
  revisarAdmin_(ss, eventoId, usuario, clave);
  datos = datos || {};
  var d = revisarDatosEvento_(datos);
  conLlave_(function () {
    var evs = leerEventos_(ss);
    evs.forEach(function (v) {
      if (v.id !== eventoId) return;
      v.nombre = d.nombre; v.desde = d.desde; v.hasta = d.hasta; v.hora = d.hora; v.descripcion = d.descripcion;
      if (datos.inscripcion === true || datos.inscripcion === false) v.inscripcion = datos.inscripcion;
    });
    escribirEventos_(ss, evs);
    anotar_(ss, eventoId, 'Se cambiaron los datos del evento');
  });
  return estadoPublico_(ss, eventoId, '');
}

// ---------- Usuarios ----------
function leerUsuarios_(ss) {
  return filas_(hoja_(ss, HOJA_USUARIOS, COL_USUARIOS), COL_USUARIOS.length).filter(function (f) { return f[0] && f[1]; }).map(function (f) {
    return { evento: f[0], id: f[1], nombre: f[2], whatsapp: f[3], token: f[4], estado: f[5] || 'activo', creado: f[6], origen: f[7] };
  });
}
function escribirUsuarios_(ss, lista) {
  reescribir_(hoja_(ss, HOJA_USUARIOS, COL_USUARIOS), COL_USUARIOS.length, lista.map(function (u) {
    return [u.evento, u.id, u.nombre, u.whatsapp || '', u.token, u.estado || 'activo', u.creado || '', u.origen || ''];
  }));
}
function nuevoUsuario_(eventoId, nombre, whatsapp, origen) {
  return { evento: eventoId, id: 'u' + azar_(8), nombre: nombre, whatsapp: whatsapp || '', token: azar_(24), estado: 'activo', creado: new Date().toISOString(), origen: origen };
}
function usuariosDe_(ss, eventoId) { return leerUsuarios_(ss).filter(function (u) { return u.evento === eventoId; }); }
function usuarioPorToken_(ss, eventoId, token) {
  token = String(token || '');
  if (!token) return null;
  var r = null;
  usuariosDe_(ss, eventoId).forEach(function (u) { if (u.token === token) r = u; });
  return r;
}
function usuarioActivo_(ss, eventoId, token) {
  var u = usuarioPorToken_(ss, eventoId, token);
  if (!u) throw new Error('Primero regístrate con tu nombre en este evento.');
  if (u.estado === 'baja') throw new Error('Quedaste fuera de este evento. Habla con quien lo organiza.');
  return u;
}
function usuarioAdmin_(u) { return { id: u.id, nombre: u.nombre, whatsapp: u.whatsapp, estado: u.estado, creado: u.creado, origen: u.origen, token: u.token }; }

// Alguien abre el enlace de invitación y escribe su nombre (y, si quiere, su WhatsApp).
function registrar(eventoId, nombre, telefono) {
  var ss = libro_(), ev = eventoDe_(ss, eventoId);
  nombre = limpiarNombre(nombre);
  if (!nombre) throw new Error('Escribe tu nombre.');
  var tel = normalizarTelefono(telefono);
  if (!ev.inscripcion) throw new Error('La inscripción con el enlace está cerrada. Pide tu enlace personal a quien organiza.');
  var cache = CacheService.getScriptCache(), k = 'reg:' + ev.id, n = Number(cache.get(k) || 0);
  if (n >= 60) throw new Error('Muchas inscripciones seguidas. Intenta en unos minutos.');
  cache.put(k, String(n + 1), 600);
  return conLlave_(function () {
    var us = leerUsuarios_(ss), igual = null;
    us.forEach(function (u) { if (u.evento === ev.id && mismoNombre(u.nombre, nombre)) igual = u; });
    if (igual && igual.estado === 'baja') throw new Error('Ese nombre fue dado de baja en este evento. Habla con quien lo organiza.');
    if (igual) throw new Error('Ya hay alguien registrado como ' + igual.nombre + '. Si eres tú en otro teléfono, pide tu enlace personal a quien organiza; si no, agrega tu apellido.');
    var u = nuevoUsuario_(ev.id, nombre, tel, 'enlace');
    us.push(u); escribirUsuarios_(ss, us);
    anotar_(ss, ev.id, nombre + ' se registró');
    return { token: u.token, nombre: u.nombre };
  });
}

// Cada uno puede poner o cambiar su WhatsApp.
function guardarMiWhatsApp(eventoId, token, telefono) {
  var ss = libro_();
  var yo = usuarioActivo_(ss, eventoId, token);
  var tel = normalizarTelefono(telefono);
  conLlave_(function () {
    var us = leerUsuarios_(ss);
    us.forEach(function (u) { if (u.evento === eventoId && u.id === yo.id) u.whatsapp = tel; });
    escribirUsuarios_(ss, us);
  });
  return true;
}

// Solo el administrador del evento ve el listado completo, con los WhatsApp.
function obtenerUsuarios(eventoId, usuario, clave) {
  var ss = libro_();
  revisarAdmin_(ss, eventoId, usuario, clave);
  return usuariosDe_(ss, eventoId).map(usuarioAdmin_);
}

// El administrador da de alta a alguien; esa persona entra con su enlace personal.
function altaUsuario(eventoId, usuario, clave, nombre, telefono) {
  var ss = libro_();
  revisarAdmin_(ss, eventoId, usuario, clave);
  nombre = limpiarNombre(nombre);
  if (!nombre) throw new Error('Escribe el nombre.');
  var tel = normalizarTelefono(telefono);
  conLlave_(function () {
    var us = leerUsuarios_(ss), igual = null;
    us.forEach(function (u) { if (u.evento === eventoId && mismoNombre(u.nombre, nombre)) igual = u; });
    if (igual && igual.estado !== 'baja') throw new Error(igual.nombre + ' ya está en el evento.');
    if (igual) { igual.estado = 'activo'; if (tel) igual.whatsapp = tel; }
    else us.push(nuevoUsuario_(eventoId, nombre, tel, 'admin'));
    escribirUsuarios_(ss, us);
    anotar_(ss, eventoId, nombre + (igual ? ' volvió al evento' : ' fue agregado al evento'));
  });
  return usuariosDe_(ss, eventoId).map(usuarioAdmin_);
}

// Dar de baja: no puede anotarse ni marcar nada, y sale de las tareas que no están listas.
function bajaUsuario(eventoId, usuario, clave, idUsuario) {
  var ss = libro_();
  var ev = revisarAdmin_(ss, eventoId, usuario, clave);
  conLlave_(function () {
    var us = leerUsuarios_(ss), quien = null;
    us.forEach(function (u) { if (u.evento === eventoId && u.id === idUsuario) quien = u; });
    if (!quien) throw new Error('No encontré a esa persona.');
    if (mismoNombre(quien.nombre, ev.admin)) throw new Error('No puedes darte de baja a ti mismo, porque administras el evento.');
    quien.estado = 'baja';
    escribirUsuarios_(ss, us);
    var lista = leer_(ss, eventoId);
    lista.forEach(function (c) { if (!c.hechoPor) c.personas = c.personas.filter(function (p) { return !mismoNombre(p, quien.nombre); }); });
    escribirEvento_(ss, eventoId, lista);
    escribirAvisos_(ss, leerAvisos_(ss).filter(function (a) { return !(a.evento === eventoId && a.usuario === quien.id); }));
    anotar_(ss, eventoId, quien.nombre + ' fue dado de baja');
  });
  return usuariosDe_(ss, eventoId).map(usuarioAdmin_);
}

// Enlace personal nuevo (por ejemplo, si alguien perdió el suyo o se lo pasó a otra persona).
function nuevoEnlaceUsuario(eventoId, usuario, clave, idUsuario) {
  var ss = libro_();
  revisarAdmin_(ss, eventoId, usuario, clave);
  conLlave_(function () {
    var us = leerUsuarios_(ss), ok = false;
    us.forEach(function (u) { if (u.evento === eventoId && u.id === idUsuario) { u.token = azar_(24); ok = true; } });
    if (!ok) throw new Error('No encontré a esa persona.');
    escribirUsuarios_(ss, us);
  });
  return usuariosDe_(ss, eventoId).map(usuarioAdmin_);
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
  reescribir_(hoja_(ss, HOJA, COLUMNAS), COLUMNAS.length, otras.concat(listaEvento).map(function (c) {
    return [c.id, String(c.orden), c.nombre, c.descripcion, c.fecha, c.hora, String(c.cupos), c.personas.join(', '),
            c.hechoPor, c.hechoEn, JSON.stringify(c.votos), JSON.stringify(c.pasos || []), c.creadaPor, c.grupo || c.id,
            momentoDe(c.momento, c.hora), String(c.minimo || 0), c.evento, NOMBRE_ESTADO[estadoDe(c)]];
  }));
}
function anotar_(ss, eventoId, texto) {
  var h = hoja_(ss, HOJA_HISTORIAL, COL_HISTORIAL);
  h.getRange(h.getLastRow() + 1, 1, 1, 3).setNumberFormat('@').setValues([[new Date().toISOString(), texto, eventoId]]);
  if (h.getLastRow() > 3000) h.deleteRows(2, h.getLastRow() - 2500);
}
function historial_(ss, eventoId, max) {
  return filas_(hoja_(ss, HOJA_HISTORIAL, COL_HISTORIAL), 3).filter(function (f) { return f[2] === eventoId; })
    .slice(-max).reverse().map(function (f) { return { en: f[0], texto: f[1] }; });
}

function estadoPublico_(ss, eventoId, token) {
  var ev = buscarEvento_(ss, eventoId);
  var u = ev ? usuarioPorToken_(ss, ev.id, token) : null;
  return {
    evento: eventoPublico_(ev),
    comisiones: ev ? leer_(ss, ev.id) : [], historial: ev ? historial_(ss, ev.id, 25) : [],
    yo: u && u.estado !== 'baja' ? { id: u.id, nombre: u.nombre, whatsapp: !!u.whatsapp } : null,
    deBaja: !!(u && u.estado === 'baja'),
    url: ScriptApp.getService().getUrl(), ahora: new Date().toISOString(), appInstalable: URL_APP_INSTALABLE
  };
}

// Lo llama la página para leer todo de un evento (token: quién es este teléfono).
function obtenerEstado(eventoId, token) {
  return estadoPublico_(libro_(), String(eventoId || ''), token);
}

// Lo llama la página para hacer un cambio. Uno a la vez, para que nadie pise a otro.
function ejecutar(accion) {
  accion = accion || {};
  var ss = libro_();
  var ev = eventoDe_(ss, accion.evento);
  var tipo = accion.tipo, esAdmin = false, token = accion.token;
  delete accion.token;
  if (tipo === 'guardar' || tipo === 'borrar' || tipo === 'asignar' || tipo === 'quitarPersona') {
    revisarAdmin_(ss, ev.id, accion.usuario, accion.clave);
    esAdmin = true;
    accion.nombre = ev.admin;
    if (tipo === 'asignar') {
      var activo = null;
      usuariosDe_(ss, ev.id).forEach(function (u) { if (u.estado !== 'baja' && mismoNombre(u.nombre, accion.persona)) activo = u; });
      if (!activo) throw new Error('Esa persona no está en la lista de usuarios del evento. Agrégala primero en «Usuarios».');
      accion.persona = activo.nombre;
    }
  } else {
    accion.nombre = usuarioActivo_(ss, ev.id, token).nombre;
  }
  delete accion.clave;
  if (tipo === 'guardar') revisarHorarios_(ev, accion.datos);
  var lista = conLlave_(function () {
    var l = leer_(ss, ev.id);
    var texto = aplicarAccion(l, accion, new Date().toISOString(), esAdmin);
    escribirEvento_(ss, ev.id, l);
    anotar_(ss, ev.id, texto);
    SpreadsheetApp.flush();
    return l;
  });
  if (tipo === 'calificar' && Number(accion.estrellas) > 0) {
    var cm = null;
    lista.forEach(function (x) { if (x.id === accion.id) cm = x; });
    var n = parseInt(accion.estrellas, 10), com = limpiarTexto(accion.comentario, 100);
    if (cm) try { avisarA_(ss, ev.id, cm.personas, { titulo: cm.nombre + ': ' + n + (n === 1 ? ' estrella' : ' estrellas'), texto: accion.nombre + (com ? ' dice: ' + com : ' calificó tu tarea.'), id: cm.id }); } catch (e) {}
  }
  return estadoPublico_(ss, ev.id, esAdmin ? '' : token);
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
function revisarAdmin_(ss, eventoId, usuario, clave) {
  var ev = eventoDe_(ss, eventoId);
  var cache = CacheService.getScriptCache(), llave = 'fallos:' + ev.id;
  if (Number(cache.get(llave) || 0) >= 5) throw new Error('Demasiados intentos equivocados. Espera 10 minutos.');
  if (ev.claveAdmin && mismoNombre(usuario || '', ev.admin) && resumenClave_(clave) === ev.claveAdmin) { cache.remove(llave); return ev; }
  cache.put(llave, String(Number(cache.get(llave) || 0) + 1), 600);
  throw new Error('Usuario o contraseña incorrectos.');
}
// Al entrar como administrador también se recupera su enlace personal, para usar la app como participante.
function entrarAdmin(eventoId, usuario, clave) {
  var ss = libro_(), ev = revisarAdmin_(ss, eventoId, usuario, clave), token = '';
  usuariosDe_(ss, ev.id).forEach(function (u) { if (mismoNombre(u.nombre, ev.admin) && u.estado !== 'baja') token = u.token; });
  return { ok: true, token: token, admin: ev.admin };
}
// Desde el inicio de la app: el administrador entra con su nombre y contraseña, sin tener el enlace del evento.
function entrarAdminInicio(usuario, clave) {
  var ss = libro_();
  usuario = limpiarNombre(usuario);
  if (!usuario || !clave) throw new Error('Escribe tu nombre y la contraseña.');
  var cache = CacheService.getScriptCache(), llave = 'fallosIni:' + claveNombre(usuario).slice(0, 60);
  if (Number(cache.get(llave) || 0) >= 5) throw new Error('Demasiados intentos equivocados. Espera 10 minutos.');
  var resumen = resumenClave_(clave), us = leerUsuarios_(ss), r = [];
  leerEventos_(ss).forEach(function (ev) {
    if (!ev.claveAdmin || !mismoNombre(usuario, ev.admin) || resumen !== ev.claveAdmin) return;
    var token = '';
    us.forEach(function (u) { if (u.evento === ev.id && mismoNombre(u.nombre, ev.admin) && u.estado !== 'baja') token = u.token; });
    r.push({ id: ev.id, nombre: ev.nombre, desde: ev.desde, hasta: ev.hasta, admin: ev.admin, token: token });
  });
  if (!r.length) { cache.put(llave, String(Number(cache.get(llave) || 0) + 1), 600); throw new Error('Usuario o contraseña incorrectos.'); }
  cache.remove(llave);
  return r;
}
function cambiarClave(eventoId, usuario, actual, nueva) {
  var ss = libro_();
  nueva = String(nueva || '');
  if (nueva.length < 6 || nueva.length > 60) throw new Error('La contraseña debe tener entre 6 y 60 caracteres.');
  revisarAdmin_(ss, eventoId, usuario, actual);
  conLlave_(function () {
    var evs = leerEventos_(ss);
    evs.forEach(function (v) { if (v.id === eventoId) v.claveAdmin = resumenClave_(nueva); });
    escribirEventos_(ss, evs);
  });
  return true;
}

// ---------- API para la app instalable (GitHub Pages) ----------
function funcionesApi_() {
  return { obtenerEstado: obtenerEstado, crearEvento: crearEvento, guardarEvento: guardarEvento, ejecutar: ejecutar,
    registrar: registrar, guardarMiWhatsApp: guardarMiWhatsApp,
    entrarAdmin: entrarAdmin, entrarAdminInicio: entrarAdminInicio, cambiarClave: cambiarClave,
    obtenerUsuarios: obtenerUsuarios, altaUsuario: altaUsuario, bajaUsuario: bajaUsuario, nuevoEnlaceUsuario: nuevoEnlaceUsuario,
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
    props.setProperty('VAPID_PUB', correcta);   // la pública guardada no calzaba: se corrige y los teléfonos se vuelven a suscribir solos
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
  return filas_(hoja_(ss, HOJA_AVISOS, COL_AVISOS), COL_AVISOS.length).filter(function (f) { return f[0] && f[3]; })
    .map(function (f) { return { evento: f[0], usuario: f[1], nombre: f[2], endpoint: f[3], creado: f[4] }; });
}
function escribirAvisos_(ss, lista) {
  reescribir_(hoja_(ss, HOJA_AVISOS, COL_AVISOS), COL_AVISOS.length, lista.map(function (a) { return [a.evento, a.usuario, a.nombre, a.endpoint, a.creado]; }));
}

// La app instalable avisa: "este teléfono es de Ana, en este evento, y quiere avisos".
function suscribir(eventoId, token, endpoint) {
  endpoint = String(endpoint || '');
  var ss = libro_(), u = usuarioActivo_(ss, eventoId, token);
  if (!SERVICIOS_PUSH.test(endpoint) || endpoint.length > 1000) throw new Error('Este navegador no entregó una suscripción válida.');
  conLlave_(function () {
    var lista = leerAvisos_(ss).filter(function (a) { return !(a.endpoint === endpoint && a.evento === eventoId); });
    lista.push({ evento: eventoId, usuario: u.id, nombre: u.nombre, endpoint: endpoint, creado: new Date().toISOString() });
    escribirAvisos_(ss, lista);
  });
  activarRevisionAvisos_();
  return true;
}
function desuscribir(endpoint) {
  var ss = libro_();
  conLlave_(function () { escribirAvisos_(ss, leerAvisos_(ss).filter(function (a) { return a.endpoint !== String(endpoint); })); });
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
  if (cod >= 300) cache.put('ultimoErrorPush', cod + ' ' + String(r.getContentText()).slice(0, 200), 3600);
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
  if (!leerAvisos_(ss).some(function (a) { return a.endpoint === endpoint; })) throw new Error('Primero activa los avisos en este teléfono.');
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
      var marca = 'av3:' + c.id + ':' + c.fecha + ' ' + c.hora + ':' + et.tipo;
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
  ScriptApp.getProjectTriggers().slice().forEach(function (t) { if (t.getHandlerFunction() === 'revisarAvisos') ScriptApp.deleteTrigger(t); });
  PropertiesService.getScriptProperties().deleteProperty('REVISION_ACTIVA');
}

// Si los avisos no llegan a la hora, elige esta función en el editor y toca Ejecutar.
function instalarAvisos() {
  PropertiesService.getScriptProperties().deleteProperty('REVISION_ACTIVA');
  activarRevisionAvisos_();
  Logger.log('Revisión de avisos activa: ' + ScriptApp.getProjectTriggers().length + ' activador(es).');
}
// Opcional: ejecútala desde el editor para ver el enlace de la planilla y los eventos creados.
function verPlanilla() {
  var ss = libro_();
  Logger.log(ss.getUrl());
  leerEventos_(ss).forEach(function (v) { Logger.log(v.nombre + ' · administra ' + v.admin + ' · ' + ScriptApp.getService().getUrl() + '?e=' + v.id); });
}
