// ============================================================
//  REGLAS DE LAS COMISIONES (las usa el servidor y el modo prueba)
// ============================================================

var LIMITES = { nombre: 40, comision: 60, descripcion: 200, comentario: 100, cupos: 30, paso: 80, pasos: 15, horarios: 20 };
var DIA_FIESTA = '2026-12-31';

var MOMENTOS = ['Desayuno', 'Almuerzo', 'Cena'];

// Desayuno, Almuerzo o Cena según lo que eligió el administrador, o según la hora.
function momentoDe(m, hora) {
  for (var i = 0; i < MOMENTOS.length; i++) if (String(m || '').toLowerCase() === MOMENTOS[i].toLowerCase()) return MOMENTOS[i];
  var h = parseInt(String(hora || '').split(':')[0], 10);
  if (isNaN(h)) return 'Cena';
  return h >= 5 && h < 11 ? 'Desayuno' : h >= 11 && h < 17 ? 'Almuerzo' : 'Cena';
}

// Día al que pertenece en la lista: una cena que termina de madrugada (antes de las 5) cuenta como la noche anterior.
function diaDeGrupo(c) {
  var f = c.fecha || DIA_FIESTA;
  if (c.hora && c.hora < '05:00' && momentoDe(c.momento, c.hora) === 'Cena') return sumarDia(f, -1);
  return f;
}

function sumarDia(f, n) {
  var d = new Date(Date.UTC(+f.slice(0, 4), +f.slice(5, 7) - 1, +f.slice(8, 10) + n));
  return d.toISOString().slice(0, 10);
}

// Ordena por día, luego Desayuno / Almuerzo / Cena, luego hora límite (sin hora al final).
function ordenarComisiones(lista) {
  lista.sort(function (a, b) {
    var fa = diaDeGrupo(a), fb = diaDeGrupo(b);
    if (fa !== fb) return fa < fb ? -1 : 1;
    var ma = MOMENTOS.indexOf(momentoDe(a.momento, a.hora)), mb = MOMENTOS.indexOf(momentoDe(b.momento, b.hora));
    if (ma !== mb) return ma - mb;
    var ha = (a.fecha || '') + (a.hora || '99'), hb = (b.fecha || '') + (b.hora || '99');
    if (ha !== hb) return ha < hb ? -1 : 1;
    return (a.orden || 0) - (b.orden || 0);
  });
  return lista;
}

