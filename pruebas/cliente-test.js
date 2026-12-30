// Prueba la página: modo prueba (demo.html) y app instalable (con el servidor simulado detrás).
const { JSDOM } = require('jsdom'); const fs = require('fs');
const BASE = require('path').join(__dirname, '../dist/') + '/';
const modo = process.argv[2] || 'demo';
let html, S = null, url = 'https://ejemplo.test/demo.html';
if (modo === 'demo') html = fs.readFileSync(BASE + 'sitio/demo.html', 'utf8');
else {
  S = require('./simulador.js')();
  html = fs.readFileSync(BASE + 'app-instalable/index.html', 'utf8').replace('<script src="config.js"></script>', '<script>window.CONFIG_APP = {api: ""};</script>');
  url = 'https://djinnolanger.github.io/organizador-de-festividades/?api=' + encodeURIComponent('https://script.google.com/macros/s/ABC_123/exec');
}
html = html.replace(/<link[^>]+fonts[^>]+>/g, '');
const errores = [];
const dom = new JSDOM(html, { runScripts: 'dangerously', url, pretendToBeVisual: true,
  beforeParse(w) {
    w.addEventListener('error', e => errores.push(e.message));
    w.navigator.clipboard = { writeText: async () => {} };
    w.scrollTo = () => {}; w.HTMLElement.prototype.scrollIntoView = function () {};
    if (S) {
      w.fetch = async (u, o) => { await new Promise(r => setTimeout(r, 15)); const t = S.ctx.doPost({ postData: { contents: o.body } }).t; return { json: async () => JSON.parse(t) }; };
      w.Notification = { permission: 'default', requestPermission: async () => { w.Notification.permission = 'granted'; return 'granted'; } };
      w.PushManager = function () {};
      let sub = null;
      const reg = { pushManager: { getSubscription: async () => sub, subscribe: async o => { sub = { endpoint: 'https://fcm.googleapis.com/fcm/send/tel1', unsubscribe: async () => { sub = null; } }; reg.clave = o.applicationServerKey; return sub; } } };
      Object.defineProperty(w.navigator, 'serviceWorker', { value: { register: async u => { reg.url = u; return reg; }, ready: Promise.resolve(reg) } });
      w.__reg = reg;
    }
  } });
