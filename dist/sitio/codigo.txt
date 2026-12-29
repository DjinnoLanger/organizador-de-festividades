// =====================================================================
//  Organizador de festividades
//  Pega TODO este archivo en Código.gs de script.google.com y
//  impleméntalo como aplicación web (o como versión nueva).
//  No contiene contraseñas: se crean dentro de la app.
// =====================================================================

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



// ============================================================
//  FIRMA ES256 (curva P-256) en JavaScript puro, para los avisos
//  push (VAPID). No usa servicios pagados ni claves escritas aquí:
//  el servidor crea su propia clave y la guarda en sus propiedades.
// ============================================================

var P256 = (function () {
  var p = BigInt('0xffffffff00000001000000000000000000000000ffffffffffffffffffffffff');
  var n = BigInt('0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551');
  var a = p - BigInt(3);
  var Gx = BigInt('0x6b17d1f2e12c4247f8bce6e563a440f277037d812deb33a0f4a13945d898c296');
  var Gy = BigInt('0x4fe342e2fe1a7f9b8ee7eb4a7c0f9e162bce33576b315ececbb6406837bf51f5');
  var ZERO = BigInt(0), ONE = BigInt(1), TWO = BigInt(2), THREE = BigInt(3), FOUR = BigInt(4), EIGHT = BigInt(8);

  function mod(x, m) { var r = x % m; return r < ZERO ? r + m : r; }
  function inv(x, m) {
    var a0 = mod(x, m), b0 = m, x0 = ONE, x1 = ZERO;
    while (b0 !== ZERO) { var q = a0 / b0, t = a0 - q * b0; a0 = b0; b0 = t; t = x0 - q * x1; x0 = x1; x1 = t; }
    return mod(x0, m);
  }
  // Coordenadas jacobianas [X, Y, Z]
  function dbl(P) {
    var X = P[0], Y = P[1], Z = P[2];
    if (Y === ZERO || Z === ZERO) return [ZERO, ONE, ZERO];
    var YY = mod(Y * Y, p), S = mod(FOUR * X * YY, p), ZZ = mod(Z * Z, p);
    var M = mod(THREE * (X - ZZ) * (X + ZZ), p);
    var X3 = mod(M * M - TWO * S, p);
    var Y3 = mod(M * (S - X3) - EIGHT * YY * YY, p);
    var Z3 = mod(TWO * Y * Z, p);
    return [X3, Y3, Z3];
  }
  function add(P, Q) {
    if (P[2] === ZERO) return Q; if (Q[2] === ZERO) return P;
    var Z1Z1 = mod(P[2] * P[2], p), Z2Z2 = mod(Q[2] * Q[2], p);
    var U1 = mod(P[0] * Z2Z2, p), U2 = mod(Q[0] * Z1Z1, p);
    var S1 = mod(P[1] * Q[2] * Z2Z2, p), S2 = mod(Q[1] * P[2] * Z1Z1, p);
    if (U1 === U2) return S1 === S2 ? dbl(P) : [ZERO, ONE, ZERO];
    var H = mod(U2 - U1, p), R = mod(S2 - S1, p), HH = mod(H * H, p), HHH = mod(H * HH, p), V = mod(U1 * HH, p);
    var X3 = mod(R * R - HHH - TWO * V, p);
    var Y3 = mod(R * (V - X3) - S1 * HHH, p);
    var Z3 = mod(H * P[2] * Q[2], p);
    return [X3, Y3, Z3];
  }
  function mul(k, P) {
    var R = [ZERO, ONE, ZERO], Q = P;
    while (k > ZERO) { if (k & ONE) R = add(R, Q); Q = dbl(Q); k >>= ONE; }
    return R;
  }
  function afin(P) {
    var zi = inv(P[2], p), zi2 = mod(zi * zi, p);
    return [mod(P[0] * zi2, p), mod(P[1] * zi2 * zi, p)];
  }
  function bytesABig(b) { var h = ''; for (var i = 0; i < b.length; i++) h += ('0' + (b[i] & 255).toString(16)).slice(-2); return BigInt('0x' + (h || '0')); }
  function bigABytes(x, len) { var h = x.toString(16); while (h.length < len * 2) h = '0' + h; var o = []; for (var i = 0; i < len; i++) o.push(parseInt(h.substr(i * 2, 2), 16)); return o; }

  // semilla: arreglo de bytes al azar (32 o más). Devuelve {d: hex, pub: bytes (65)}
  function crearClave(semilla) {
    var d = mod(bytesABig(semilla), n - ONE) + ONE;
    var Q = afin(mul(d, [Gx, Gy, ONE]));
    return { d: d.toString(16), pub: [4].concat(bigABytes(Q[0], 32), bigABytes(Q[1], 32)) };
  }
  // hash: 32 bytes (SHA-256 del mensaje); azar: bytes para k. Devuelve r||s (64 bytes)
  function firmar(dHex, hash, azar) {
    var d = BigInt('0x' + dHex), e = bytesABig(hash);
    for (var intento = 0; intento < 10; intento++) {
      var k = mod(bytesABig(azar.concat([intento])), n - ONE) + ONE;
      var R = afin(mul(k, [Gx, Gy, ONE]));
      var r = mod(R[0], n); if (r === ZERO) continue;
      var s = mod(inv(k, n) * (e + r * d), n); if (s === ZERO) continue;
      return bigABytes(r, 32).concat(bigABytes(s, 32));
    }
    throw new Error('No se pudo firmar');
  }
  // Clave pública (65 bytes) que corresponde a una clave privada guardada.
  function publica(dHex) {
    var Q = afin(mul(BigInt('0x' + dHex), [Gx, Gy, ONE]));
    return [4].concat(bigABytes(Q[0], 32), bigABytes(Q[1], 32));
  }
  return { crearClave: crearClave, firmar: firmar, publica: publica };
})();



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