function limpiarTexto(s, max) {
  return String(s == null ? '' : s).replace(/[\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
}

// Los nombres no llevan comas, porque en la planilla se separan con comas.
function limpiarNombre(s) {
  return limpiarTexto(String(s == null ? '' : s).replace(/[,;]/g, ' '), LIMITES.nombre);
}

function claveNombre(s) {
  return limpiarNombre(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

function mismoNombre(a, b) { return claveNombre(a) === claveNombre(b); }

function estaEn(lista, nombre) {
  for (var i = 0; i < lista.length; i++) if (mismoNombre(lista[i], nombre)) return true;
  return false;
}

// sin_gente | pendiente | hecha (por calificar) | calificada
function estadoDe(c) {
  if (!c.hechoPor) return c.personas.length ? 'pendiente' : 'sin_gente';
  return c.votos.length ? 'calificada' : 'hecha';
}

// Promedio de estrellas (1 a 5) con un decimal, o 0 si nadie ha calificado.
function promedioEstrellas(c) {
  if (!c.votos.length) return 0;
  var t = 0;
  for (var i = 0; i < c.votos.length; i++) t += Number(c.votos[i].estrellas) || 0;
  return Math.round(t / c.votos.length * 10) / 10;
}

var NOMBRE_ESTADO = {
  sin_gente: 'Sin gente', pendiente: 'Pendiente', hecha: 'Lista, por calificar', calificada: 'Calificada'
};

// WhatsApp: devuelve solo dígitos con código de país (Chile por defecto), o '' si viene vacío.
function normalizarTelefono(t) {
  var crudo = String(t == null ? '' : t).trim();
  if (!crudo) return '';
  var d = crudo.replace(/\D/g, '');
  if (crudo.charAt(0) !== '+' && d.indexOf('00') === 0) d = d.slice(2);
  else if (crudo.charAt(0) !== '+') {
    if (d.length === 9 && d.charAt(0) === '9') d = '56' + d;        // 9 1234 5678
    else if (d.length === 8) d = '569' + d;                          // 1234 5678
    else if (d.length === 10 && d.indexOf('09') === 0) d = '56' + d.slice(1);
  }
  if (d.length < 10 || d.length > 15) throw new Error('El número de WhatsApp no parece válido. Escríbelo así: +56 9 1234 5678');
  return d;
}

var ZONA_HORARIA = 'America/Santiago';

// Minutos de diferencia entre la hora de la zona y UTC en ese momento (Chile: -180 en verano, -240 en invierno).
function desfaseZona(ms, zona) {
  try {
    var p = {};
    new Intl.DateTimeFormat('en-US', { timeZone: zona || ZONA_HORARIA, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
      .formatToParts(new Date(ms)).forEach(function (x) { p[x.type] = x.value; });
    return Math.round((Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute) - Math.floor(ms / 60000) * 60000) / 60000);
  } catch (e) { return -180; }
}

// Día "2026-12-31" y hora "21:00" en Chile -> milisegundos.
function fechaHoraAMs(fecha, hora) {
  var f = String(fecha).split('-'), h = String(hora).split(':');
  var comoUtc = Date.UTC(+f[0], +f[1] - 1, +f[2], +h[0], +h[1]);
  var t = comoUtc - desfaseZona(comoUtc) * 60000;
  return comoUtc - desfaseZona(t) * 60000;
}

// Hora límite en milisegundos, o 0 si no tiene hora.
function limiteMs(c) {
  if (!c.hora) return 0;
  return fechaHoraAMs(c.fecha || DIA_FIESTA, c.hora);
}

function nuevaId() {
  return 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

// Micro tareas: [{id, texto, hechoPor, en}]
function pasosListos(c) {
  var n = 0;
  for (var i = 0; i < c.pasos.length; i++) if (c.pasos[i].hechoPor) n++;
  return n;
}

// Arma la lista de micro tareas desde los textos del administrador, sin perder los checks que ya estaban.
function armarPasos(textos, anteriores) {
  var out = [], vistos = {};
  (Array.isArray(textos) ? textos : String(textos || '').split('\n')).forEach(function (t) {
    t = limpiarTexto(String(t).replace(/^\s*[-•*·]\s*/, ''), LIMITES.paso);
    if (!t || vistos[t.toLowerCase()] || out.length >= LIMITES.pasos) return;
    vistos[t.toLowerCase()] = 1;
    var previo = null;
    (anteriores || []).forEach(function (p) { if (p.texto.toLowerCase() === t.toLowerCase()) previo = p; });
    out.push(previo ? { id: previo.id, texto: t, hechoPor: previo.hechoPor, en: previo.en }
                    : { id: 'p' + Math.random().toString(36).slice(2, 8), texto: t, hechoPor: '', en: '' });
  });
  return out;
}

function buscarComision(lista, id) {
  for (var i = 0; i < lista.length; i++) if (lista[i].id === id) return lista[i];
  throw new Error('Esa comisión ya no existe. Recarga la página.');
}

function comisionVacia() {
  return { id: '', orden: 0, nombre: '', descripcion: '', fecha: '', hora: '', cupos: 0, minimo: 0, personas: [], hechoPor: '', hechoEn: '', votos: [], pasos: [], creadaPor: '', grupo: '', momento: '' };
}

// Aplica una acción a la lista (la cambia) y devuelve el texto para el historial.
function aplicarAccion(lista, accion, ahoraIso, esAdmin) {
  accion = accion || {};
  var tipo = String(accion.tipo || '');
  var quien = limpiarNombre(accion.nombre);
  if (!quien) throw new Error('Escribe tu nombre antes de hacer cambios.');
  var c, i;

  if (tipo === 'guardar' || tipo === 'borrar' || tipo === 'asignar' || tipo === 'quitarPersona') {
    if (!esAdmin) throw new Error('Solo el administrador puede agregar, cambiar o borrar tareas.');
  }

  if (tipo === 'guardar') {
    var d = accion.datos || {};
    var nombre = limpiarTexto(d.nombre, LIMITES.comision);
    if (!nombre) throw new Error('La tarea necesita un nombre.');
    var desc = limpiarTexto(d.descripcion, LIMITES.descripcion);
    var cupos = Math.max(0, Math.min(LIMITES.cupos, parseInt(d.cupos, 10) || 0));
    var minimo = Math.max(0, Math.min(LIMITES.cupos, parseInt(d.minimo, 10) || 0));
    // Horarios: la misma tarea puede repetirse en varios días y horas.
    var horarios = [], vistos = {};
    (Array.isArray(d.horarios) ? d.horarios : [{ fecha: d.fecha, hora: d.hora }]).forEach(function (h) {
      var f = limpiarTexto(h && h.fecha, 10), hr = limpiarTexto(h && h.hora, 5);
      if (!f && !hr) return;
      if (f && !/^\d{4}-\d{2}-\d{2}$/.test(f)) throw new Error('Un día no es válido.');
      if (hr && !/^([01]\d|2[0-3]):[0-5]\d$/.test(hr)) throw new Error('Una hora no es válida. Usa el formato 21:00.');
      if (!f) f = DIA_FIESTA;
      var clave = f + ' ' + hr + ' ' + momentoDe(h && h.momento, hr);
      if (vistos[clave]) return;
      vistos[clave] = 1;
      var cp = h.cupos === '' || h.cupos == null ? cupos : Math.max(0, Math.min(LIMITES.cupos, parseInt(h.cupos, 10) || 0));
      var mn = h.minimo === '' || h.minimo == null ? minimo : Math.max(0, Math.min(LIMITES.cupos, parseInt(h.minimo, 10) || 0));
      if (cp && mn > cp) throw new Error('El mínimo de personas no puede ser mayor que el máximo.');
      horarios.push({ fecha: f, hora: hr, cupos: cp, minimo: mn, momento: momentoDe(h.momento, hr) });
    });
    if (horarios.length > LIMITES.horarios) throw new Error('Una tarea puede tener hasta ' + LIMITES.horarios + ' horarios.');
    if (!horarios.length) horarios.push({ fecha: limpiarTexto(d.fecha, 10) || DIA_FIESTA, hora: '', cupos: cupos, minimo: cupos && minimo > cupos ? cupos : minimo, momento: momentoDe(d.momento, '') });
    var grupo = d.grupo ? String(d.grupo) : '';
    var existentes = grupo ? lista.filter(function (x) { return (x.grupo || x.id) === grupo; }) : [];
    if (grupo && !existentes.length) throw new Error('Esa tarea ya no existe. Recarga la página.');
    if (!grupo) grupo = nuevaId();
    var orden = 0;
    for (i = 0; i < lista.length; i++) orden = Math.max(orden, lista[i].orden || 0);
    var usados = [];
    horarios.forEach(function (h) {
      var x = null;
      existentes.forEach(function (e) { if (!x && usados.indexOf(e) < 0 && e.fecha === h.fecha && e.hora === h.hora && momentoDe(e.momento, e.hora) === h.momento) x = e; });
      existentes.forEach(function (e) { if (!x && usados.indexOf(e) < 0 && e.fecha === h.fecha && e.hora === h.hora) x = e; });
      if (!x) existentes.forEach(function (e) { if (!x && usados.indexOf(e) < 0 && existentes.length === 1 && horarios.length === 1) x = e; });
      if (!x) {
        x = comisionVacia();
        x.id = nuevaId() + usados.length; x.orden = ++orden; x.creadaPor = quien; x.grupo = grupo;
        lista.push(x);
      }
      usados.push(x);
      x.grupo = grupo; x.nombre = nombre; x.descripcion = desc; x.cupos = h.cupos; x.minimo = h.minimo; x.fecha = h.fecha; x.hora = h.hora; x.momento = h.momento;
      x.pasos = armarPasos(d.pasos, x.pasos);
      if (x.hechoPor && pasosListos(x) < x.pasos.length) { x.hechoPor = ''; x.hechoEn = ''; }
    });
    existentes.forEach(function (e) { if (usados.indexOf(e) < 0) lista.splice(lista.indexOf(e), 1); });
    ordenarComisiones(lista);
    var n = horarios.length > 1 ? ' (' + horarios.length + ' horarios)' : '';
    return (existentes.length ? 'El administrador cambió la tarea «' : 'El administrador agregó la tarea «') + nombre + '»' + n;
  }

  if (tipo === 'borrar' && accion.grupo) {
    var g = String(accion.grupo), antes = lista.length, nom = '';
    for (i = lista.length - 1; i >= 0; i--) if ((lista[i].grupo || lista[i].id) === g) { nom = lista[i].nombre; lista.splice(i, 1); }
    if (lista.length === antes) throw new Error('Esa tarea ya no existe. Recarga la página.');
    return 'El administrador borró la tarea «' + nom + '» en todos sus horarios';
  }

  c = buscarComision(lista, String(accion.id || ''));

  if (tipo === 'borrar') {
    lista.splice(lista.indexOf(c), 1);
    return 'El administrador borró «' + c.nombre + '»' + (c.hora ? ' de las ' + c.hora : '');
  }
  if (tipo === 'asignar') {
    var persona = limpiarNombre(accion.persona);
    if (!persona) throw new Error('Escribe el nombre de la persona.');
    if (estaEn(c.personas, persona)) throw new Error(persona + ' ya está en «' + c.nombre + '».');
    if (c.cupos && c.personas.length >= c.cupos) throw new Error('«' + c.nombre + '» ya tiene su cupo completo. Sube el máximo para agregar a alguien más.');
    c.personas.push(persona);
    return 'El administrador agregó a ' + persona + ' en «' + c.nombre + '»' + (c.hora ? ' (' + c.fecha + ' ' + c.hora + ')' : '');
  }
  if (tipo === 'quitarPersona') {
    var fuera = limpiarNombre(accion.persona);
    if (!estaEn(c.personas, fuera)) throw new Error(fuera + ' no está en «' + c.nombre + '».');
    c.personas = c.personas.filter(function (p) { return !mismoNombre(p, fuera); });
    if (!c.personas.length) { c.hechoPor = ''; c.hechoEn = ''; }
    return 'El administrador sacó a ' + fuera + ' de «' + c.nombre + '»' + (c.hora ? ' (' + c.fecha + ' ' + c.hora + ')' : '');
  }
  if (tipo === 'anotar') {
    if (estaEn(c.personas, quien)) throw new Error('Ya estás en «' + c.nombre + '».');
    if (c.cupos && c.personas.length >= c.cupos) throw new Error('«' + c.nombre + '» ya tiene su cupo completo (' + c.cupos + (c.cupos === 1 ? ' persona' : ' personas') + ').');
    c.personas.push(quien);
    return quien + ' se anotó en «' + c.nombre + '»';
  }
  if (tipo === 'salir') {
    if (!estaEn(c.personas, quien)) throw new Error('No estás en «' + c.nombre + '».');
    c.personas = c.personas.filter(function (p) { return !mismoNombre(p, quien); });
    if (!c.personas.length) { c.hechoPor = ''; c.hechoEn = ''; c.votos = []; }
    return quien + ' salió de «' + c.nombre + '»';
  }
  if (tipo === 'paso') {
    if (!estaEn(c.personas, quien)) throw new Error('Solo quienes están en «' + c.nombre + '» pueden marcar sus checks.');
    var paso = null;
    for (i = 0; i < c.pasos.length; i++) if (c.pasos[i].id === String(accion.paso)) paso = c.pasos[i];
    if (!paso) throw new Error('Esa micro tarea ya no existe. Recarga la página.');
    if (accion.ok) {
      paso.hechoPor = quien; paso.en = ahoraIso;
      if (!c.hechoPor && pasosListos(c) === c.pasos.length) {
        c.hechoPor = quien; c.hechoEn = ahoraIso;
        return quien + ' marcó «' + paso.texto + '» y terminó «' + c.nombre + '»';
      }
      return quien + ' marcó «' + paso.texto + '» en «' + c.nombre + '»';
    }
    paso.hechoPor = ''; paso.en = '';
    c.hechoPor = ''; c.hechoEn = '';
    return quien + ' desmarcó «' + paso.texto + '» en «' + c.nombre + '»';
  }
  if (tipo === 'hecho') {   // para tareas sin micro tareas
    if (!estaEn(c.personas, quien)) throw new Error('Solo quienes están en «' + c.nombre + '» pueden marcarla como hecha.');
    if (pasosListos(c) < c.pasos.length) throw new Error('Faltan ' + (c.pasos.length - pasosListos(c)) + ' checks por marcar en «' + c.nombre + '».');
    c.hechoPor = quien; c.hechoEn = ahoraIso;
    return quien + ' marcó «' + c.nombre + '» como hecha';
  }
  if (tipo === 'deshacer') {
    if (!estaEn(c.personas, quien)) throw new Error('Solo quienes están en «' + c.nombre + '» pueden cambiarla.');
    c.hechoPor = ''; c.hechoEn = '';
    return quien + ' volvió a dejar «' + c.nombre + '» como pendiente';
  }
  if (tipo === 'calificar') {
    if (!c.hechoPor) throw new Error('«' + c.nombre + '» todavía no está terminada.');
    if (estaEn(c.personas, quien)) throw new Error('No puedes calificar tu propia tarea. Le toca a otra persona.');
    var estrellas = parseInt(accion.estrellas, 10) || 0;
    if (estrellas < 0 || estrellas > 5) throw new Error('La calificación va de 1 a 5 estrellas.');
    c.votos = c.votos.filter(function (v) { return !mismoNombre(v.nombre, quien); });
    if (!estrellas) return quien + ' quitó su calificación de «' + c.nombre + '»';
    c.votos.push({ nombre: quien, estrellas: estrellas, comentario: limpiarTexto(accion.comentario, LIMITES.comentario), en: ahoraIso });
    return quien + ' le dio ' + estrellas + (estrellas === 1 ? ' estrella' : ' estrellas') + ' a «' + c.nombre + '»';
  }
  throw new Error('No entendí esa acción.');
}

// Tareas de ejemplo para partir; el administrador las cambia.
function comisionesIniciales(desde, hasta) {
  desde = desde || DIA_FIESTA; hasta = hasta || sumarDia(desde, 1);
  var dosDias = hasta > desde;
  var tarde = { '01:00': '23:00', '01:30': '23:30', '02:00': '23:50' };
  var base = [
    ['Bebidas y hielo', 'Que las bebidas estén heladas y haya hielo suficiente.', '2026-12-31', '20:00', 1, ['Comprar bebidas y jugos', 'Dejarlas en el refrigerador', 'Comprar o preparar hielo']],
    ['Música', 'Armar la lista de canciones para la noche.', '2026-12-31', '20:00', 1, ['Armar la lista de canciones', 'Probar el parlante', 'Dejar el cargador a mano']],
    ['Poner la mesa', 'Mantel, platos, cubiertos, copas y servilletas para todos.', '2026-12-31', '20:30', 2, ['Mantel', 'Platos y cubiertos', 'Copas y vasos', 'Servilletas', 'Sillas para todos']],
    ['Plato de fondo', 'Preparar la carne o el plato principal de la cena.', '2026-12-31', '21:00', 2, ['Comprar los ingredientes', 'Cocinar', 'Servir en fuentes']],
    ['Ensaladas y acompañamientos', 'Ensaladas, papas o arroz para acompañar.', '2026-12-31', '21:00', 2, ['Lavar y picar las verduras', 'Preparar las ensaladas', 'Preparar el acompañamiento caliente']],
    ['Postre', 'Preparar o traer el postre.', '2026-12-31', '22:30', 1, ['Preparar o comprar el postre', 'Platos y cucharas de postre']],
    ['Brindis y cábalas', 'Espumante para el brindis, las 12 uvas, lentejas y lo que haga falta para las cábalas.', '2026-12-31', '23:45', 1, ['Espumante helado', 'Copas listas', '12 uvas por persona', 'Lentejas', 'Maleta para la vuelta a la cuadra']],
    ['Lavar la loza', 'Lavar platos, ollas y copas después de la cena.', '2027-01-01', '01:00', 2, ['Platos y cubiertos', 'Copas', 'Ollas y fuentes']],
    ['Secar y guardar la loza', 'Secar y dejar todo en su lugar.', '2027-01-01', '01:30', 1, ['Secar todo', 'Guardar en su lugar']],
    ['Ordenar y limpiar al final', 'Basura, mesa y cocina ordenadas antes de irse.', '2027-01-01', '02:00', 2, ['Sacar la basura', 'Limpiar la mesa', 'Barrer']]
  ];
  return base.map(function (b, i) {
    var c = comisionVacia();
    var segundo = b[2] !== '2026-12-31';
    c.id = 'c' + (i + 1); c.orden = i + 1; c.nombre = b[0]; c.descripcion = b[1]; c.cupos = b[4]; c.minimo = 1; c.creadaPor = 'Inicio';
    c.fecha = segundo && dosDias ? sumarDia(desde, 1) : desde;
    c.hora = segundo && !dosDias ? tarde[b[3]] : b[3];
    c.grupo = c.id; c.momento = 'Cena';
    c.pasos = b[5].map(function (t, j) { return { id: 'p' + (i + 1) + '-' + (j + 1), texto: t, hechoPor: '', en: '' }; });
    return c;
  });
}

if (typeof module !== 'undefined') module.exports = { diaDeGrupo: diaDeGrupo, MOMENTOS: MOMENTOS, momentoDe: momentoDe, fechaHoraAMs: fechaHoraAMs, desfaseZona: desfaseZona, promedioEstrellas: promedioEstrellas, pasosListos: pasosListos, armarPasos: armarPasos, limiteMs: limiteMs, normalizarTelefono: normalizarTelefono, aplicarAccion: aplicarAccion, ordenarComisiones: ordenarComisiones, estadoDe: estadoDe, comisionesIniciales: comisionesIniciales, limpiarNombre: limpiarNombre, mismoNombre: mismoNombre, NOMBRE_ESTADO: NOMBRE_ESTADO };