const w = dom.window, d = w.document, $ = id => d.getElementById(id);
const esperar = ms => new Promise(r => setTimeout(r, ms));
const ok = (c, m) => { if (!c) { console.error('FALLA [' + modo + ']:', m); console.error(errores); process.exit(1); } console.log('ok -', m); };
const btn = (txt, raiz = d) => [...raiz.querySelectorAll('button')].find(b => b.textContent.trim() === txt);
const tarjeta = n => [...d.querySelectorAll('article.com')].find(a => a.querySelector('h3').textContent.startsWith(n));
let E = '';
const comoUsuario = async token => {   // como si abriera su enlace personal en este teléfono
  if (token) w.localStorage.setItem('fest3.yo.' + E, token); else w.localStorage.removeItem('fest3.yo.' + E);
  $('bOtroEv').click(); await esperar(30);
  $('inicio').querySelector(`[data-ev="${E}"]`).click(); await esperar(400);
};
const entrarAdmin = async () => { $('bAdmin').click(); await esperar(20); $('aUsu').value = 'Djinno'; $('aPass').value = 'secreto1'; $('aOk').click(); await esperar(1000); };
const marcarTodo = async n => { for (const cb of [...tarjeta(n).querySelectorAll('input[data-paso]')]) { const c = tarjeta(n).querySelector(`input[data-paso="${cb.dataset.paso}"]`); if (c.checked) continue; c.checked = true; c.dispatchEvent(new w.Event('change', { bubbles: true })); await esperar(300); } };
(async () => {
  await esperar(600);
  ok(errores.length === 0, 'sin errores al cargar');
  if (S) ok(w.API_URL === 'https://script.google.com/macros/s/ABC_123/exec' && w.location.search === '', 'toma el enlace ?api= y lo limpia');
  ok(!$('inicio').hidden && $('vistaEvento').hidden && $('tEvento').textContent === 'Organizador de festividades' && !$('velo').classList.contains('ver'), 'parte de cero: inicio para crear un evento');
  ok(d.querySelector('style').textContent.includes('#cfe9f8') && !d.querySelector('style').textContent.includes('#2b1830'), 'colores pastel y celeste');
  $('bCrearEv').click(); await esperar(20);
  $('vNom').value = 'Año Nuevo Familia Norambuena'; $('vDesde').value = '2026-12-31'; $('vHasta').value = '2027-01-05'; $('vHora').value = '20:00';
  $('vAdm').value = 'Djinno'; $('vPass').value = 'secreto1'; $('vRep').value = 'secreto1'; $('vOk').click(); await esperar(50);
  ok($('toast').textContent.includes('1 a 5 días'), 'no deja más de 5 días');
  $('vHasta').value = '2027-01-01'; $('vRep').value = 'otra'; $('vOk').click(); await esperar(30);
  ok($('toast').textContent.includes('no son iguales'), 'contraseñas distintas');
  $('vRep').value = 'secreto1'; $('vEj').checked = true; $('vOk').click(); await esperar(700);
  const inv = d.querySelector('.inv').textContent;
  E = (/[?&]e=([^&]+)/.exec(inv) || [])[1] || '';
  ok($('hoja').textContent.includes('¡Evento creado!') && E && !inv.includes('&u='), 'evento creado: muestra el enlace de invitación ' + inv);
  ok(decodeURIComponent(d.querySelector('.enl .wa').href).includes('¡Te invito a Año Nuevo Familia Norambuena!'), 'invitación lista por WhatsApp');
  $('mCerrar').click(); await esperar(20);
  ok($('tEvento').textContent === 'Año Nuevo Familia Norambuena' && $('hola').textContent.includes('Djinno') && $('admbar').textContent.includes('Administras «Año Nuevo Familia Norambuena»'), 'quien crea queda como administrador y como participante');
  ok(d.querySelectorAll('article.com').length === 10 && !$('bNueva').hidden, '10 tareas de ejemplo y botón para agregar');
  ok($('wsp').textContent.includes('Usuarios (1)') && $('wsp').textContent.includes('Djinno') && !btn('Dar de baja', $('wsp')), 'listado de usuarios: el administrador no se da de baja');
  // alta de Ana
  $('uAlta').click(); await esperar(20); $('uNom').value = 'Ana'; $('uTel').value = '9 8765 4321'; $('uOk').click(); await esperar(600);
  const enlaceAna = d.querySelector('.inv').textContent;
  const tA = (/[?&]u=([^&]+)/.exec(enlaceAna) || [])[1];
  ok($('hoja').textContent.includes('Enlace personal de Ana') && tA && enlaceAna.includes('e=' + E), 'alta de Ana con su enlace personal');
  ok(d.querySelector('.enl a.wa').href.startsWith('https://wa.me/56987654321?text='), 'mandarle el enlace por WhatsApp a su número');
  $('mCerrar').click(); await esperar(20);
  ok($('wsp').textContent.includes('Usuarios (2)') && $('wsp').textContent.includes('+56 9 8765 4321'), 'Ana aparece en el listado con su WhatsApp');
  // Ana entra con su enlace
  await comoUsuario(tA);
  ok($('hola').textContent.includes('Ana') && !$('admbar').textContent && $('bNueva').hidden, 'Ana entra con su enlace, sin modo administrador');
  const mesa = () => tarjeta('Poner la mesa');
  ok(mesa().querySelectorAll('input[data-paso]').length === 5 && [...mesa().querySelectorAll('input[data-paso]')].every(i => i.disabled), 'checks bloqueados si no estás en la tarea');
  btn('Me anoto', mesa()).click(); await esperar(400);
  ok(mesa().classList.contains('mia') && ![...mesa().querySelectorAll('input[data-paso]')].some(i => i.disabled), 'Ana anotada, checks activos');
  btn('Me anoto', tarjeta('Postre')).click(); await esperar(400);
  await marcarTodo('Poner la mesa');
  ok(mesa().querySelector('.est').textContent === 'Lista, por calificar', 'al marcar todo queda lista');
  btn('Recordatorio', mesa()).click(); await esperar(30);
  ok($('rCal').href.includes('dates=20261231T200000/20261231T203000'), 'alarma en calendario 30 min antes');
  $('mCerrar').click();
  // Pedro se registra con el enlace de invitación
  await comoUsuario('');
  ok($('velo').classList.contains('ver') && $('hoja').textContent.includes('Registro como cooperador') && $('hoja').textContent.includes('Entrar como administrador'), 'al abrir la invitación: cooperador o administrador');
  $('bvCoop').click(); await esperar(20);
  ok($('nNombre') && $('hoja').querySelector('h2').textContent === 'Registro como cooperador', 'registro como cooperador');
  $('nNombre').value = 'ana'; $('nOk').click(); await esperar(400);
  ok($('toast').textContent.includes('Ya hay alguien registrado como Ana'), 'no se puede usar el nombre de otra persona');
  $('nNombre').value = 'Pedro'; $('nTel').value = '123'; $('nOk').click(); await esperar(400);
  ok($('toast').textContent.includes('válido'), 'WhatsApp inválido no pasa');
  $('nTel').value = ''; $('nOk').click(); await esperar(600);
  ok($('hola').textContent.includes('Pedro') && !$('velo').classList.contains('ver'), 'Pedro registrado');
  const tP = w.localStorage.getItem('fest3.yo.' + E);
  ok(!btn('Me anoto', tarjeta('Postre')) && btn('Cupo completo', tarjeta('Postre')), 'cupo completo cierra la inscripción en la tarea');
  btn('Calificar', mesa()).click(); await esperar(30);
  $('kOk').click(); await esperar(30); ok($('toast').textContent.includes('Elige'), 'exige estrellas');
  d.querySelector('[data-e="4"]').click(); $('kCom').value = 'faltaron servilletas'; $('kOk').click(); await esperar(400);
  ok(mesa().querySelector('.est').textContent === 'Calificada' && mesa().textContent.includes('Pedro') && mesa().textContent.includes('faltaron servilletas'), 'Pedro califica con 4 estrellas');
  ok($('ley').textContent.includes('Nota del grupo: 4'), 'nota del grupo');
  btn('Ver como tabla').click(); await esperar(20);
  ok(d.querySelectorAll('tbody tr').length === 10, 'vista en tabla');
  btn('Todas').click(); await esperar(20);
  // administrador
  await entrarAdmin();
  ok($('admbar').textContent.includes('Administras') && $('hola').textContent.includes('Pedro'), 'entra como administrador en el teléfono de Pedro');
  const filaAna = [...d.querySelectorAll('#wsp .per')].find(x => x.querySelector('b').textContent === 'Ana');
  ok(filaAna.textContent.includes('Poner la mesa') && filaAna.textContent.includes('Postre'), 'listado: las tareas que eligió Ana');
  ok(decodeURIComponent(filaAna.querySelector('a.wa').href).includes('Tus tareas para Año Nuevo Familia Norambuena') || decodeURIComponent(filaAna.querySelector('a.wa').href).includes('te recuerdo'), 'recordatorio por WhatsApp para Ana');
  $('bNueva').click(); await esperar(20);
  $('eNom').value = 'Traer el pan'; $('eDesc').value = 'Comprar marraquetas'; d.querySelector('#eHor [data-k=hora]').value = '19:30'; $('ePasos').value = 'Ir a la panadería\n\nPagar';
  $('eMasHor').click(); await esperar(10);
  const filas = d.querySelectorAll('#eHor .hor');
  filas[1].querySelector('[data-k=fecha]').value = '2027-01-01'; filas[1].querySelector('[data-k=hora]').value = '09:00'; filas[1].querySelector('[data-k=cupos]').value = '3'; filas[1].querySelector('[data-k=minimo]').value = '2'; filas[1].querySelector('[data-k=momento]').value = 'Desayuno';
  $('eOk').click(); await esperar(500);
  const panes = () => [...d.querySelectorAll('article.com')].filter(a => a.querySelector('h3').textContent.startsWith('Traer el pan'));
  ok(panes().length === 2 && panes()[0].querySelectorAll('input[data-paso]').length === 2 && [...panes()[1].querySelectorAll('.gente small')].pop().textContent === '0 de 3 · mínimo 2', 'tarea con micro tareas, dos horarios, mínimo y máximo');
  btn('+ Agregar persona', panes()[1]).click(); await esperar(20);
  ok(!btn('Desconocido', $('hoja')) && btn('Ana', $('hoja')) && btn('Pedro', $('hoja')), 'solo se asignan usuarios del evento');
  btn('Ana', $('hoja')).click(); await esperar(500);
  ok(panes()[1].querySelector('.gente').textContent.includes('Ana'), 'administrador agrega a Ana');
  // baja de Pedro
  btn('Me anoto', panes()[1]).click(); await esperar(400);
  const filaPedro = () => [...d.querySelectorAll('#wsp .per')].find(x => x.querySelector('b').textContent === 'Pedro');
  btn('Dar de baja', filaPedro()).click(); await esperar(20); $('uSi').click(); await esperar(700);
  ok(filaPedro().textContent.includes('De baja') && !panes()[1].querySelector('.gente').textContent.includes('Pedro') && $('wsp').textContent.includes('Dados de baja'), 'baja: Pedro sale de las tareas pendientes');
  // cerrar inscripción
  btn('Datos del evento', $('admbar')).click(); await esperar(20); $('vIns').checked = false; $('vOk').click(); await esperar(500);
  btn('Cerrar sesión de administrador', $('admbar')).click(); await esperar(20);
  ok(!$('admbar').textContent && !$('wsp').textContent, 'salir del modo administrador oculta los números');
  await comoUsuario(tP);
  ok(!$('hola').textContent.includes('Pedro') && $('aviso').textContent.includes('Quedaste fuera'), 'Pedro ve que quedó fuera');
  await comoUsuario('');
  $('bvCoop').click(); await esperar(20);
  ok($('hoja').textContent.includes('Inscripción cerrada'), 'con la inscripción cerrada no se puede registrar');
  $('nNo').click();
  $('bAdmin').click(); await esperar(20); $('aUsu').value = 'Pedro'; $('aPass').value = 'secreto1'; $('aOk').click(); await esperar(400);
  ok($('toast').textContent.includes('incorrectos') && !$('admbar').textContent, 'otro usuario no entra como administrador');
  $('aNo').click();
  await comoUsuario(tA);
  $('bResumen').click(); await esperar(20);
  ok($('hoja').textContent.includes('Tareas de Año Nuevo Familia Norambuena') && $('hoja').textContent.includes('Poner la mesa'), 'resumen para el grupo');
  $('mCerrar').click();
  if (S) {
    ok($('avisos').textContent.includes('Android') || $('avisos').textContent.includes('computador'), 'muestra cómo instalar');
    const ev = new w.Event('beforeinstallprompt'); let pidio = false; ev.prompt = () => { pidio = true; }; ev.userChoice = Promise.resolve({ outcome: 'accepted' });
    w.dispatchEvent(ev); await esperar(20);
    btn('Instalar app').click(); await esperar(30); ok(pidio, 'botón Instalar app usa el aviso del navegador');
    btn('Activar avisos con sonido').click(); await esperar(600);
    ok($('avisos').textContent.includes('Avisos activos para Ana') && w.__reg.url.startsWith('sw.js?api=https%3A%2F%2Fscript.google.com'), 'avisos activos y SW con api');
    ok(S.ctx.leerAvisos_(S.libro()).some(a => a.nombre === 'Ana' && a.endpoint.endsWith('tel1')), 'suscripción guardada con el nombre de Ana');
    S.enviados.length = 0; btn('Probar el sonido').click(); await esperar(300);
    ok(S.enviados.length === 1 && $('toast').textContent.includes('debería llegar'), 'probar el sonido envía un aviso');
    btn('Desactivar avisos').click(); await esperar(300);
    ok(!S.ctx.leerAvisos_(S.libro()).length && btn('Activar avisos con sonido'), 'desactivar');
  } else {
    ok($('avisos').textContent.includes('Instala la app en tu teléfono'), 'modo prueba explica la app instalable');
  }
  // cerrar sesión
  $('bCerrarSesion').click(); await esperar(20);
  ok(!$('csAdmin') && $('csTodo'), 'cerrar sesión de participante');
  $('csTodo').click(); await esperar(30);
  ok($('hola').textContent.includes('Registro como cooperador') && !w.localStorage.getItem('fest3.yo.' + E) && !$('bCerrarSesion'), 'cerró la sesión de Ana en este teléfono');
  await entrarAdmin();
  $('bCerrarSesion').click(); await esperar(20);
  $('csAdmin').click(); await esperar(30);
  ok(!$('admbar').textContent && $('hola').textContent.includes('Djinno') && $('bCerrarSesion'), 'cerrar sesión de administrador deja seguir como participante');
  // seguridad: nombres raros
  await entrarAdmin();
  $('uAlta').click(); await esperar(20); $('uNom').value = '<img src=x onerror=alert(1)>'; $('uOk').click(); await esperar(600); $('mCerrar').click();
  ok(!d.querySelector('#wsp img') && $('wsp').textContent.includes('<img'), 'nombres escapados');
  // otro evento desde el inicio
  $('bOtroEv').click(); await esperar(30);
  ok(!$('inicio').hidden && $('inicio').textContent.includes('Año Nuevo Familia Norambuena') && !$('admbar').textContent, 'inicio muestra tus eventos y sale del modo administrador');
  // inicio de administrador
  ok($('inicio').textContent.includes('Entrar como administrador') && $('inicio').textContent.includes('Registro como cooperador'), 'el inicio ofrece entrar como administrador o registro como cooperador');
  $('iUsu').value = 'Djinno'; $('iPass').value = 'mala123'; $('iEntrar').click(); await esperar(500);
  ok($('toast').textContent.includes('incorrectos') && !$('inicio').hidden, 'contraseña equivocada no entra');
  w.localStorage.clear();
  $('iUsu').value = 'djinno'; $('iPass').value = 'secreto1'; $('iEntrar').click(); await esperar(1200);
  ok($('inicio').hidden && $('tEvento').textContent === 'Año Nuevo Familia Norambuena' && $('admbar').textContent.includes('Administras') && $('hola').textContent.includes('Djinno') && $('wsp').textContent.includes('Usuarios'), 'nombre y contraseña llevan directo a su evento como administrador');
  ok(errores.length === 0, 'sin errores: ' + errores.join());
  console.log('TODO OK [' + modo + ']'); process.exit(0);
})();