// La página completa (no hace falta tocarla).
var HTML_APP = "<!DOCTYPE html>\n<html lang=\"es-CL\">\n<head>\n<meta charset=\"utf-8\">\n<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">\n<title>Organizador de festividades</title>\n<meta name=\"claude:search\" content=\"Organizador de festividades: app para repartir las tareas de un evento familiar de uno a cinco días, como una cena de Año Nuevo. El administrador crea el evento, las tareas con sus horarios y micro tareas, e invita por enlace. Cada persona se anota, marca los checks y los demás califican con estrellas. Tiene cuenta regresiva, vista por día y en tabla, y avisos por calendario, WhatsApp, mensaje de texto o notificación.\">\n<link rel=\"preconnect\" href=\"https://fonts.googleapis.com\">\n<link href=\"https://fonts.googleapis.com/css2?family=Fredoka:wght@500;600;700&family=Nunito:wght@400;600;700;800&display=swap\" rel=\"stylesheet\">\n<style>\n:root{color-scheme:light dark;\n --bg:light-dark(#fbf2e2,#231429);--ink:light-dark(#2b1830,#f7ead6);--soft:light-dark(#6d5560,#c9b2bd);\n --card:light-dark(#ffffff,#311d38);--line:light-dark(#ecdcc6,#4a3150);\n --hero:#2b1830;--heroInk:#f7ead6;--gold:#f2c36b;--coral:light-dark(#d9383f,#ff7a73);\n --ok:light-dark(#1f7a4d,#6fd39d);--okbg:light-dark(#dff3e7,#1f3d2c);\n --wait:light-dark(#a05a00,#ffc46b);--waitbg:light-dark(#fff0d6,#46341a);\n --no:light-dark(#b3261e,#ff8f86);--nobg:light-dark(#fde3e0,#4b2226);\n --free:light-dark(#5a4a8a,#b9a8ff);--freebg:light-dark(#ece7ff,#2f2a4e)}\n:root[data-theme=light]{color-scheme:light}:root[data-theme=dark]{color-scheme:dark}\n*{box-sizing:border-box;min-width:0}\nbody{margin:0;background:var(--bg);color:var(--ink);font:16px/1.5 Nunito,system-ui,sans-serif;overflow-x:clip}\nh1,h2,h3{font-family:Fredoka,Nunito,sans-serif;line-height:1.1;margin:0}\nbutton,input,select,textarea{font:inherit;font-size:16px;color:inherit}\nbutton{cursor:pointer;border:0;border-radius:12px;min-height:44px;padding:8px 14px;font-weight:800;background:var(--line);color:var(--ink)}\nbutton:focus-visible,a:focus-visible,input:focus-visible{outline:3px solid var(--gold);outline-offset:2px}\nbutton.pri{background:var(--coral);color:#fff}\nbutton.ok{background:var(--ok);color:#fff}\nbutton.no{background:var(--no);color:#fff}\nbutton.sut{background:transparent;border:2px solid var(--line)}\nbutton:disabled{opacity:.55;cursor:wait}\ninput,textarea{width:100%;border:2px solid var(--line);background:var(--card);border-radius:12px;padding:10px 12px}\nlabel{font-weight:700;display:block;margin:12px 0 4px}\n.wrap{max-width:760px;margin:0 auto;padding:0 16px}\nheader{background:var(--hero);color:var(--heroInk);padding:22px 0 26px;position:relative;overflow:hidden}\nheader svg.fw{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;opacity:.9}\nheader .wrap{position:relative}\nheader h1{font-size:clamp(30px,8vw,46px);max-width:16ch}\nheader .app{margin:0 0 6px;font-size:14px;font-weight:800;color:var(--gold)}\nheader .cuando{margin:8px 0 0;font-weight:700}\n.dia{font:600 22px/1.1 Fredoka,sans-serif;margin:16px 0 0;padding-top:6px;border-top:2px solid var(--line)}\n.dia:first-child{margin-top:0;border-top:0}\n.rep{font-size:13px;color:var(--soft);font-weight:700;margin-left:6px}\n.hor{display:grid;grid-template-columns:minmax(0,1.2fr) minmax(0,1fr) minmax(0,1fr) minmax(0,.55fr) minmax(0,.55fr) auto;gap:6px;align-items:center;margin-top:8px}\n.hor input,.hor select{padding:10px 4px;border:2px solid var(--line);background:var(--card);border-radius:12px;width:100%}\n.horcab{display:grid;grid-template-columns:minmax(0,1.2fr) minmax(0,1fr) minmax(0,1fr) minmax(0,.55fr) minmax(0,.55fr) auto;gap:6px;font-size:13px;color:var(--soft);font-weight:700}\n.horcab span:last-child{width:62px}\n.momento{font:600 18px/1.1 Fredoka,sans-serif;margin:10px 0 -2px;color:var(--coral)}\n@media(max-width:480px){.hor,.horcab{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}.horcab{display:none}.hor{border-top:1px solid var(--line);padding-top:8px}}\n.gente .p button{min-height:28px;min-width:28px;padding:0 6px;margin-left:4px;background:transparent;color:inherit;font-size:15px}\n.cupo{font-size:13px;font-weight:800;border-radius:20px;padding:2px 9px}\n.cupo.falta{background:var(--waitbg);color:var(--wait)}.cupo.lleno{background:var(--freebg);color:var(--free)}.cupo.ok{background:var(--okbg);color:var(--ok)}\n.gente button.mas{min-height:34px;padding:2px 10px;font-size:14px;background:transparent;border:2px dashed var(--line)}\n.hor button{min-height:44px;padding:4px 12px;background:transparent;border:2px solid var(--line)}\n.inv{word-break:break-all;background:var(--bg);border-radius:10px;padding:10px;font-weight:700;font-size:15px}\n.ck{display:flex;gap:10px;align-items:center;font-weight:600}.ck input{width:24px;height:24px}\n.cuenta{margin-top:14px;display:flex;gap:10px;flex-wrap:wrap}\n.cuenta div{background:rgba(255,255,255,.09);border-radius:14px;padding:8px 12px;text-align:center;min-width:64px}\n.cuenta b{display:block;font:700 26px/1 Fredoka,sans-serif;color:var(--gold)}\n.cuenta span{font-size:13px}\n.hola{margin-top:14px;font-size:15px}\n.hola button{min-height:36px;padding:4px 10px;background:rgba(255,255,255,.14);color:var(--heroInk);font-size:14px;margin-left:6px}\n.avance{background:var(--card);border-radius:18px;padding:16px;margin:-14px 0 14px;position:relative;box-shadow:0 6px 20px rgba(43,24,48,.12)}\n.avance h2{font-size:20px}\n.barra{display:flex;height:16px;border-radius:9px;overflow:hidden;background:var(--line);margin:10px 0 8px}\n.barra i{display:block;height:100%}\n.ley{display:flex;flex-wrap:wrap;gap:4px 14px;font-size:14px;color:var(--soft)}\n.ley b{color:var(--ink)}\n.filtros{display:flex;gap:8px;overflow-x:auto;padding:4px 0 10px}\n.filtros button{flex:none;background:var(--card);border:2px solid var(--line);min-height:40px;font-size:15px}\n.filtros button[aria-pressed=true]{background:var(--ink);color:var(--bg);border-color:var(--ink)}\n.lista{display:grid;gap:12px}\n.com{background:var(--card);border-radius:18px;padding:14px 16px;border-left:8px solid var(--free)}\n.com.pendiente{border-color:var(--wait)}.com.hecha{border-color:var(--gold)}.com.calificada{border-color:var(--ok)}\n.com.mia{box-shadow:0 0 0 2px var(--coral) inset}\n.cab{display:flex;justify-content:space-between;gap:10px;align-items:flex-start}\n.com h3{font-size:21px}\n.est{flex:none;font-size:13px;font-weight:800;border-radius:20px;padding:3px 10px}\n.est.sin_gente{background:var(--freebg);color:var(--free)}.est.pendiente{background:var(--waitbg);color:var(--wait)}\n.est.hecha{background:var(--waitbg);color:var(--wait)}.est.calificada{background:var(--okbg);color:var(--ok)}\n.est.tarde{background:var(--nobg);color:var(--no)}\n.desc{margin:6px 0 0;color:var(--soft)}\n.hora{font-size:14px;font-weight:700;margin-top:4px}\n.gente{margin-top:10px;display:flex;flex-wrap:wrap;gap:6px;align-items:center}\n.gente .p{background:var(--bg);border-radius:20px;padding:3px 10px;font-weight:700;font-size:15px}\n.gente .p.yo{background:var(--coral);color:#fff}\n.gente small{color:var(--soft)}\n.votos{margin:10px 0 0;padding:0;list-style:none;font-size:15px}\n.votos li{padding:3px 0}\n.votos .e,.prom .e{color:#d99a1e;letter-spacing:1px;font-weight:800}\n.prom{margin-top:10px;font-weight:800}\n.estrellas{display:flex;gap:6px;margin:10px 0}\n.estrellas button{font-size:30px;line-height:1;min-width:48px;min-height:48px;padding:0;background:var(--bg);color:#c9b2bd}\n.estrellas button.on{color:#d99a1e}\n.acc{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}\n.acc button{flex:1 1 auto}\n.nota{font-size:14px;color:var(--soft);margin-top:8px}\ntable{width:100%;border-collapse:collapse;background:var(--card);border-radius:16px;overflow:hidden}\nth,td{text-align:left;padding:10px;border-bottom:1px solid var(--line);vertical-align:top}\nth{font-size:14px;color:var(--soft)}\ntd button{min-height:36px;padding:4px 10px;font-size:14px}\n.abajo{display:grid;gap:10px;margin:18px 0}\n.abajo button{width:100%}\n.nov{background:var(--card);border-radius:18px;padding:14px 16px;margin-bottom:30px}\n.nov h2{font-size:19px;margin-bottom:6px}\n.nov ol{margin:0;padding:0;list-style:none;font-size:15px}\n.nov li{padding:5px 0;border-bottom:1px solid var(--line)}\n.nov li:last-child{border:0}\n.nov time{color:var(--soft);font-size:13px;display:block}\n.aviso{position:sticky;top:0;z-index:5;background:var(--gold);color:#2b1830;font-weight:700;padding:8px 16px;text-align:center;font-size:15px}\n.toast{position:fixed;left:50%;bottom:18px;transform:translateX(-50%);background:var(--ink);color:var(--bg);padding:10px 16px;border-radius:14px;font-weight:700;max-width:92vw;z-index:30;opacity:0;transition:opacity .25s;pointer-events:none}\n.toast.ver{opacity:1}\n.velo{position:fixed;inset:0;background:rgba(20,10,24,.6);display:none;align-items:flex-end;justify-content:center;z-index:20;padding:12px}\n.velo.ver{display:flex}\n.hoja{background:var(--card);border-radius:20px;padding:18px;width:100%;max-width:520px;max-height:92vh;overflow:auto}\n.hoja h2{font-size:23px;margin-bottom:6px}\n.hoja .fila{display:flex;gap:8px;flex-wrap:wrap;margin-top:16px}\n.hoja .fila button{flex:1 1 auto}\n.chips{display:flex;flex-wrap:wrap;gap:8px;margin-top:8px}\n.chips button{background:var(--bg);min-height:40px}\n.enl{display:grid;gap:8px;margin-top:12px}\n.enl a{display:flex;align-items:center;justify-content:center;min-height:48px;border-radius:12px;font-weight:800;text-decoration:none;color:#fff}\n.enl .cal{background:#2f6fde}.enl .wa{background:#1f8f4e}.enl .sms{background:#5a4a8a}\n.mini{font-size:14px;color:var(--soft)}\n.vacio{text-align:center;color:var(--soft);padding:24px 0}\n.plazo{display:inline-block;font-size:14px;font-weight:800;margin-top:6px;background:var(--bg);border-radius:8px;padding:2px 8px}\n.plazo.tarde{background:var(--nobg);color:var(--no)}\n.admbar{background:var(--gold);color:#2b1830;border-radius:16px;padding:12px 14px;margin-bottom:12px;display:flex;flex-wrap:wrap;gap:8px;align-items:center}\n.admbar b{flex:1 1 180px}\n.admbar button{min-height:40px;background:#2b1830;color:#f7ead6;font-size:15px}\n.pie{text-align:center;margin:0 0 28px}\n.pie button{background:transparent;color:var(--soft);font-weight:700;text-decoration:underline;min-height:44px}\n.pasos{list-style:none;margin:10px 0 0;padding:0;display:grid;gap:4px}\n.pasos label{display:flex;gap:10px;align-items:center;margin:0;font-weight:600;min-height:40px;cursor:pointer}\n.pasos input{width:24px;height:24px;flex:none;accent-color:var(--ok);margin:0}\n.pasos .quien{font-size:13px;color:var(--soft);font-weight:600}\n.pasos .listo span.t{text-decoration:line-through;color:var(--soft)}\n.pasos input:disabled+span{opacity:.85}\n.mbar{height:8px;border-radius:5px;background:var(--line);overflow:hidden;margin-top:10px}\n.mbar i{display:block;height:100%;background:var(--ok)}\n.avi{background:var(--card);border-radius:18px;padding:14px 16px;margin:0 0 14px}\n.avi h2{font-size:21px;margin-bottom:6px}\n.avi ol{margin:8px 0;padding-left:22px}.avi li{margin:6px 0}\n.avi .fila{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}\n.avi a.inst{display:inline-flex;align-items:center;justify-content:center;min-height:48px;padding:8px 16px;border-radius:12px;background:var(--coral);color:#fff;font-weight:800;text-decoration:none}\n.listo-ok{color:var(--ok);font-weight:800}\n.ico{display:inline-block;vertical-align:-4px}\n.wsp{background:var(--card);border-radius:18px;padding:14px 16px;margin-bottom:14px}\n.wsp h2{font-size:21px}\n.per{border-top:1px solid var(--line);padding:12px 0}\n.per:first-of-type{border-top:0}\n.per .tel{font-size:15px;color:var(--soft)}\n.per ul{margin:6px 0 8px;padding-left:20px;font-size:15px}\n.per .bot{display:flex;flex-wrap:wrap;gap:8px}\n.per a.wa{display:inline-flex;align-items:center;justify-content:center;min-height:44px;padding:8px 14px;border-radius:12px;background:#1f8f4e;color:#fff;font-weight:800;text-decoration:none}\n.per button{min-height:44px;background:transparent;border:2px solid var(--line);font-size:14px}\n.dos{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:10px}\n@media(min-width:700px){.velo{align-items:center}}\n@media(prefers-reduced-motion:reduce){.toast{transition:none}}\n</style>\n</head>\n<body>\n<div class=\"aviso\" id=\"aviso\" hidden></div>\n<header>\n <svg class=\"fw\" viewBox=\"0 0 400 200\" preserveAspectRatio=\"xMaxYMid slice\" aria-hidden=\"true\">\n  <g stroke=\"#f2c36b\" stroke-width=\"3\" stroke-linecap=\"round\">\n   <path d=\"M330 60l0-26M330 60l18-18M330 60l26 0M330 60l18 18M330 60l0 26M330 60l-18 18M330 60l-26 0M330 60l-18-18\"/>\n  </g>\n  <g stroke=\"#ff7a73\" stroke-width=\"2.5\" stroke-linecap=\"round\">\n   <path d=\"M372 132l0-18M372 132l13-13M372 132l18 0M372 132l13 13M372 132l0 18M372 132l-13 13M372 132l-18 0M372 132l-13-13\"/>\n  </g>\n  <g fill=\"#f7ead6\"><circle cx=\"280\" cy=\"30\" r=\"2\"/><circle cx=\"300\" cy=\"120\" r=\"2.5\"/><circle cx=\"390\" cy=\"40\" r=\"2\"/><circle cx=\"250\" cy=\"90\" r=\"1.5\"/><circle cx=\"350\" cy=\"175\" r=\"2\"/></g>\n </svg>\n <div class=\"wrap\">\n  <p class=\"app\">Organizador de festividades</p>\n  <h1 id=\"tEvento\">Organizador de festividades</h1>\n  <p class=\"cuando\" id=\"cuando\"></p>\n  <div class=\"cuenta\" id=\"cuenta\" aria-live=\"off\"></div>\n  <div class=\"hola\" id=\"hola\"></div>\n </div>\n</header>\n\n<main class=\"wrap\">\n <section class=\"avance\" aria-labelledby=\"tAv\">\n  <h2 id=\"tAv\">Cargando las tareas…</h2>\n  <div class=\"barra\" id=\"barra\"></div>\n  <div class=\"ley\" id=\"ley\"></div>\n </section>\n\n <div class=\"filtros\" role=\"toolbar\" aria-label=\"Qué mostrar\">\n  <button data-f=\"todas\" aria-pressed=\"true\">Todas</button>\n  <button data-f=\"mias\" aria-pressed=\"false\">Las mías</button>\n  <button data-f=\"verificar\" aria-pressed=\"false\">Por calificar</button>\n  <button data-f=\"libres\" aria-pressed=\"false\">Con cupo</button>\n  <button data-f=\"tabla\" aria-pressed=\"false\">Ver como tabla</button>\n </div>\n <div class=\"filtros\" id=\"dias\" role=\"toolbar\" aria-label=\"Qué día mostrar\"></div>\n\n <div id=\"admbar\"></div>\n <div id=\"wsp\"></div>\n <div id=\"lista\" class=\"lista\"></div>\n\n <div class=\"abajo\">\n  <button class=\"pri\" id=\"bNueva\" hidden>Agregar una tarea</button>\n  <button class=\"sut\" id=\"bResumen\">Mandar el resumen al grupo</button>\n </div>\n\n <section class=\"avi\" id=\"avisos\" aria-labelledby=\"tAvi\"></section>\n\n <section class=\"nov\">\n  <h2>Novedades</h2>\n  <ol id=\"nov\"><li class=\"mini\">Todavía no hay cambios.</li></ol>\n  <p class=\"mini\" id=\"actualizado\"></p>\n </section>\n <div class=\"pie\"><button id=\"bAdmin\">Administrador</button></div>\n</main>\n\n<div class=\"velo\" id=\"velo\" role=\"dialog\" aria-modal=\"true\"><div class=\"hoja\" id=\"hoja\"></div></div>\n<div class=\"toast\" id=\"toast\" role=\"status\"></div>\n\n<script>window.EVENTO_INICIAL = \"__EVENTO_INICIAL__\";</script>\n<script>\nwindow.API_COMISIONES = {\n  llamar: function (fn, args) {\n    return new Promise(function (ok, mal) {\n      var r = google.script.run.withSuccessHandler(ok).withFailureHandler(function (e) {\n        mal(new Error(String((e && e.message) || e || 'Error').replace(/^(Error|Exception|ScriptError):\\s*/i, '')));\n      });\n      r[fn].apply(r, args);\n    });\n  }\n};\n</script>\n<script>\n{\nconst ZONA = 'America/Santiago';\n// Evento elegido: viene en el enlace (?e=...), o es el último que se abrió en este teléfono.\nlet eventoId = '';\ntry {\n  const ini = window.EVENTO_INICIAL && window.EVENTO_INICIAL !== '__EVENTO_INICIAL__' ? window.EVENTO_INICIAL : '';\n  eventoId = ini || new URLSearchParams(location.search).get('e') || localStorage.getItem('comisiones.evento') || '';\n} catch (e) {}\nconst LL = (fn, ...args) => window.API_COMISIONES.llamar(fn, args);\nconst API = {\n  estado: () => LL('obtenerEstado', eventoId),\n  accion: a => LL('ejecutar', Object.assign({evento: eventoId}, a)),\n  entrarAdmin: (u, p) => LL('entrarAdmin', eventoId, u, p),\n  guardarClave: (u, a, n) => LL('guardarClave', u, a, n),\n  cambiarClaveEvento: (u, a, n) => LL('cambiarClaveEvento', eventoId, u, a, n),\n  guardarEvento: (u, c, d, ej) => LL('guardarEvento', u, c, d, ej),\n  registrar: (n, t) => LL('registrar', eventoId, n, t),\n  obtenerParticipantes: (u, c) => LL('obtenerParticipantes', eventoId, u, c),\n  borrarParticipante: (u, c, n) => LL('borrarParticipante', eventoId, u, c, n),\n  clavePublicaAvisos: () => LL('clavePublicaAvisos'),\n  suscribir: (n, ep) => LL('suscribir', eventoId, n, ep),\n  desuscribir: ep => LL('desuscribir', ep),\n  probarAviso: ep => LL('probarAviso', ep)\n};\nconst $ = id => document.getElementById(id);\nconst esc = s => String(s == null ? '' : s).replace(/[&<>\"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;',\"'\":'&#39;'}[c]));\nconst clave = s => String(s || '').trim().toLowerCase().normalize('NFD').replace(/[\\u0300-\\u036f]/g, '');\nconst igual = (a, b) => clave(a) === clave(b);\nconst NOM = {sin_gente:'Sin gente', pendiente:'Pendiente', hecha:'Lista, por calificar', calificada:'Calificada'};\n\nlet datos = {comisiones: [], historial: [], eventos: [], url: ''};\nlet filtro = 'todas', ocupado = false, ultimaLectura = 0;\nlet yo = '';\ntry { yo = localStorage.getItem('comisiones.nombre') || ''; } catch (e) {}\n// Sesión del administrador: solo mientras la pestaña esté abierta, nunca en el teléfono para siempre.\nlet admin = null, participantes = [];\ntry { admin = JSON.parse(sessionStorage.getItem('comisiones.admin') || 'null'); } catch (e) {}\nlet diaFiltro = '';\nconst ev = () => datos.evento || null;\nconst nombreEvento = () => (ev() && ev().nombre) || 'el evento';\nconst hoyChile = () => partesChile(Date.now()).fecha;\nconst diaBase = () => (ev() && ev().desde) || hoyChile();\nfunction desfase(ms) {\n  try {\n    const p = {};\n    new Intl.DateTimeFormat('en-US', {timeZone: ZONA, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit'}).formatToParts(new Date(ms)).forEach(x => { p[x.type] = x.value; });\n    return Math.round((Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute) - Math.floor(ms / 60000) * 60000) / 60000);\n  } catch (e) { return -180; }\n}\nfunction msDe(fecha, hora) { // día y hora en Chile -> milisegundos\n  const [y, mo, d] = fecha.split('-').map(Number), [h, mi] = (hora || '00:00').split(':').map(Number);\n  const u = Date.UTC(y, mo - 1, d, h, mi);\n  return u - desfase(u - desfase(u) * 60000) * 60000;\n}\nfunction partesChile(ms) { // milisegundos -> {fecha, hora} en Chile\n  const f = new Date(ms + desfase(ms) * 60000).toISOString();\n  return {fecha: f.slice(0, 10), hora: f.slice(11, 16)};\n}\nconst nombreDia = f => new Date(msDe(f, '12:00')).toLocaleDateString('es-CL', {timeZone: ZONA, weekday: 'long', day: 'numeric', month: 'long'});\nfunction diasEvento() {\n  const e = ev(); if (!e) return [];\n  const out = []; let f = e.desde;\n  for (let i = 0; i < 5 && f <= e.hasta; i++) { out.push(f); f = partesChile(msDe(f, '12:00') + 864e5).fecha; }\n  return out;\n}\nfunction limite(c) {\n  if (!c.hora) return null;\n  return msDe(c.fecha || diaBase(), c.hora);\n}\nconst MOMENTOS = ['Desayuno', 'Almuerzo', 'Cena'];\nfunction momentoDe(m, hora) {\n  const v = MOMENTOS.find(x => x.toLowerCase() === String(m || '').toLowerCase());\n  if (v) return v;\n  const h = parseInt(String(hora || '').split(':')[0], 10);\n  if (isNaN(h)) return 'Cena';\n  return h >= 5 && h < 11 ? 'Desayuno' : h >= 11 && h < 17 ? 'Almuerzo' : 'Cena';\n}\nfunction diaDeGrupo(c) { // una cena que termina de madrugada cuenta como la noche anterior\n  const f = c.fecha || diaBase();\n  if (c.hora && c.hora < '05:00' && momentoDe(c.momento, c.hora) === 'Cena') return partesChile(msDe(f, '12:00') - 864e5).fecha;\n  return f;\n}\nconst grupoDe = c => c.grupo || c.id;\nconst llenaDe = c => c.cupos > 0 && c.personas.length >= c.cupos;\nconst faltanMin = c => Math.max(0, (c.minimo || 0) - c.personas.length);\nfunction textoCupo(c) {\n  const n = c.personas.length, partes = [];\n  if (c.cupos) partes.push(`${n} de ${c.cupos}`); else if (n) partes.push(`${n} ${n === 1 ? 'persona' : 'personas'}`);\n  if (c.minimo) partes.push(`mínimo ${c.minimo}`);\n  return partes.join(' · ');\n}\nfunction etiquetaCupo(c) {\n  if (llenaDe(c)) return '<span class=\"cupo lleno\">Cupo completo</span>';\n  const f = faltanMin(c);\n  if (f) return `<span class=\"cupo falta\">Faltan ${f} para el mínimo</span>`;\n  if (c.minimo) return '<span class=\"cupo ok\">Mínimo cubierto</span>';\n  return '';\n}\nconst hermanos = c => datos.comisiones.filter(x => grupoDe(x) === grupoDe(c));\nfunction textoPlazo(c) {\n  if (!c.hora) return '';\n  const d = new Date(limite(c));\n  const dia = d.toLocaleDateString('es-CL', {timeZone: ZONA, weekday: 'short', day: 'numeric', month: 'short'});\n  return 'Hasta las ' + c.hora + ', ' + dia;\n}\nconst atrasada = c => c.hora && !c.hechoPor && Date.now() > limite(c);\n\nfunction estadoDe(c) {\n  if (!c.hechoPor) return c.personas.length ? 'pendiente' : 'sin_gente';\n  return c.votos.length ? 'calificada' : 'hecha';\n}\nconst promedio = c => c.votos.length ? Math.round(c.votos.reduce((t, v) => t + (+v.estrellas || 0), 0) / c.votos.length * 10) / 10 : 0;\nconst estrellasTxt = n => '★★★★★'.slice(0, Math.round(n)) + '☆☆☆☆☆'.slice(0, 5 - Math.round(n));\nconst coma = n => String(n).replace('.', ',');\nconst soyDe = c => yo && c.personas.some(p => igual(p, yo));\nconst urlApp = () => { const b = datos.url || location.href.split(/[?#]/)[0]; return eventoId ? b + '?e=' + encodeURIComponent(eventoId) : b; };\n\nfunction toast(t) {\n  const el = $('toast'); el.textContent = t; el.classList.add('ver');\n  clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('ver'), 3200);\n}\nfunction aviso(t) { const a = $('aviso'); a.textContent = t || ''; a.hidden = !t; }\n\nfunction hora(iso) {\n  if (!iso) return '';\n  const d = new Date(iso); if (isNaN(d)) return iso;\n  return d.toLocaleString('es-CL', {timeZone: ZONA, weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'});\n}\n\n// ---------- Cuenta regresiva ----------\nfunction cuenta() {\n  const e = ev();\n  if (!e) { $('cuenta').innerHTML = ''; return; }\n  const ini = msDe(e.desde, e.hora || '00:00'), fin = msDe(e.hasta, '23:59'), ms = ini - Date.now();\n  if (Date.now() > fin) { $('cuenta').innerHTML = '<div><b>¡Gracias!</b><span>El evento terminó</span></div>'; return; }\n  if (ms <= 0) { $('cuenta').innerHTML = '<div><b>¡A celebrar!</b><span>El evento está en curso</span></div>'; return; }\n  const d = Math.floor(ms / 864e5), h = Math.floor(ms / 36e5) % 24, m = Math.floor(ms / 6e4) % 60;\n  $('cuenta').innerHTML = [[d, d === 1 ? 'día' : 'días'], [h, 'horas'], [m, 'min']]\n    .map(([n, t]) => `<div><b>${n}</b><span>${t}</span></div>`).join('') + '<div><b>Faltan</b><span>para empezar</span></div>';\n}\n\nfunction pintarEvento() {\n  const e = ev();\n  $('tEvento').textContent = e ? e.nombre : 'Organizador de festividades';\n  document.title = e ? e.nombre : 'Organizador de festividades';\n  const dias = diasEvento();\n  $('cuando').textContent = e ? (dias.length > 1 ? 'Del ' + nombreDia(e.desde) + ' al ' + nombreDia(e.hasta) : nombreDia(e.desde)) + (e.hora ? ', desde las ' + e.hora : '') + (e.descripcion ? '. ' + e.descripcion : '')\n    : 'Todavía no hay un evento. El administrador lo crea.';\n  cuenta();\n  const usados = [...new Set(datos.comisiones.map(diaDeGrupo).filter(Boolean))].sort();\n  const lista = [...new Set(dias.concat(usados))].sort();\n  if (diaFiltro && !lista.includes(diaFiltro)) diaFiltro = '';\n  $('dias').hidden = lista.length < 2;\n  $('dias').innerHTML = lista.length < 2 ? '' : [['', 'Todos los días']].concat(lista.map(f => [f, nombreDia(f).replace(/ de [a-záéíóú]+$/i, '')]))\n    .map(([f, t]) => `<button data-dia=\"${esc(f)}\" aria-pressed=\"${diaFiltro === f}\">${esc(t.charAt(0).toUpperCase() + t.slice(1))}</button>`).join('');\n}\n\nfunction pintarHola() {\n  const otros = ev() && (datos.eventos || []).length > 1 ? '<button id=\"bOtroEv\">Otro evento</button>' : '';\n  $('hola').innerHTML = (yo\n    ? `Hola, <b>${esc(yo)}</b><button id=\"bCambiar\">No soy yo</button>`\n    : `<button id=\"bCambiar\">Escribir mi nombre</button>`) + otros;\n  $('bCambiar').onclick = pedirNombre;\n  if ($('bOtroEv')) $('bOtroEv').onclick = elegirEvento;\n}\n\n// ---------- Avance ----------\nfunction pintarAvance() {\n  const cs = datos.comisiones, n = cs.length;\n  const cont = {calificada: 0, hecha: 0, pendiente: 0, sin_gente: 0};\n  cs.forEach(c => cont[estadoDe(c)]++);\n  $('tAv').textContent = n ? `${cont.calificada + cont.hecha} de ${n} tareas listas` : 'Todavía no hay tareas';\n  const seg = [['calificada', 'var(--ok)'], ['hecha', 'var(--gold)']];\n  $('barra').innerHTML = n ? seg.map(([k, col]) => cont[k] ? `<i style=\"width:${cont[k] / n * 100}%;background:${col}\" title=\"${NOM[k]}\"></i>` : '').join('') : '';\n  const conNota = cs.filter(c => c.votos.length);\n  const general = conNota.length ? Math.round(conNota.reduce((t, c) => t + promedio(c), 0) / conNota.length * 10) / 10 : 0;\n  $('ley').innerHTML = [['calificada', 'calificadas'], ['hecha', 'por calificar'], ['pendiente', 'en preparación'], ['sin_gente', 'sin gente']]\n    .filter(([k]) => cont[k]).map(([k, t]) => `<span><b>${cont[k]}</b> ${t}</span>`).join('') +\n    (general ? `<span>Nota de la familia: <b>${coma(general)}</b> de 5</span>` : '');\n}\n\n// ---------- Lista ----------\nfunction visibles() {\n  return datos.comisiones.filter(c => {\n    const e = estadoDe(c);\n    if (diaFiltro && diaDeGrupo(c) !== diaFiltro) return false;\n    if (filtro === 'mias') return soyDe(c);\n    if (filtro === 'verificar') return c.hechoPor && !soyDe(c) && !c.votos.some(v => igual(v.nombre, yo));\n    if (filtro === 'libres') return !llenaDe(c);\n    return true;\n  });\n}\n\nfunction tarjeta(c) {\n  const e = estadoDe(c), mia = soyDe(c), llena = llenaDe(c);\n  const gente = c.personas.length\n    ? c.personas.map(p => `<span class=\"p${igual(p, yo) ? ' yo' : ''}\">${esc(p)}${admin ? `<button data-a=\"sacar\" data-persona=\"${esc(p)}\" aria-label=\"Sacar a ${esc(p)}\">×</button>` : ''}</span>`).join('')\n    : '<small>Nadie todavía.</small>';\n  const cupo = (textoCupo(c) ? `<small>${esc(textoCupo(c))}</small>` : '') + etiquetaCupo(c);\n  const prom = promedio(c);\n  const votos = c.votos.length ? `<div class=\"prom\"><span class=\"e\" aria-hidden=\"true\">${estrellasTxt(prom)}</span> ${coma(prom)} de 5 · ${c.votos.length} ${c.votos.length === 1 ? 'calificación' : 'calificaciones'}</div>\n    <ul class=\"votos\">${c.votos.map(v => `<li><b>${esc(v.nombre)}</b> <span class=\"e\" aria-label=\"${+v.estrellas} estrellas\">${estrellasTxt(+v.estrellas)}</span>${v.comentario ? ' «' + esc(v.comentario) + '»' : ''}</li>`).join('')}</ul>` : '';\n  const nP = c.pasos.length, listos = c.pasos.filter(x => x.hechoPor).length;\n  const pasos = nP ? `<div class=\"mbar\" title=\"${listos} de ${nP} checks\"><i style=\"width:${listos / nP * 100}%\"></i></div>\n    <ul class=\"pasos\">${c.pasos.map(x => `<li class=\"${x.hechoPor ? 'listo' : ''}\"><label><input type=\"checkbox\" data-paso=\"${esc(x.id)}\" ${x.hechoPor ? 'checked' : ''} ${mia ? '' : 'disabled'}>\n      <span><span class=\"t\">${esc(x.texto)}</span>${x.hechoPor ? ` <span class=\"quien\">· ${esc(x.hechoPor)}</span>` : ''}</span></label></li>`).join('')}</ul>\n    <p class=\"mini\">${listos} de ${nP} checks${mia ? (listos < nP ? ' · al marcar todos, la tarea queda lista' : '') : ' · los marcan quienes están en la tarea'}</p>` : '';\n  const hecha = c.hechoPor ? `<p class=\"nota\">Lista ${esc(hora(c.hechoEn))}, último check de ${esc(c.hechoPor)}.</p>` : '';\n  let b = [];\n  if (mia) {\n    if (!c.hechoPor && !nP) b.push(`<button class=\"ok\" data-a=\"hecho\">¡Lo hicimos!</button>`);\n    if (c.hechoPor) {\n      b.push(`<button class=\"sut\" data-a=\"pedir\">Pedir que la califiquen</button>`);\n      if (!nP) b.push(`<button class=\"sut\" data-a=\"deshacer\">Volver a pendiente</button>`);\n    }\n    b.push(`<button class=\"sut\" data-a=\"recordar\">Recordatorio</button>`);\n    b.push(`<button class=\"sut\" data-a=\"salir\">Salirme</button>`);\n  } else {\n    if (c.hechoPor) {\n      const mio = c.votos.find(v => igual(v.nombre, yo));\n      b.push(`<button class=\"ok\" data-a=\"calificar\">${mio ? 'Cambiar mi calificación' : 'Calificar'}</button>`);\n    }\n    if (!llena) b.push(`<button class=\"pri\" data-a=\"anotar\">Me anoto</button>`);\n    else b.push(`<button class=\"sut\" disabled>Cupo completo</button>`);\n    if (!c.hechoPor && c.personas.length) b.push(`<button class=\"sut\" data-a=\"recordar\">Recordarles</button>`);\n  }\n  if (admin) b.push(`<button class=\"sut\" data-a=\"editar\">Editar tarea</button>`);\n  return `<article class=\"com ${e}${mia ? ' mia' : ''}\" id=\"c-${esc(c.id)}\" data-id=\"${esc(c.id)}\">\n    <div class=\"cab\"><h3>${esc(c.nombre)}${hermanos(c).length > 1 ? `<span class=\"rep\">· se repite ${hermanos(c).length} veces</span>` : ''}</h3><span class=\"est ${e}\">${NOM[e]}</span></div>\n    ${c.descripcion ? `<p class=\"desc\">${esc(c.descripcion)}</p>` : ''}\n    ${c.hora ? `<span class=\"plazo${atrasada(c) ? ' tarde' : ''}\">${esc(textoPlazo(c))}${atrasada(c) ? ' · atrasada' : ''}</span>` : ''}\n    <div class=\"gente\">${gente} ${cupo}${admin ? '<button class=\"mas\" data-a=\"asignar\">+ Agregar persona</button>' : ''}</div>\n    ${pasos}${hecha}${votos}\n    <div class=\"acc\">${b.join('')}</div>\n  </article>`;\n}\n\nfunction tabla(cs) {\n  return `<table><thead><tr><th>Tarea</th><th>Quiénes</th><th>Estado</th></tr></thead><tbody>${cs.map(c => {\n    const e = estadoDe(c), llena = llenaDe(c);\n    const boton = soyDe(c) ? '' : (!llena ? `<br><button class=\"pri\" data-a=\"anotar\" data-id=\"${esc(c.id)}\">Me anoto</button>` : '<br><span class=\"cupo lleno\">Cupo completo</span>');\n    return `<tr><td><span class=\"mini\">${esc(nombreDia(diaDeGrupo(c)).split(' ')[0])} · ${momentoDe(c.momento, c.hora)}</span><br><b>${esc(c.nombre)}</b>${c.descripcion ? `<br><span class=\"mini\">${esc(c.descripcion)}</span>` : ''}${c.hora ? `<br><span class=\"mini\">${esc(textoPlazo(c))}</span>` : ''}${atrasada(c) ? '<br><span class=\"est tarde\">Atrasada</span>' : ''}</td>\n      <td>${c.personas.length ? c.personas.map(esc).join(', ') : '<span class=\"mini\">Nadie</span>'}${textoCupo(c) ? `<br><span class=\"mini\">${esc(textoCupo(c))}</span>` : ''}${faltanMin(c) && !llena ? `<br><span class=\"cupo falta\">Faltan ${faltanMin(c)}</span>` : ''}${boton}</td>\n      <td><span class=\"est ${e}\">${NOM[e]}</span>${c.pasos.length ? `<br><span class=\"mini\">${c.pasos.filter(x => x.hechoPor).length} de ${c.pasos.length} checks</span>` : ''}${c.votos.length ? `<br><span class=\"mini\">${coma(promedio(c))} de 5 estrellas</span>` : ''}</td></tr>`;\n  }).join('')}</tbody></table>`;\n}\n\nfunction pintarLista() {\n  const cs = visibles();\n  const vacios = {mias: 'No estás en ninguna comisión todavía. Elige una con «Me anoto».', verificar: 'No hay tareas listas esperando tu calificación.', libres: 'Todas las comisiones están completas.'};\n  if (!ev() && (datos.eventos || []).length) {\n    $('lista').innerHTML = `<h2 class=\"dia\">Elige tu evento</h2>` + datos.eventos.map(v => `<article class=\"com\"><div class=\"cab\"><h3>${esc(v.nombre)}</h3></div>\n      <p class=\"desc\">${esc(v.desde === v.hasta ? nombreDia(v.desde) : 'Del ' + nombreDia(v.desde) + ' al ' + nombreDia(v.hasta))}</p>\n      <div class=\"acc\"><button class=\"pri\" data-ev=\"${esc(v.id)}\">Entrar</button></div></article>`).join('');\n    $('lista').querySelectorAll('[data-ev]').forEach(b => b.onclick = () => irAEvento(b.dataset.ev));\n    return;\n  }\n  if (!cs.length) { $('lista').innerHTML = `<p class=\"vacio\">${datos.comisiones.length ? (vacios[filtro] || (diaFiltro ? 'No hay tareas ese día.' : 'No hay tareas.')) : (ev() ? 'Todavía no hay tareas. El administrador las agrega.' : 'Todavía no hay eventos. El administrador general los crea en «Administrador», abajo.')}</p>`; return; }\n  if (filtro === 'tabla') { $('lista').innerHTML = tabla(cs); return; }\n  let dia = null, mom = null, html = '';\n  const varios = new Set(cs.map(diaDeGrupo)).size > 1 || diasEvento().length > 1;\n  cs.forEach(c => {\n    if (varios && diaDeGrupo(c) !== dia) { dia = diaDeGrupo(c); mom = null; const t = dia ? nombreDia(dia) : 'Sin día'; html += `<h2 class=\"dia\">${esc(t.charAt(0).toUpperCase() + t.slice(1))}</h2>`; }\n    const m = momentoDe(c.momento, c.hora);\n    if (m !== mom) { mom = m; html += `<h3 class=\"momento\">${m}</h3>`; }\n    html += tarjeta(c);\n  });\n  $('lista').innerHTML = html;\n}\n\nfunction pintarNovedades() {\n  const h = datos.historial || [];\n  $('nov').innerHTML = h.length ? h.slice(0, 15).map(x => `<li>${esc(x.texto)}<time>${esc(hora(x.en))}</time></li>`).join('') : '<li class=\"mini\">Todavía no hay cambios.</li>';\n}\n\nfunction elegirEvento() {\n  const evs = datos.eventos || [];\n  abrir(`<h2>Eventos</h2>\n    ${evs.length ? evs.map(v => `<div class=\"per\"><b>${esc(v.nombre)}</b> <span class=\"tel\">${esc(v.desde === v.hasta ? nombreDia(v.desde) : nombreDia(v.desde) + ' al ' + nombreDia(v.hasta))}</span>\n      <div class=\"bot\"><button class=\"${v.id === eventoId ? 'sut' : 'pri'}\" data-ev=\"${esc(v.id)}\">${v.id === eventoId ? 'Estás aquí' : 'Abrir'}</button></div></div>`).join('') : '<p class=\"mini\">Todavía no hay eventos.</p>'}\n    ${admin && admin.rol === 'master' ? '<div class=\"fila\"><button class=\"pri\" id=\"evNuevo\">Crear un evento nuevo</button></div>' : ''}\n    <div class=\"fila\"><button class=\"sut\" id=\"evCerrar\">Cerrar</button></div>`);\n  $('hoja').querySelectorAll('[data-ev]').forEach(b => b.onclick = () => irAEvento(b.dataset.ev));\n  if ($('evNuevo')) $('evNuevo').onclick = () => datosEvento(true);\n  $('evCerrar').onclick = cerrar;\n}\n\nfunction pintarAdmin() {\n  const master = admin && admin.rol === 'master';\n  $('bNueva').hidden = !admin || !ev();\n  $('bAdmin').textContent = admin ? 'Salir del modo administrador' : 'Administrador';\n  $('admbar').innerHTML = admin ? `<div class=\"admbar\"><b>${master ? 'Administrador general: creas eventos y entras a todos.' : 'Administras «' + esc(nombreEvento()) + '»: tareas, horarios y personas.'}</b>\n    ${master ? '<button id=\"aEventos\">Eventos</button>' : ''}${ev() ? '<button id=\"aEvento\">Datos del evento</button><button id=\"aInvitar\">Invitar</button>' : (master ? '<button id=\"aCrear\">Crear un evento</button>' : '')}\n    <button id=\"aClave\">Cambiar mi contraseña</button><button id=\"aSalir\">Salir</button></div>` : '';\n  if (admin) {\n    $('aSalir').onclick = salirAdmin; $('aClave').onclick = () => master ? crearClave(true) : cambiarClaveEvento();\n    if ($('aEventos')) $('aEventos').onclick = elegirEvento;\n    if ($('aEvento')) $('aEvento').onclick = () => datosEvento(false);\n    if ($('aCrear')) $('aCrear').onclick = () => datosEvento(true);\n    if ($('aInvitar')) $('aInvitar').onclick = invitar;\n  }\n}\nfunction telVisible(d) {\n  if (!d) return '';\n  const m = /^569(\\d{4})(\\d{4})$/.exec(d);\n  return m ? '+56 9 ' + m[1] + ' ' + m[2] : '+' + d;\n}\nfunction mensajePara(nombre) {\n  const mias = datos.comisiones.filter(c => c.personas.some(p => igual(p, nombre)));\n  const faltan = mias.filter(c => !c.hechoPor);\n  const nom = nombre.split(' ')[0];\n  if (!mias.length) return `Hola ${nom}, todavía no te anotas en ninguna tarea para ${nombreEvento()}. Elige una aquí: ${urlApp()}`;\n  if (!faltan.length) return `¡Gracias ${nom}! Tus tareas para ${nombreEvento()} ya están listas.`;\n  const lineas = faltan.map(c => {\n    const pend = c.pasos.filter(x => !x.hechoPor).map(x => x.texto);\n    return `• ${momentoDe(c.momento, c.hora)}, ${c.nombre}${c.descripcion ? ': ' + c.descripcion : ''}${c.hora ? ' ' + textoPlazo(c) + '.' : ''}${pend.length ? ' Falta: ' + pend.join(', ') + '.' : ''}`;\n  });\n  return `Hola ${nom}, te recuerdo ${faltan.length === 1 ? 'tu tarea' : 'tus tareas'} para ${nombreEvento()}:\\n${lineas.join('\\n')}\\n\\nVe marcando los checks en la app: ${urlApp()}`;\n}\nfunction pintarWhatsApp() {\n  if (!admin || !ev()) { $('wsp').innerHTML = ''; return; }\n  const m = new Map();\n  participantes.forEach(p => m.set(clave(p.nombre), {nombre: p.nombre, whatsapp: p.whatsapp}));\n  datos.comisiones.forEach(c => c.personas.forEach(p => { if (!m.has(clave(p))) m.set(clave(p), {nombre: p, whatsapp: ''}); }));\n  const primera = n => Math.min(...datos.comisiones.filter(c => c.personas.some(p => igual(p, n)) && c.hora).map(limite), Infinity);\n  const gente = [...m.values()].sort((a, b) => primera(a.nombre) - primera(b.nombre) || a.nombre.localeCompare(b.nombre, 'es'));\n  $('wsp').innerHTML = `<section class=\"wsp\"><h2>Recordatorios por WhatsApp</h2>\n    <p class=\"mini\">Cada botón abre tu WhatsApp con el mensaje escrito para esa persona; tú solo tocas Enviar. Los números solo los ves tú.</p>\n    ${gente.length ? gente.map(p => {\n      const mias = datos.comisiones.filter(c => c.personas.some(x => igual(x, p.nombre)));\n      const texto = mensajePara(p.nombre);\n      const href = 'https://wa.me/' + (p.whatsapp || '') + '?text=' + encodeURIComponent(texto);\n      return `<div class=\"per\"><b>${esc(p.nombre)}</b> <span class=\"tel\">${p.whatsapp ? esc(telVisible(p.whatsapp)) : 'sin WhatsApp registrado'}</span>\n        <ul>${mias.length ? mias.map(c => `<li>${esc(c.nombre)}${c.hora ? ', ' + esc(textoPlazo(c).toLowerCase()) : ''} · ${NOM[estadoDe(c)].toLowerCase()}</li>`).join('') : '<li>No se ha anotado en ninguna tarea</li>'}</ul>\n        <div class=\"bot\"><a class=\"wa\" href=\"${esc(href)}\" target=\"_blank\" rel=\"noopener\">${p.whatsapp ? 'Enviar por WhatsApp' : 'Elegir contacto en WhatsApp'}</a>\n        ${p.whatsapp ? `<button data-borrartel=\"${esc(p.nombre)}\">Borrar número</button>` : ''}</div></div>`;\n    }).join('') : '<p class=\"mini\">Todavía no hay nadie anotado ni registrado.</p>'}\n    <div class=\"fila\"><button class=\"sut\" id=\"wRec\">Actualizar números</button></div></section>`;\n  $('wRec').onclick = cargarParticipantes;\n  $('wsp').querySelectorAll('[data-borrartel]').forEach(b => b.onclick = () => {\n    const n = b.dataset.borrartel;\n    abrir(`<h2>¿Borrar el WhatsApp de ${esc(n)}?</h2><p>Se borra el número de la planilla. La persona sigue en sus tareas.</p>\n      <div class=\"fila\"><button class=\"no\" id=\"tSi\">Sí, borrar</button><button class=\"sut\" id=\"tNo\">No</button></div>`);\n    $('tNo').onclick = cerrar;\n    $('tSi').onclick = async () => { cerrar(); try { participantes = await API.borrarParticipante(admin.usuario, admin.clave, n); pintarWhatsApp(); toast('Número borrado'); } catch (e) { toast((e && e.message) || 'No pude borrarlo.'); } };\n  });\n}\nasync function cargarParticipantes() {\n  if (!admin || !ev()) return;\n  try { participantes = await API.obtenerParticipantes(admin.usuario, admin.clave) || []; pintarWhatsApp(); }\n  catch (e) { const msg = (e && e.message) || ''; if (/contraseña|intentos/.test(msg)) salirAdmin(); toast(msg || 'No pude cargar los números.'); }\n}\nfunction pintar() { pintarEvento(); pintarHola(); pintarAdmin(); pintarWhatsApp(); pintarAvisos(); pintarAvance(); pintarLista(); pintarNovedades(); }\n\n// ---------- Datos ----------\nfunction recibir(d) {\n  datos = d;\n  eventoId = d.evento ? d.evento.id : '';\n  try { eventoId ? localStorage.setItem('comisiones.evento', eventoId) : localStorage.removeItem('comisiones.evento'); } catch (e) {}\n  if (admin && admin.rol !== 'master' && admin.evento !== eventoId) guardarSesion(null);\n}\nasync function irAEvento(id) {\n  eventoId = id; diaFiltro = ''; participantes = [];\n  try { localStorage.setItem('comisiones.evento', id); } catch (e) {}\n  cerrar(); await leer(false);\n  if (admin) cargarParticipantes();\n  revisarSuscripcion();\n}\nasync function leer(silencioso) {\n  try {\n    const d = await API.estado();\n    if (!ocupado) { recibir(d); ultimaLectura = Date.now(); pintar(); }\n    aviso('');\n  } catch (e) {\n    if (!silencioso) aviso('No pude cargar las comisiones. Revisa tu conexión; vuelvo a intentar solo.');\n  }\n}\n\nasync function hacer(accion, exito) {\n  const deAdmin = ['guardar', 'borrar', 'asignar', 'quitarPersona'].includes(accion.tipo);\n  if (!yo && !deAdmin) { pedirNombre(() => hacer(accion, exito)); return; }\n  if (ocupado) return;\n  ocupado = true;\n  document.querySelectorAll('.acc button, td button, .hoja button, .pasos input').forEach(b => b.disabled = true);\n  try {\n    accion.nombre = yo;\n    if (deAdmin) { if (!admin) throw new Error('Entra como administrador primero.'); accion.usuario = admin.usuario; accion.clave = admin.clave; }\n    recibir(await API.accion(accion));\n    ultimaLectura = Date.now();\n    if (exito) toast(exito);\n  } catch (e) {\n    const msg = (e && e.message) || 'No se pudo guardar. Intenta de nuevo.';\n    if (deAdmin && /contraseña|intentos/.test(msg)) salirAdmin();\n    toast(msg);\n  } finally {\n    ocupado = false;\n    pintar();\n  }\n}\n\n// ---------- Hojas (ventanas) ----------\nlet alCerrar = null;\nfunction abrir(html) { $('hoja').innerHTML = html; $('velo').classList.add('ver'); const f = $('hoja').querySelector('input,button'); if (f) f.focus(); }\nfunction cerrar() { $('velo').classList.remove('ver'); $('hoja').innerHTML = ''; }\n$('velo').addEventListener('click', e => { if (e.target.id === 'velo' && yo) cerrar(); });\naddEventListener('keydown', e => { if (e.key === 'Escape' && yo) cerrar(); });\n\nfunction nombresConocidos() {\n  const m = new Map();\n  datos.comisiones.forEach(c => { c.personas.forEach(p => m.set(clave(p), p)); c.votos.forEach(v => m.set(clave(v.nombre), v.nombre)); });\n  return [...m.values()].sort((a, b) => a.localeCompare(b, 'es'));\n}\n\nfunction pedirNombre(despues) {\n  const conocidos = nombresConocidos();\n  abrir(`<h2>¿Quién eres?</h2>\n    ${ev() ? `<p>Te registras para <b>${esc(ev().nombre)}</b>.</p>` : ''}<p class=\"mini\">Tu nombre aparece en las tareas que tomes y cuando verifiques las de otros. Queda guardado en este teléfono.</p>\n    ${conocidos.length ? `<div class=\"chips\">${conocidos.map(n => `<button data-n=\"${esc(n)}\">${esc(n)}</button>`).join('')}</div>` : ''}\n    <label for=\"nNombre\">Tu nombre</label>\n    <input id=\"nNombre\" maxlength=\"40\" autocomplete=\"given-name\" value=\"${esc(yo)}\" placeholder=\"Por ejemplo: Tía Carmen\">\n    <label for=\"nTel\">Tu WhatsApp (opcional)</label>\n    <input id=\"nTel\" type=\"tel\" inputmode=\"tel\" autocomplete=\"tel\" maxlength=\"20\" placeholder=\"+56 9 1234 5678\">\n    <p class=\"mini\">Solo lo ve el administrador, para mandarte recordatorios de tus tareas. ${yo ? 'Déjalo vacío si ya lo diste.' : ''}</p>\n    <div class=\"fila\"><button class=\"pri\" id=\"nOk\">Listo</button></div>`);\n  const ok = async n => {\n    n = String(n || '').replace(/[,;]/g, ' ').replace(/\\s+/g, ' ').trim().slice(0, 40);\n    if (!n) { $('nNombre').focus(); toast('Escribe tu nombre.'); return; }\n    const tel = $('nTel').value.trim();\n    if (tel) {\n      $('nOk').disabled = true;\n      try { await API.registrar(n, tel); }\n      catch (e) { $('nOk').disabled = false; toast((e && e.message) || 'No pude guardar tu WhatsApp.'); $('nTel').focus(); return; }\n    }\n    yo = n; try { localStorage.setItem('comisiones.nombre', yo); } catch (e) {}\n    if (suscripcion) API.suscribir(yo, suscripcion.endpoint).catch(() => {});\n    cerrar(); pintar(); toast(tel ? 'Hola, ' + yo + '. Guardé tu WhatsApp.' : 'Hola, ' + yo);\n    if (typeof despues === 'function') despues();\n  };\n  $('hoja').querySelectorAll('[data-n]').forEach(b => b.onclick = () => { $('nNombre').value = b.dataset.n; $('nTel').focus(); });\n  $('nOk').onclick = () => ok($('nNombre').value);\n  $('nNombre').onkeydown = e => { if (e.key === 'Enter') ok($('nNombre').value); };\n}\n\nfunction editar(c) {\n  if (!admin) { entrarAdmin(); return; }\n  if (!ev()) { datosEvento(true); return; }\n  const nueva = !c;\n  const grupo = c ? hermanos(c) : [];\n  c = c || {id: '', nombre: '', descripcion: '', cupos: 1, minimo: 1, pasos: []};\n  let horarios = nueva ? [{fecha: diaBase(), hora: '', minimo: 1, cupos: 2, momento: 'Cena'}] : grupo.map(x => ({fecha: x.fecha || diaBase(), hora: x.hora || '', minimo: x.minimo || 0, cupos: x.cupos, momento: momentoDe(x.momento, x.hora)}));\n  const e = ev();\n  const filaHor = (h, i) => `<div class=\"hor\" data-i=\"${i}\">\n      <input type=\"date\" aria-label=\"Día\" min=\"${esc(e.desde)}\" max=\"${esc(e.hasta)}\" value=\"${esc(h.fecha)}\" data-k=\"fecha\">\n      <select aria-label=\"Comida\" data-k=\"momento\">${MOMENTOS.map(m => `<option${momentoDe(h.momento, h.hora) === m ? ' selected' : ''}>${m}</option>`).join('')}</select>\n      <input type=\"time\" aria-label=\"Hora límite\" value=\"${esc(h.hora)}\" data-k=\"hora\">\n      <input type=\"number\" aria-label=\"Mínimo de personas\" min=\"0\" max=\"30\" inputmode=\"numeric\" value=\"${esc(h.minimo)}\" data-k=\"minimo\">\n      <input type=\"number\" aria-label=\"Máximo de personas (0 = sin límite)\" min=\"0\" max=\"30\" inputmode=\"numeric\" value=\"${esc(h.cupos)}\" data-k=\"cupos\">\n      <button type=\"button\" data-quitar=\"${i}\" aria-label=\"Quitar este horario\">Quitar</button></div>`;\n  abrir(`<h2>${nueva ? 'Nueva tarea' : 'Editar tarea'}</h2>\n    <label for=\"eNom\">Tarea (nombre general)</label><input id=\"eNom\" maxlength=\"60\" value=\"${esc(c.nombre)}\" placeholder=\"Por ejemplo: Traer el pan\">\n    <label for=\"eDesc\">Descripción: qué significa esta tarea</label><textarea id=\"eDesc\" rows=\"3\" maxlength=\"200\">${esc(c.descripcion)}</textarea>\n    <label>Día, comida, hora límite y personas (mínimo y máximo)</label>\n    <div class=\"horcab\"><span>Día</span><span>Comida</span><span>Hora</span><span>Mín.</span><span>Máx.</span><span></span></div>\n    <div id=\"eHor\"></div>\n    <div class=\"fila\"><button class=\"sut\" type=\"button\" id=\"eMasHor\">Agregar otro día u hora</button></div>\n    <p class=\"mini\">Elige si la tarea es del desayuno, el almuerzo o la cena. Si se repite (por ejemplo, lavar la loza después de cada comida), agrega una fila por vez. Cada horario tiene sus propias personas y checks, y su mínimo y máximo de personas. Al llegar al máximo se cierra la inscripción (0 = sin límite). Deja la hora vacía si no tiene hora.</p>\n    <label for=\"ePasos\">Micro tareas (una por línea)</label>\n    <textarea id=\"ePasos\" rows=\"5\" placeholder=\"Mantel&#10;Platos y cubiertos&#10;Copas\">${esc((c.pasos || []).map(x => x.texto).join('\\n'))}</textarea>\n    <p class=\"mini\">Quienes estén en la tarea marcan cada una con un check. Hasta 15.</p>\n    <div class=\"fila\"><button class=\"pri\" id=\"eOk\">Guardar</button><button class=\"sut\" id=\"eNo\">Cancelar</button></div>\n    ${nueva ? '' : `<div class=\"fila\">${grupo.length > 1 ? '<button class=\"sut\" id=\"eBorrarUno\">Borrar solo este horario</button>' : ''}<button class=\"sut\" id=\"eBorrar\">Borrar la tarea${grupo.length > 1 ? ' en todos sus horarios' : ''}</button></div>`}`);\n  const leerHor = () => { horarios = [...$('eHor').querySelectorAll('.hor')].map(r => ({fecha: r.querySelector('[data-k=fecha]').value, hora: r.querySelector('[data-k=hora]').value, cupos: r.querySelector('[data-k=cupos]').value, minimo: r.querySelector('[data-k=minimo]').value, momento: r.querySelector('[data-k=momento]').value})); };\n  const pintarHor = () => {\n    $('eHor').innerHTML = horarios.map(filaHor).join('');\n    $('eHor').querySelectorAll('[data-quitar]').forEach(b => b.onclick = () => { leerHor(); if (horarios.length > 1) { horarios.splice(+b.dataset.quitar, 1); pintarHor(); } else toast('La tarea necesita al menos un día.'); });\n  };\n  pintarHor();\n  $('eMasHor').onclick = () => { leerHor(); if (horarios.length >= 20) { toast('Hasta 20 horarios.'); return; } const u = horarios[horarios.length - 1] || {fecha: diaBase(), hora: ''}; horarios.push({fecha: u.fecha, hora: u.hora, cupos: u.cupos, minimo: u.minimo, momento: u.momento}); pintarHor(); };\n  $('eNo').onclick = cerrar;\n  $('eOk').onclick = () => {\n    leerHor();\n    const d = {grupo: nueva ? '' : grupoDe(c), nombre: $('eNom').value, descripcion: $('eDesc').value, horarios, cupos: (horarios[0] || {}).cupos || 0, pasos: $('ePasos').value.split('\\n')};\n    if (!d.nombre.trim()) { toast('Ponle un nombre a la tarea.'); $('eNom').focus(); return; }\n    if (!d.descripcion.trim()) { toast('Escribe qué significa la tarea.'); $('eDesc').focus(); return; }\n    if (horarios.some(h => !h.fecha || h.fecha < e.desde || h.fecha > e.hasta)) { toast('Cada horario debe caer entre los días del evento.'); return; }\n    if (horarios.some(h => +h.cupos > 0 && +h.minimo > +h.cupos)) { toast('El mínimo no puede ser mayor que el máximo.'); return; }\n    cerrar(); hacer({tipo: 'guardar', datos: d}, nueva ? 'Tarea agregada' : 'Cambios guardados');\n  };\n  if (!nueva) {\n    const confirmar = (texto, accion, ok) => {\n      abrir(`<h2>${texto}</h2><p>Se borra para todos, con las personas anotadas, sus checks y calificaciones. No se puede recuperar.</p>\n        <div class=\"fila\"><button class=\"no\" id=\"bSi\">Sí, borrar</button><button class=\"sut\" id=\"bNo\">No</button></div>`);\n      $('bNo').onclick = cerrar;\n      $('bSi').onclick = () => { cerrar(); hacer(accion, ok); };\n    };\n    $('eBorrar').onclick = () => confirmar(`¿Borrar «${esc(c.nombre)}»${grupo.length > 1 ? ' en sus ' + grupo.length + ' horarios' : ''}?`, {tipo: 'borrar', grupo: grupoDe(c)}, 'Tarea borrada');\n    if ($('eBorrarUno')) $('eBorrarUno').onclick = () => confirmar(`¿Borrar «${esc(c.nombre)}» ${esc(c.hora ? textoPlazo(c).toLowerCase() : 'de este día')}?`, {tipo: 'borrar', id: c.id}, 'Horario borrado');\n  }\n}\n\nfunction asignarPersona(c) {\n  const conocidos = new Map();\n  participantes.forEach(p => conocidos.set(clave(p.nombre), p.nombre));\n  nombresConocidos().forEach(n => conocidos.set(clave(n), n));\n  const libres = [...conocidos.values()].filter(n => !c.personas.some(p => igual(p, n))).sort((a, b) => a.localeCompare(b, 'es'));\n  abrir(`<h2>Agregar persona</h2>\n    <p class=\"mini\">A «${esc(c.nombre)}»${c.hora ? ' ' + esc(textoPlazo(c).toLowerCase()) : ''}${textoCupo(c) ? ' · ' + esc(textoCupo(c)) : ''}.</p>\n    ${llenaDe(c) ? '<p class=\"cupo lleno\">Cupo completo: sube el máximo en «Editar tarea» para agregar a alguien más.</p>' : ''}\n    ${libres.length ? `<div class=\"chips\">${libres.map(n => `<button data-n=\"${esc(n)}\">${esc(n)}</button>`).join('')}</div>` : ''}\n    <label for=\"pNom\">O escribe el nombre</label><input id=\"pNom\" maxlength=\"40\">\n    <div class=\"fila\"><button class=\"pri\" id=\"pOk\">Agregar</button><button class=\"sut\" id=\"pNo\">Cancelar</button></div>`);\n  const ir = n => { n = String(n || '').trim(); if (!n) { toast('Elige o escribe un nombre.'); return; } cerrar(); hacer({tipo: 'asignar', id: c.id, persona: n}, n + ' quedó en la tarea'); };\n  $('hoja').querySelectorAll('[data-n]').forEach(b => b.onclick = () => ir(b.dataset.n));\n  $('pOk').onclick = () => ir($('pNom').value);\n  $('pNo').onclick = cerrar;\n}\n\n// ---------- Evento e invitación ----------\nfunction datosEvento(crear) {\n  if (!admin) { entrarAdmin(); return; }\n  const master = admin.rol === 'master';\n  if (crear && !master) { toast('Solo el administrador general crea eventos.'); return; }\n  const nuevo = crear || !ev();\n  if (nuevo && !master) return;\n  const e = nuevo ? {nombre: '', desde: hoyChile(), hasta: hoyChile(), hora: '', descripcion: '', admin: admin.usuario} : ev();\n  abrir(`<h2>${nuevo ? 'Crear un evento' : 'Datos del evento'}</h2>\n    <label for=\"vNom\">Nombre del evento</label><input id=\"vNom\" maxlength=\"80\" value=\"${esc(e.nombre)}\" placeholder=\"Por ejemplo: Año Nuevo Familia Norambuena\">\n    <div class=\"dos\">\n      <div><label for=\"vDesde\">Primer día</label><input id=\"vDesde\" type=\"date\" value=\"${esc(e.desde)}\"></div>\n      <div><label for=\"vHasta\">Último día</label><input id=\"vHasta\" type=\"date\" value=\"${esc(e.hasta)}\"></div>\n    </div>\n    <p class=\"mini\">El evento puede durar de 1 a 5 días.</p>\n    <label for=\"vHora\">Hora de inicio (opcional)</label><input id=\"vHora\" type=\"time\" value=\"${esc(e.hora)}\">\n    <label for=\"vDesc\">Detalle (opcional)</label><input id=\"vDesc\" maxlength=\"200\" value=\"${esc(e.descripcion)}\" placeholder=\"Por ejemplo: en la casa de la abuela\">\n    ${master ? `<h2 style=\"font-size:19px;margin-top:18px\">Administrador de este evento</h2>\n      <p class=\"mini\">Esa persona entra con este usuario y contraseña, y solo puede manejar este evento. Dale la contraseña en persona, no por chat. Para administrarlo tú mismo, escribe ${esc('Norambuena')} y deja la contraseña vacía.</p>\n      <label for=\"vAdm\">Usuario</label><input id=\"vAdm\" maxlength=\"40\" autocomplete=\"off\" value=\"${esc(e.admin || '')}\" placeholder=\"Por ejemplo: Tía Carmen\">\n      <label for=\"vPass\">${nuevo ? 'Contraseña' : 'Contraseña nueva (déjala vacía para no cambiarla)'}</label><input id=\"vPass\" type=\"password\" autocomplete=\"new-password\" maxlength=\"60\">\n      <label for=\"vRep\">Repite la contraseña</label><input id=\"vRep\" type=\"password\" autocomplete=\"new-password\" maxlength=\"60\">` : ''}\n    ${nuevo ? '<label class=\"ck\"><input type=\"checkbox\" id=\"vEj\"> Partir con tareas de ejemplo de Año Nuevo</label>' : ''}\n    <div class=\"fila\"><button class=\"pri\" id=\"vOk\">${nuevo ? 'Crear el evento' : 'Guardar'}</button><button class=\"sut\" id=\"vNo\">Cancelar</button></div>`);\n  $('vNo').onclick = cerrar;\n  $('vDesde').onchange = () => { if ($('vHasta').value < $('vDesde').value) $('vHasta').value = $('vDesde').value; };\n  $('vOk').onclick = async () => {\n    const d = {id: nuevo ? '' : e.id, nombre: $('vNom').value.trim(), desde: $('vDesde').value, hasta: $('vHasta').value || $('vDesde').value, hora: $('vHora').value, descripcion: $('vDesc').value};\n    if (!d.nombre) { toast('Escribe el nombre del evento.'); $('vNom').focus(); return; }\n    if (!d.desde) { toast('Elige el primer día.'); return; }\n    const n = Math.round((msDe(d.hasta, '12:00') - msDe(d.desde, '12:00')) / 864e5) + 1;\n    if (n < 1) { toast('El último día no puede ser antes del primero.'); return; }\n    if (n > 5) { toast('El evento puede durar de 1 a 5 días.'); return; }\n    if (master) {\n      d.admin = $('vAdm').value.trim(); d.claveAdmin = $('vPass').value;\n      if (!d.admin) { toast('Escribe el usuario del administrador del evento.'); $('vAdm').focus(); return; }\n      if (d.claveAdmin !== $('vRep').value) { toast('Las dos contraseñas no son iguales.'); return; }\n      if (d.claveAdmin && d.claveAdmin.length < 6) { toast('La contraseña debe tener 6 caracteres o más.'); return; }\n      if (nuevo && !d.claveAdmin && !igual(d.admin, 'Norambuena')) { toast('Ponle una contraseña al administrador del evento.'); return; }\n    }\n    $('vOk').disabled = true;\n    try {\n      const r = await API.guardarEvento(admin.usuario, admin.clave, d, !!($('vEj') && $('vEj').checked));\n      recibir(r); cerrar(); pintar(); cargarParticipantes();\n      if (nuevo) invitar(); else toast('Evento guardado');\n    } catch (x) { toast((x && x.message) || 'No pude guardar el evento.'); $('vOk').disabled = false; }\n  };\n}\n\nfunction cambiarClaveEvento() {\n  abrir(`<h2>Cambiar mi contraseña</h2>\n    <label for=\"kAct\">Contraseña actual</label><input id=\"kAct\" type=\"password\" autocomplete=\"current-password\" maxlength=\"60\">\n    <label for=\"kNue\">Contraseña nueva (6 caracteres o más)</label><input id=\"kNue\" type=\"password\" autocomplete=\"new-password\" maxlength=\"60\">\n    <label for=\"kRep\">Repite la contraseña nueva</label><input id=\"kRep\" type=\"password\" autocomplete=\"new-password\" maxlength=\"60\">\n    <div class=\"fila\"><button class=\"pri\" id=\"kGuardar\">Guardar contraseña</button><button class=\"sut\" id=\"kCancelar\">Cancelar</button></div>`);\n  $('kCancelar').onclick = cerrar;\n  $('kGuardar').onclick = async () => {\n    const a = $('kAct').value, n = $('kNue').value;\n    if (n.length < 6) { toast('La contraseña debe tener 6 caracteres o más.'); return; }\n    if (n !== $('kRep').value) { toast('Las dos contraseñas nuevas no son iguales.'); return; }\n    try { await API.cambiarClaveEvento(admin.usuario, a, n); guardarSesion(Object.assign({}, admin, {clave: n})); cerrar(); toast('Contraseña cambiada'); }\n    catch (x) { toast((x && x.message) || 'No pude cambiar la contraseña.'); }\n  };\n}\n\nfunction invitar() {\n  const url = urlApp();\n  const texto = `¡Te invito a ${nombreEvento()}! Regístrate con tu nombre y elige en qué tarea ayudas aquí: ${url}`;\n  abrir(`<h2>Invitación a ${esc(nombreEvento())}</h2>\n    <p>Comparte este enlace. Cada persona escribe su nombre, su WhatsApp si quiere, y elige sus tareas.</p>\n    <p class=\"inv\">${esc(url)}</p>\n    <div class=\"fila\"><button class=\"pri\" id=\"iCopiar\">Copiar el enlace</button></div>\n    <p class=\"mini\">Mensaje listo: «${esc(texto)}»</p>\n    ${botonesMensaje(texto)}`);\n  conectarMensaje(texto);\n  $('iCopiar').onclick = async () => { try { await navigator.clipboard.writeText(url); toast('Enlace copiado'); } catch (e) { toast('No pude copiar. Mantén apretado el enlace para copiarlo.'); } };\n}\n\n// ---------- Administrador ----------\nfunction guardarSesion(a) {\n  admin = a;\n  try { a ? sessionStorage.setItem('comisiones.admin', JSON.stringify(a)) : sessionStorage.removeItem('comisiones.admin'); } catch (e) {}\n}\nfunction salirAdmin() { guardarSesion(null); participantes = []; cerrar(); pintar(); }\n\nfunction entrarAdmin() {\n  if (!datos.hayClave) { crearClave(false); return; }\n  abrir(`<h2>Administrador</h2>\n    <p class=\"mini\">${ev() ? 'Para el administrador de «' + esc(nombreEvento()) + '» o el administrador general.' : 'Para el administrador general.'}</p>\n    <label for=\"aUsu\">Usuario</label><input id=\"aUsu\" autocomplete=\"username\" autocapitalize=\"words\" maxlength=\"40\">\n    <label for=\"aPass\">Contraseña</label><input id=\"aPass\" type=\"password\" autocomplete=\"current-password\" maxlength=\"60\">\n    <div class=\"fila\"><button class=\"pri\" id=\"aOk\">Entrar</button><button class=\"sut\" id=\"aNo\">Cancelar</button></div>`);\n  $('aNo').onclick = cerrar;\n  const ir = async () => {\n    const u = $('aUsu').value.trim(), p = $('aPass').value;\n    if (!u || !p) { toast('Escribe usuario y contraseña.'); return; }\n    $('aOk').disabled = true;\n    try {\n      const r = await API.entrarAdmin(u, p);\n      guardarSesion({usuario: u, clave: p, rol: r.rol, evento: eventoId}); cerrar(); pintar(); toast('Entraste como administrador'); cargarParticipantes();\n      if (!ev() && r.rol === 'master' && !(datos.eventos || []).length) datosEvento(true);\n    }\n    catch (e) { toast((e && e.message) || 'No pude entrar.'); $('aOk').disabled = false; }\n  };\n  $('aOk').onclick = ir; $('aPass').onkeydown = e => { if (e.key === 'Enter') ir(); };\n}\n\nfunction crearClave(cambio) {\n  abrir(`<h2>${cambio ? 'Cambiar la contraseña' : 'Crear la contraseña del administrador general'}</h2>\n    <p class=\"mini\">${cambio ? 'Escribe la contraseña actual y la nueva.' : 'Esto se hace una sola vez, con el usuario Norambuena. Quien la cree podrá crear eventos y entrar a todos, así que hazlo tú antes de compartir el enlace.'}</p>\n    <label for=\"cUsu\">Usuario</label><input id=\"cUsu\" autocomplete=\"username\" maxlength=\"40\" value=\"${cambio && admin ? esc(admin.usuario) : ''}\">\n    ${cambio ? `<label for=\"cAct\">Contraseña actual</label><input id=\"cAct\" type=\"password\" autocomplete=\"current-password\" maxlength=\"60\">` : ''}\n    <label for=\"cNue\">Contraseña nueva (6 caracteres o más)</label><input id=\"cNue\" type=\"password\" autocomplete=\"new-password\" maxlength=\"60\">\n    <label for=\"cRep\">Repite la contraseña nueva</label><input id=\"cRep\" type=\"password\" autocomplete=\"new-password\" maxlength=\"60\">\n    <div class=\"fila\"><button class=\"pri\" id=\"cOk\">Guardar contraseña</button><button class=\"sut\" id=\"cNo\">Cancelar</button></div>`);\n  $('cNo').onclick = cerrar;\n  $('cOk').onclick = async () => {\n    const u = $('cUsu').value.trim(), n = $('cNue').value, r = $('cRep').value, act = cambio ? $('cAct').value : '';\n    if (!u) { toast('Escribe el usuario.'); return; }\n    if (n.length < 6) { toast('La contraseña debe tener 6 caracteres o más.'); return; }\n    if (n !== r) { toast('Las dos contraseñas nuevas no son iguales.'); return; }\n    $('cOk').disabled = true;\n    try {\n      await API.guardarClave(u, act, n);\n      datos.hayClave = true; guardarSesion({usuario: u, clave: n, rol: 'master', evento: eventoId}); cerrar(); pintar(); cargarParticipantes();\n      toast(cambio ? 'Contraseña cambiada' : 'Contraseña creada. Ya eres el administrador general.');\n      if (!cambio && !ev() && !(datos.eventos || []).length) datosEvento(true);\n    } catch (e) { toast((e && e.message) || 'No pude guardar la contraseña.'); $('cOk').disabled = false; }\n  };\n}\n\n// ---------- Mensajes gratis: calendario, WhatsApp y SMS ----------\nconst enlaceWA = t => 'https://wa.me/?text=' + encodeURIComponent(t);\nconst enlaceSMS = t => 'sms:?body=' + encodeURIComponent(t);\nfunction enlaceCalendario(titulo, detalle, fecha, horaTxt) {\n  const [h, m] = horaTxt.split(':').map(Number);\n  const ini = fecha.replace(/-/g, '') + 'T' + String(h).padStart(2, '0') + String(m).padStart(2, '0') + '00';\n  const finMin = h * 60 + m + 30;\n  const fin = fecha.replace(/-/g, '') + 'T' + String(Math.min(23, Math.floor(finMin / 60))).padStart(2, '0') + String(finMin >= 1440 ? 59 : finMin % 60).padStart(2, '0') + '00';\n  return 'https://calendar.google.com/calendar/render?action=TEMPLATE&text=' + encodeURIComponent(titulo) +\n    '&details=' + encodeURIComponent(detalle) + '&dates=' + ini + '/' + fin + '&ctz=' + encodeURIComponent(ZONA);\n}\n\nfunction botonesMensaje(texto) {\n  return `<div class=\"enl\">\n    <a class=\"wa\" href=\"${esc(enlaceWA(texto))}\" target=\"_blank\" rel=\"noopener\">Enviar por WhatsApp</a>\n    <a class=\"sms\" href=\"${esc(enlaceSMS(texto))}\" target=\"_top\">Enviar por mensaje de texto</a>\n  </div>\n  <p class=\"mini\">Se abre WhatsApp o tu app de mensajes con el texto listo. Tú eliges a quién y lo envías; no tiene costo extra.</p>\n  <div class=\"fila\"><button class=\"sut\" id=\"mCopiar\">Copiar el texto</button><button class=\"sut\" id=\"mCerrar\">Cerrar</button></div>`;\n}\nfunction conectarMensaje(texto) {\n  $('mCerrar').onclick = cerrar;\n  $('mCopiar').onclick = async () => {\n    try { await navigator.clipboard.writeText(texto); toast('Texto copiado'); }\n    catch (e) { toast('No pude copiar. Mantén apretado el texto para copiarlo.'); }\n  };\n}\n\nfunction aviso30(c) { return partesChile(limite(c) - 30 * 60000); } // alarma 30 minutos antes\nfunction recordar(c) {\n  const mia = soyDe(c);\n  const plazo = c.hora ? ' (' + textoPlazo(c).toLowerCase() + ')' : '';\n  const ini = c.hora ? aviso30(c) : {fecha: c.fecha || diaBase(), hora: '20:00'};\n  const texto = mia\n    ? `Recordatorio para ${nombreEvento()}: me toca «${c.nombre}»${plazo}. Cuando esté listo lo marco en la app: ${urlApp()}`\n    : `Hola ${c.personas.join(', ')}: les recuerdo que les toca «${c.nombre}»${plazo} para ${nombreEvento()}. Cuando esté listo, márquenlo en la app: ${urlApp()}`;\n  abrir(`<h2>Recordatorio: ${esc(c.nombre)}</h2>\n    ${mia ? `<p>Pon una alarma en tu calendario y tu teléfono te avisa, gratis.${c.hora ? ' Te propongo 30 minutos antes de la hora límite.' : ''}</p>\n      <div class=\"dos\"><div><label for=\"rFecha\">Día</label><input id=\"rFecha\" type=\"date\" value=\"${esc(ini.fecha)}\"></div>\n      <div><label for=\"rHora\">Hora del aviso</label><input id=\"rHora\" type=\"time\" value=\"${esc(ini.hora)}\"></div></div>\n      <div class=\"enl\"><a class=\"cal\" id=\"rCal\" href=\"#\" target=\"_blank\" rel=\"noopener\">Agregar a Google Calendar</a></div>\n      <p class=\"mini\">Abre Google Calendar con el evento listo; solo tienes que guardarlo.</p>\n      <h2 style=\"font-size:19px;margin-top:18px\">O mándate un mensaje</h2>` : `<p>Mándales un recordatorio a ${esc(c.personas.join(', '))}.</p>`}\n    <p class=\"mini\">«${esc(texto)}»</p>\n    ${botonesMensaje(texto)}`);\n  conectarMensaje(texto);\n  if (mia) {\n    const act = () => { $('rCal').href = enlaceCalendario(nombreEvento() + ': ' + c.nombre, (c.descripcion || '') + (c.hora ? '\\n' + textoPlazo(c) : '') + '\\n\\nApp: ' + urlApp(), $('rFecha').value || ini.fecha, $('rHora').value || ini.hora); };\n    $('rFecha').oninput = act; $('rHora').oninput = act; act();\n  }\n}\n\nfunction calificar(c) {\n  if (!yo) { pedirNombre(() => calificar(c)); return; }\n  if (soyDe(c)) { toast('No puedes calificar tu propia tarea.'); return; }\n  const mio = c.votos.find(v => igual(v.nombre, yo));\n  let n = mio ? +mio.estrellas : 0;\n  abrir(`<h2>Calificar: ${esc(c.nombre)}</h2>\n    <p class=\"mini\">Hecha por ${esc(c.personas.join(', '))}. ¿Cómo quedó?</p>\n    <div class=\"estrellas\" role=\"radiogroup\" aria-label=\"Estrellas\">${[1, 2, 3, 4, 5].map(i => `<button role=\"radio\" data-e=\"${i}\" aria-label=\"${i} ${i === 1 ? 'estrella' : 'estrellas'}\">★</button>`).join('')}</div>\n    <label for=\"kCom\">Comentario (opcional)</label>\n    <textarea id=\"kCom\" rows=\"2\" maxlength=\"100\" placeholder=\"Por ejemplo: ¡quedó preciosa la mesa!\">${esc(mio ? mio.comentario : '')}</textarea>\n    <div class=\"fila\"><button class=\"pri\" id=\"kOk\">Guardar calificación</button><button class=\"sut\" id=\"kNo\">Cancelar</button></div>\n    ${mio ? '<div class=\"fila\"><button class=\"sut\" id=\"kQuitar\">Quitar mi calificación</button></div>' : ''}`);\n  const marcar = () => $('hoja').querySelectorAll('[data-e]').forEach(b => { const on = +b.dataset.e <= n; b.classList.toggle('on', on); b.setAttribute('aria-checked', +b.dataset.e === n); });\n  $('hoja').querySelectorAll('[data-e]').forEach(b => b.onclick = () => { n = +b.dataset.e; marcar(); });\n  marcar();\n  $('kNo').onclick = cerrar;\n  $('kOk').onclick = () => {\n    if (!n) { toast('Elige de 1 a 5 estrellas.'); return; }\n    const com = $('kCom').value; cerrar();\n    hacer({tipo: 'calificar', id: c.id, estrellas: n, comentario: com}, '¡Gracias por calificar!');\n  };\n  if (mio) $('kQuitar').onclick = () => { cerrar(); hacer({tipo: 'calificar', id: c.id, estrellas: 0}, 'Calificación quitada'); };\n}\n\nfunction pedirVerificacion(c) {\n  const texto = `¡Listo «${c.nombre}»! ¿Alguien la puede revisar y calificar con estrellas en la app? ${urlApp()}`;\n  abrir(`<h2>Pedir que la califiquen</h2><p class=\"mini\">«${esc(texto)}»</p>${botonesMensaje(texto)}`);\n  conectarMensaje(texto);\n}\n\nfunction resumen() {\n  const cs = datos.comisiones;\n  const lineas = cs.map(c => {\n    const e = estadoDe(c);\n    return `• ${momentoDe(c.momento, c.hora)}, ${c.nombre}${c.hora ? ' (' + textoPlazo(c).toLowerCase() + ')' : ''}: ${c.personas.length ? c.personas.join(', ') : 'falta gente'}, ${NOM[e].toLowerCase()}${faltanMin(c) ? `, faltan ${faltanMin(c)} para el mínimo` : llenaDe(c) ? ', cupo completo' : ''}`;\n  });\n  const libres = cs.filter(c => !c.personas.length).length;\n  const texto = `Tareas de ${nombreEvento()}\\n\\n${lineas.join('\\n')}\\n\\n${libres ? `Quedan ${libres} sin gente. ` : ''}Anótense y marquen lo que hagan aquí: ${urlApp()}`;\n  abrir(`<h2>Resumen para el grupo</h2><p class=\"mini\" style=\"white-space:pre-line\">${esc(texto)}</p>${botonesMensaje(texto)}`);\n  conectarMensaje(texto);\n}\n\n// ---------- App instalable y avisos con sonido ----------\nconst MODO = window.MODO_APP || 'gas';\nconst ua = navigator.userAgent || '';\nconst esIOS = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);\nconst esAndroid = /Android/.test(ua);\nconst instalada = () => (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;\nconst pushPosible = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;\nlet pedirInstalar = null, suscripcion = null;\naddEventListener('beforeinstallprompt', e => { e.preventDefault(); pedirInstalar = e; pintarAvisos(); });\naddEventListener('appinstalled', () => { pedirInstalar = null; pintarAvisos(); toast('App instalada. Ábrela desde el ícono y activa los avisos.'); });\n\nconst ICONO_COMPARTIR = '<svg class=\"ico\" width=\"20\" height=\"22\" viewBox=\"0 0 20 22\" aria-label=\"Compartir\"><path d=\"M10 1v13M5 6l5-5 5 5M3 10v10h14V10\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/></svg>';\nconst ICONO_MAS = '<svg class=\"ico\" width=\"22\" height=\"22\" viewBox=\"0 0 22 22\" aria-label=\"Agregar\"><rect x=\"2\" y=\"2\" width=\"18\" height=\"18\" rx=\"4\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\"/><path d=\"M11 7v8M7 11h8\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\"/></svg>';\n\nfunction urlInstalable() {\n  const base = datos.appInstalable || '';\n  return base && datos.url ? base + '?api=' + encodeURIComponent(datos.url) + (eventoId ? '&e=' + encodeURIComponent(eventoId) : '') : base;\n}\n\nfunction pintarAvisos() {\n  const el = $('avisos'); if (!el) return;\n  if (MODO !== 'pwa') {\n    const u = urlInstalable();\n    el.innerHTML = `<h2 id=\"tAvi\">Avisos con sonido en tu teléfono</h2>\n      <p>Instala la app en tu teléfono y te suena un aviso 30 minutos antes de la hora de cada tarea tuya. Es gratis.</p>\n      ${MODO === 'demo' ? '<p class=\"mini\">En la versión real este botón abre la app para instalar.</p>' : ''}\n      <div class=\"fila\">${u && MODO !== 'demo' ? `<a class=\"inst\" href=\"${esc(u)}\" target=\"_blank\" rel=\"noopener\">Instalar la app en mi teléfono</a>` : '<button class=\"pri\" disabled>Instalar la app en mi teléfono</button>'}</div>`;\n    return;\n  }\n  let paso1;\n  if (instalada()) paso1 = '<p class=\"listo-ok\">La app ya está instalada en este teléfono.</p>';\n  else if (pedirInstalar) paso1 = `<p>Primero, instálala con un toque:</p><div class=\"fila\"><button class=\"pri\" id=\"bInstalar\">Instalar app</button></div>`;\n  else if (esIOS) paso1 = `<p>En iPhone se instala desde Safari:</p><ol>\n      <li>Abre este enlace en <b>Safari</b>.</li>\n      <li>Toca ${ICONO_COMPARTIR} <b>Compartir</b> (abajo al centro, o arriba en iPad).</li>\n      <li>Baja y elige ${ICONO_MAS} <b>Agregar a inicio</b>, y luego <b>Agregar</b>.</li>\n      <li>Abre la app desde el ícono nuevo y vuelve aquí para activar los avisos.</li></ol>`;\n  else if (esAndroid) paso1 = `<p>En Android: toca el menú <b>⋮</b> de Chrome y elige <b>Instalar app</b> o <b>Agregar a la pantalla principal</b>. Después ábrela desde el ícono.</p>`;\n  else paso1 = `<p>En un computador puedes instalarla con el ícono de instalar de la barra de direcciones de Chrome, pero los avisos sirven más en el teléfono.</p>`;\n\n  let paso2;\n  if (!pushPosible()) paso2 = esIOS && !instalada()\n    ? '<p class=\"mini\">En iPhone los avisos se activan después de instalarla (necesita iOS 16.4 o más nuevo).</p>'\n    : '<p class=\"mini\">Este navegador no permite avisos. En Android usa Chrome; en iPhone, instálala desde Safari.</p>';\n  else if (Notification.permission === 'denied') paso2 = '<p>Los avisos están bloqueados para esta app. Actívalos en los ajustes de notificaciones del teléfono y vuelve a intentar.</p>';\n  else if (suscripcion) paso2 = `<p class=\"listo-ok\">Avisos activos para ${esc(yo || 'este teléfono')}.</p>\n      <div class=\"fila\"><button class=\"sut\" id=\"bProbar\">Probar el sonido</button><button class=\"sut\" id=\"bApagar\">Desactivar avisos</button></div>\n      <p class=\"mini\">Si el aviso llega pero sin sonido: en Android, mantén apretado el aviso, toca el engranaje y elige que suene (alerta o prioridad alta). Revisa también que el teléfono no esté en silencio o en No molestar.</p>`;\n  else paso2 = `<p>Después, activa los avisos para que te suene 30 minutos antes de tus tareas:</p><div class=\"fila\"><button class=\"ok\" id=\"bActivar\">Activar avisos con sonido</button></div>`;\n  el.innerHTML = `<h2 id=\"tAvi\">Avisos con sonido</h2>${paso1}${paso2}\n    <p class=\"mini\">El sonido depende del volumen y del modo silencio de tu teléfono.</p>`;\n  if ($('bInstalar')) $('bInstalar').onclick = async () => { const e = pedirInstalar; pedirInstalar = null; e.prompt(); try { await e.userChoice; } catch (x) {} pintarAvisos(); };\n  if ($('bActivar')) $('bActivar').onclick = () => yo ? activarAvisos() : pedirNombre(activarAvisos);\n  if ($('bProbar')) $('bProbar').onclick = async () => { try { await API.probarAviso(suscripcion.endpoint); toast('Aviso enviado: debería llegar en unos segundos.'); } catch (e) { toast(e.message); pintarAvisos(); } };\n  if ($('bApagar')) $('bApagar').onclick = apagarAvisos;\n}\n\nfunction b64aBytes(b) {\n  const s = atob(b.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((b.length + 3) % 4));\n  return Uint8Array.from(s, ch => ch.charCodeAt(0));\n}\nasync function registroSW() {\n  return navigator.serviceWorker.register('sw.js?api=' + encodeURIComponent(window.API_URL || ''));\n}\nasync function suscribirCon(clave) {\n  const reg = await registroSW(); await navigator.serviceWorker.ready;\n  let sub = await reg.pushManager.getSubscription();\n  if (sub) { try { await sub.unsubscribe(); } catch (e) {} }\n  sub = await reg.pushManager.subscribe({userVisibleOnly: true, applicationServerKey: b64aBytes(clave)});\n  await API.suscribir(yo, sub.endpoint);\n  try { localStorage.setItem('comisiones.clavePush', clave); } catch (e) {}\n  return sub;\n}\nasync function activarAvisos() {\n  try {\n    const permiso = await Notification.requestPermission();\n    if (permiso !== 'granted') { toast('Sin permiso no puedo avisarte. Puedes darlo en los ajustes del teléfono.'); pintarAvisos(); return; }\n    suscripcion = await suscribirCon(await API.clavePublicaAvisos());\n    pintarAvisos(); toast('Avisos activos. Prueba el sonido.');\n  } catch (e) { toast((e && e.message) || 'No pude activar los avisos.'); }\n}\nasync function apagarAvisos() {\n  try { if (suscripcion) { await API.desuscribir(suscripcion.endpoint); await suscripcion.unsubscribe(); } } catch (e) {}\n  suscripcion = null; pintarAvisos(); toast('Avisos desactivados en este teléfono.');\n}\nasync function revisarSuscripcion() {\n  if (MODO !== 'pwa' || !pushPosible()) return;\n  try {\n    const reg = await registroSW();\n    suscripcion = await reg.pushManager.getSubscription();\n    if (suscripcion && yo) {\n      // Si la clave de avisos del servidor cambió, se vuelve a suscribir solo (el permiso ya está dado).\n      let guardada = ''; try { guardada = localStorage.getItem('comisiones.clavePush') || ''; } catch (e) {}\n      const clave = await API.clavePublicaAvisos();\n      if (clave !== guardada && Notification.permission === 'granted') suscripcion = await suscribirCon(clave);\n      else await API.suscribir(yo, suscripcion.endpoint);\n    }\n  } catch (e) {}\n  pintarAvisos();\n}\n\n// ---------- Eventos ----------\n$('dias').addEventListener('click', e => {\n  const b = e.target.closest('button[data-dia]'); if (!b) return;\n  diaFiltro = b.dataset.dia; pintarEvento(); pintarLista();\n});\ndocument.querySelector('.filtros').addEventListener('click', e => {\n  const b = e.target.closest('button'); if (!b) return;\n  filtro = b.dataset.f;\n  document.querySelectorAll('.filtros button').forEach(x => x.setAttribute('aria-pressed', x === b));\n  pintarLista();\n});\n\n$('lista').addEventListener('change', e => {\n  const cb = e.target.closest('input[data-paso]'); if (!cb) return;\n  const id = cb.closest('[data-id]').dataset.id;\n  hacer({tipo: 'paso', id, paso: cb.dataset.paso, ok: cb.checked}, cb.checked ? 'Check marcado' : 'Check quitado');\n});\n$('lista').addEventListener('click', e => {\n  const b = e.target.closest('button[data-a]'); if (!b) return;\n  const id = b.dataset.id || b.closest('[data-id]').dataset.id;\n  const c = datos.comisiones.find(x => x.id === id); if (!c) return;\n  const a = b.dataset.a;\n  if (a === 'anotar') hacer({tipo: 'anotar', id}, 'Te anotaste en «' + c.nombre + '»');\n  else if (a === 'salir') hacer({tipo: 'salir', id}, 'Saliste de «' + c.nombre + '»');\n  else if (a === 'hecho') hacer({tipo: 'hecho', id}, '¡Bien! Ahora los demás pueden calificarla.');\n  else if (a === 'deshacer') hacer({tipo: 'deshacer', id}, 'Volvió a pendiente');\n  else if (a === 'calificar') calificar(c);\n  else if (a === 'asignar') asignarPersona(c);\n  else if (a === 'sacar') {\n    const n = b.dataset.persona;\n    abrir(`<h2>¿Sacar a ${esc(n)}?</h2><p>Sale de «${esc(c.nombre)}»${c.hora ? ' ' + esc(textoPlazo(c).toLowerCase()) : ''}. Sus checks quedan marcados.</p>\n      <div class=\"fila\"><button class=\"no\" id=\"sSi\">Sí, sacar</button><button class=\"sut\" id=\"sNo\">No</button></div>`);\n    $('sNo').onclick = cerrar;\n    $('sSi').onclick = () => { cerrar(); hacer({tipo: 'quitarPersona', id, persona: n}, n + ' salió de la tarea'); };\n  }\n  else if (a === 'editar') editar(c);\n  else if (a === 'recordar') recordar(c);\n  else if (a === 'pedir') pedirVerificacion(c);\n});\n$('bNueva').onclick = () => editar(null);\n$('bAdmin').onclick = () => admin ? salirAdmin() : entrarAdmin();\n$('bResumen').onclick = resumen;\n\npintarEvento(); setInterval(cuenta, 30000);\npintarHola();\nleer(false).then(() => { if (!yo) pedirNombre(); if (admin) cargarParticipantes(); revisarSuscripcion(); });\nsetInterval(() => {\n  if (document.visibilityState === 'visible' && !ocupado && !$('velo').classList.contains('ver')) leer(true);\n  const s = Math.round((Date.now() - ultimaLectura) / 1000);\n  if (ultimaLectura) $('actualizado').textContent = s < 60 ? 'Se actualiza sola cada 15 segundos.' : 'Última actualización hace ' + Math.round(s / 60) + ' min.';\n}, 15000);\ndocument.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') leer(true); });\n}\n</script>\n</body>\n</html>\n";
