// Prueba la página: modo prueba (demo.html) y app instalable (con el servidor simulado detrás).
const { JSDOM } = require('jsdom'); const fs = require('fs');
const BASE = require('path').join(__dirname, '../dist/') + '/';
const modo = process.argv[2] || 'demo';
let html, S = null, url = 'https://ejemplo.test/demo.html';
if (modo === 'demo') html = fs.readFileSync(BASE + 'sitio/demo.html', 'utf8');
else {
  S = require('./simulador.js')();
  html = fs.readFileSync(BASE + 'app-instalable/index.html', 'utf8').replace('<script src="config.js"></script>', '<script>window.CONFIG_APP = {api: ""};</script>');
  url = 'https://djinnolanger.github.io/ano-nuevo-familia-norambuena/?api=' + encodeURIComponent('https://script.google.com/macros/s/ABC_123/exec');
}
html = html.replace(/<link[^>]+fonts[^>]+>/g, '');
const errores = []; let llamadas = [];
const dom = new JSDOM(html, { runScripts: 'dangerously', url, pretendToBeVisual: true,
  beforeParse(w) {
    w.addEventListener('error', e => errores.push(e.message));
    w.navigator.clipboard = { writeText: async () => {} };
    if (S) {
      w.fetch = async (u, o) => { const b = JSON.parse(o.body); llamadas.push(b.fn); await new Promise(r => setTimeout(r, 20));
        const t = S.ctx.doPost({ postData: { contents: o.body } }).t; return { json: async () => JSON.parse(t) }; };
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
const tarjeta = n => [...d.querySelectorAll('article.com')].find(a => a.querySelector('h3').textContent === n);
const soy = async (n, tel) => { $('bCambiar').click(); await esperar(20); $('nNombre').value = n; if (tel) $('nTel').value = tel; $('nOk').click(); await esperar(tel ? 500 : 30); };
const marcarTodo = async (n) => { for (const cb of [...tarjeta(n).querySelectorAll('input[data-paso]')]) { const c = tarjeta(n).querySelector(`input[data-paso="${cb.dataset.paso}"]`); if (c.checked) continue; c.checked = true; c.dispatchEvent(new w.Event('change', { bubbles: true })); await esperar(400); } };
(async () => {
  await esperar(800);
  ok(errores.length === 0, 'sin errores al cargar');
  if (S) ok(w.API_URL === 'https://script.google.com/macros/s/ABC_123/exec' && w.location.search === '', 'toma el enlace ?api= y lo limpia');
  ok($('velo').classList.contains('ver') && $('hoja').textContent.includes('¿Quién eres?') && $('nTel'), 'pide nombre y WhatsApp');
  if (S) {
    ok(d.querySelectorAll('article.com').length === 0 && $('lista').textContent.includes('Todavía no hay eventos') && $('tEvento').textContent === 'Organizador de festividades', 'sin evento al comienzo');
    $('nNombre').value = 'Admin'; $('nOk').click(); await esperar(50);
    $('bAdmin').click(); await esperar(20);
    ok($('hoja').textContent.includes('Crear la contraseña'), 'primera vez pide crear contraseña');
    $('cUsu').value = 'Norambuena'; $('cNue').value = 'secreto1'; $('cRep').value = 'secreto1'; $('cOk').click(); await esperar(700);
    ok($('hoja').textContent.includes('Crear el evento'), 'después pide crear el evento');
    $('vNom').value = 'Año Nuevo Familia Norambuena'; $('vDesde').value = '2026-12-31'; $('vHasta').value = '2027-01-05'; $('vHora').value = '20:00'; $('vOk').click(); await esperar(100);
    ok($('toast').textContent.includes('1 a 5 días'), 'no deja más de 5 días');
    $('vHasta').value = '2027-01-01'; $('vEj').checked = true; $('vOk').click(); await esperar(700);
    ok($('hoja').textContent.includes('Invitación a Año Nuevo Familia Norambuena') && /^https:\/\/script.google.com\/macros\/s\/X\/exec\?e=e[a-z0-9]+$/.test(d.querySelector('.inv').textContent), 'muestra la invitación con el enlace');
    ok(decodeURIComponent(d.querySelector('.enl .wa').href).includes('¡Te invito a Año Nuevo Familia Norambuena!'), 'invitación por WhatsApp');
    $('iCopiar').click(); await esperar(20); $('mCerrar').click();
    btn('Salir', $('admbar')).click(); await esperar(20);
    $('bCambiar').click(); await esperar(20);
  }
  ok($('tEvento').textContent === 'Año Nuevo Familia Norambuena' && $('cuando').textContent.includes('31 de diciembre'), 'título del evento y días: ' + $('cuando').textContent);
  ok(d.querySelectorAll('article.com').length === 10 && d.querySelectorAll('h2.dia').length === 1 && d.querySelectorAll('h3.momento').length === 1 && d.querySelectorAll('#dias button').length === 3, '10 tarjetas: todas de la cena del 31 (la loza de madrugada también)');
  $('nNombre').value = 'Ana'; $('nTel').value = '123'; $('nOk').click(); await esperar(500);
  ok($('velo').classList.contains('ver') && $('toast').textContent.includes('válido'), 'WhatsApp inválido no pasa');
  $('nTel').value = '9 8765 4321'; $('nOk').click(); await esperar(500);
  ok($('hola').textContent.includes('Ana') && !$('velo').classList.contains('ver'), 'Ana registrada');
  const mesa = () => tarjeta('Poner la mesa');
  ok(mesa().querySelector('.plazo').textContent.includes('Hasta las 20:30'), 'hora límite');
ok(mesa().querySelector('.cupo.falta').textContent === 'Faltan 1 para el mínimo' && [...mesa().querySelectorAll('.gente small')].pop().textContent === '0 de 2 · mínimo 1', 'muestra mínimo y máximo');
  ok(mesa().querySelectorAll('input[data-paso]').length === 5 && [...mesa().querySelectorAll('input[data-paso]')].every(i => i.disabled), 'checks bloqueados si no estás en la tarea');
  ok(!btn('Editar tarea') && $('bNueva').hidden, 'sin admin no se edita');
  btn('Me anoto', mesa()).click(); await esperar(400);
  ok(mesa().classList.contains('mia') && ![...mesa().querySelectorAll('input[data-paso]')].some(i => i.disabled), 'Ana anotada, checks activos');
  ok(mesa().querySelector('.cupo.ok'), 'mínimo cubierto');
  btn('Me anoto', tarjeta('Postre')).click(); await esperar(400);
  await soy('Pedro');
  ok(!btn('Me anoto', tarjeta('Postre')) && btn('Cupo completo', tarjeta('Postre')).disabled && tarjeta('Postre').querySelector('.cupo.lleno'), 'cupo completo cierra la inscripción');
  await soy('Ana');
  btn('Salirme', tarjeta('Postre')).click(); await esperar(400);
  await marcarTodo('Poner la mesa');
  ok(mesa().querySelector('.est').textContent === 'Lista, por calificar' && mesa().querySelector('.quien').textContent.includes('Ana'), 'al marcar todo queda lista');
  btn('Recordatorio', mesa()).click(); await esperar(30);
  ok($('rCal').href.includes('dates=20261231T200000/20261231T203000'), 'alarma en calendario 30 min antes');
  ok(d.querySelector('.enl .wa').href.startsWith('https://wa.me/?text=') && d.querySelector('.enl .sms').href.startsWith('sms:?body='), 'WhatsApp y SMS');
  $('mCerrar').click();
  ok(!btn('Calificar', mesa()), 'no califica su propia tarea');
  await soy('Pedro');
  btn('Calificar', mesa()).click(); await esperar(30);
  $('kOk').click(); await esperar(30); ok($('toast').textContent.includes('Elige'), 'exige estrellas');
  d.querySelector('[data-e="4"]').click(); $('kCom').value = 'faltaron servilletas'; $('kOk').click(); await esperar(400);
  ok(mesa().querySelector('.est').textContent === 'Calificada' && mesa().querySelector('.prom').textContent.includes('4 de 5') && mesa().textContent.includes('faltaron servilletas'), 'calificada con 4 estrellas y comentario');
  await soy('Luisa');
  btn('Calificar', mesa()).click(); await esperar(30); d.querySelector('[data-e="5"]').click(); $('kOk').click(); await esperar(400);
  ok(mesa().querySelector('.prom').textContent.includes('4,5 de 5 · 2 calificaciones'), 'promedio 4,5');
  ok($('ley').textContent.includes('Nota de la familia: 4,5'), 'nota general');
  ok($('tAv').textContent === '1 de 10 tareas listas', 'avance: ' + $('tAv').textContent);
  btn('Ver como tabla').click(); await esperar(20);
  ok(d.querySelectorAll('tbody tr').length === 10 && d.querySelector('tbody').textContent.includes('5 de 5 checks') && d.querySelector('tbody').textContent.includes('4,5 de 5 estrellas'), 'tabla con checks y estrellas');
  btn('Todas').click(); await esperar(20);
  // admin
  $('bAdmin').click(); await esperar(20);
  if (S) { $('aUsu').value = 'Norambuena'; $('aPass').value = 'secreto1'; $('aOk').click(); await esperar(700); }
  else {
    ok($('hoja').textContent.includes('Crear la contraseña'), 'primera vez pide crear contraseña');
    $('cUsu').value = 'Norambuena'; $('cNue').value = 'secreto1'; $('cRep').value = 'secreto1'; $('cOk').click(); await esperar(700);
  }
  ok(!$('bNueva').hidden && $('admbar').textContent.includes('Administrador general'), 'modo administrador general');
  ok(!Object.keys(w.localStorage).some(k => k.includes('admin')), 'sesión admin fuera de localStorage');
  const per = [...d.querySelectorAll('#wsp .per')].find(x => x.textContent.includes('Ana'));
  ok(per && per.textContent.includes('+56 9 8765 4321'), 'admin ve el WhatsApp de Ana');
  ok(decodeURIComponent(per.querySelector('a.wa').href).includes('para Año Nuevo Familia Norambuena'), 'mensaje con el nombre del evento');
  const wa = per.querySelector('a.wa').href; ok(wa.startsWith('https://wa.me/56987654321?text=') && decodeURIComponent(wa).includes('Tus tareas para Año Nuevo Familia Norambuena ya están listas'), 'mensaje listo para Ana');
  ok(!d.querySelector('article').textContent.includes('8765'), 'el número no aparece en las tareas');
  $('bNueva').click(); await esperar(20);
  $('eNom').value = 'Traer el pan'; $('eDesc').value = 'Comprar marraquetas'; d.querySelector('#eHor [data-k=hora]').value = '19:30'; $('ePasos').value = 'Ir a la panadería\n\nPagar';
  $('eMasHor').click(); await esperar(10);
  const filas = d.querySelectorAll('#eHor .hor'); ok(filas.length === 2, 'agrega un segundo horario');
  filas[1].querySelector('[data-k=fecha]').value = '2027-01-01'; filas[1].querySelector('[data-k=hora]').value = '09:00'; filas[1].querySelector('[data-k=cupos]').value = '3'; filas[1].querySelector('[data-k=minimo]').value = '2'; filas[1].querySelector('[data-k=momento]').value = 'Desayuno';
  $('eOk').click(); await esperar(500);
  const panes = [...d.querySelectorAll('article.com')].filter(a => a.querySelector('h3').textContent.startsWith('Traer el pan'));
  ok(panes.length === 2 && panes[0].querySelector('.rep').textContent.includes('2 veces') && panes[0].querySelectorAll('input[data-paso]').length === 2, 'tarea repetida en 2 horarios con micro tareas');
  ok(d.querySelector('article.com h3').textContent.startsWith('Traer el pan'), 'primera por hora');
  ok([...panes[1].querySelectorAll('.gente small')].pop().textContent === '0 de 3 · mínimo 2', 'cupo propio del segundo horario');
  btn('+ Agregar persona', panes[1]).click(); await esperar(20);
  btn('Ana', $('hoja')).click(); await esperar(500);
  let pan2 = [...d.querySelectorAll('article.com')].filter(a => a.querySelector('h3').textContent.startsWith('Traer el pan'))[1];
  ok(pan2.querySelector('.gente').textContent.includes('Ana') && [...pan2.querySelectorAll('.gente small')].pop().textContent === '1 de 3 · mínimo 2', 'admin agrega a Ana al segundo horario');
  pan2.querySelector('button[data-a=sacar]').click(); await esperar(20); $('sSi').click(); await esperar(500);
  pan2 = [...d.querySelectorAll('article.com')].filter(a => a.querySelector('h3').textContent.startsWith('Traer el pan'))[1];
  ok(!pan2.querySelector('.gente').textContent.includes('Ana'), 'admin saca a Ana');
  btn('Editar tarea', [...d.querySelectorAll('article.com')].find(a => a.querySelector('h3').textContent.startsWith('Traer el pan'))).click(); await esperar(20);
  ok($('ePasos').value === 'Ir a la panadería\nPagar' && d.querySelectorAll('#eHor .hor').length === 2, 'editor muestra micro tareas y horarios');
  btn('Borrar la tarea en todos sus horarios').click(); await esperar(20); $('bSi').click(); await esperar(500);
  ok(![...d.querySelectorAll('article.com h3')].some(h => h.textContent.startsWith('Traer el pan')), 'tarea borrada en todos sus horarios');
  btn('Invitar', $('admbar')).click(); await esperar(20); ok($('hoja').textContent.includes('Invitación'), 'botón Invitar'); $('mCerrar').click();
  [...d.querySelectorAll('#dias button')][2].click(); await esperar(20);
  ok(d.querySelectorAll('article.com').length === 0, 'filtro del 1 de enero: sin tareas (la loza cuenta en la noche del 31)');
  d.querySelector('#dias button').click(); await esperar(20);
  btn('Salir', $('admbar')).click(); await esperar(20); ok($('bNueva').hidden && !$('wsp').textContent, 'salió del admin y se ocultan los números');
  $('bAdmin').click(); await esperar(20); $('aUsu').value = 'Pedro'; $('aPass').value = 'secreto1'; $('aOk').click(); await esperar(500);
  ok($('bNueva').hidden && $('toast').textContent.includes('incorrectos'), 'otro usuario no entra');
  $('aNo').click();
  $('bResumen').click(); await esperar(20);
  ok($('hoja').textContent.includes('Cena, Poner la mesa (hasta las 20:30, jue, 31 dic): Ana, calificada') && $('hoja').textContent.includes('Tareas de Año Nuevo Familia Norambuena'), 'resumen para el grupo');
  $('mCerrar').click();
  // avisos
  if (S) {
    ok($('avisos').textContent.includes('Android') || $('avisos').textContent.includes('computador'), 'muestra cómo instalar');
    const ev = new w.Event('beforeinstallprompt'); let pidio = false; ev.prompt = () => { pidio = true; }; ev.userChoice = Promise.resolve({ outcome: 'accepted' });
    w.dispatchEvent(ev); await esperar(20);
    btn('Instalar app').click(); await esperar(30); ok(pidio, 'botón Instalar app usa el aviso del navegador');
    await soy('Ana');
    btn('Activar avisos con sonido').click(); await esperar(600);
    ok($('avisos').textContent.includes('Avisos activos para Ana') && w.__reg.url.startsWith('sw.js?api=https%3A%2F%2Fscript.google.com'), 'avisos activos y SW con api');
    ok(S.ctx.leerAvisos_(S.libro()).some(a => a.nombre === 'Ana' && a.endpoint.endsWith('tel1')), 'suscripción guardada en la planilla');
    S.enviados.length = 0; btn('Probar el sonido').click(); await esperar(300);
    ok(S.enviados.length === 1 && $('toast').textContent.includes('debería llegar'), 'probar sonido envía un aviso: ' + S.enviados.length + ' ' + $('toast').textContent);
    btn('Desactivar avisos').click(); await esperar(300);
    ok(!S.ctx.leerAvisos_(S.libro()).length && btn('Activar avisos con sonido'), 'desactivar');
    // otro evento, con su propia administradora
    $('bAdmin').click(); await esperar(20); $('aUsu').value = 'Norambuena'; $('aPass').value = 'secreto1'; $('aOk').click(); await esperar(700);
    btn('Eventos', $('admbar')).click(); await esperar(20); $('evNuevo').click(); await esperar(20);
    ok($('vAdm').value === 'Norambuena', 'quien crea el evento queda de administrador por defecto');
    $('vNom').value = 'Cumple Carla'; $('vDesde').value = '2027-03-10'; $('vHasta').value = '2027-03-10'; $('vAdm').value = 'Carla'; $('vPass').value = 'carla123'; $('vRep').value = 'carla123'; $('vOk').click(); await esperar(800);
    ok($('tEvento').textContent === 'Cumple Carla' && d.querySelectorAll('article.com').length === 0 && d.querySelector('.inv').textContent.includes('?e='), 'segundo evento creado, con su propio enlace');
    $('mCerrar').click(); btn('Salir', $('admbar')).click(); await esperar(20);
    $('bAdmin').click(); await esperar(20); $('aUsu').value = 'Carla'; $('aPass').value = 'carla123'; $('aOk').click(); await esperar(700);
    ok($('admbar').textContent.includes('Administras «Cumple Carla»') && !btn('Eventos', $('admbar')) && !$('bNueva').hidden, 'Carla administra solo su evento');
    $('bOtroEv').click(); await esperar(20); [...$('hoja').querySelectorAll('[data-ev]')].find(b => b.textContent === 'Abrir').click(); await esperar(800);
    ok($('tEvento').textContent === 'Año Nuevo Familia Norambuena' && $('bNueva').hidden && !$('admbar').textContent, 'al cambiar de evento Carla deja de ser administradora');
  } else {
    ok($('avisos').textContent.includes('Instala la app en tu teléfono'), 'modo prueba explica la app instalable');
  }
  // seguridad
  await soy('<img src=x onerror=alert(1)>');
  btn('Me anoto', tarjeta('Postre')).click(); await esperar(400);
  ok(!d.querySelector('article img') && tarjeta('Postre').textContent.includes('<img'), 'nombres escapados');
  ok(errores.length === 0, 'sin errores: ' + errores.join());
  console.log('TODO OK [' + modo + ']'); process.exit(0);
})();
