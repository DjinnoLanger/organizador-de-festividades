const { JSDOM } = require('jsdom');
const S = require('./simulador.js')();
const html = S.ctx.doGet({ parameter: {} }).h.replace(/<link[^>]+fonts[^>]+>/g, '');
const errores = [];
const dom = new JSDOM(html, { runScripts: 'dangerously', url: 'https://n-abc.script.googleusercontent.com/userCodeAppPanel', pretendToBeVisual: true, beforeParse(w) {
  w.addEventListener('error', e => errores.push(e.message));
  const runner = () => { let ok, mal; const r = new Proxy({}, { get: (t, k) => k === 'withSuccessHandler' ? f => { ok = f; return r; } : k === 'withFailureHandler' ? f => { mal = f; return r; } :
    (...a) => setTimeout(() => { try { ok(JSON.parse(JSON.stringify(S.ctx[k](...a)))); } catch (e) { mal(new Error('Exception: ' + e.message)); } }, 10) }); return r; };
  w.google = { script: { get run() { return runner(); } } };
} });
const w = dom.window, d = w.document, $ = id => d.getElementById(id);
const esperar = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  await esperar(400);
  if (errores.length) throw new Error(errores.join());
  if ($('inicio').hidden) throw new Error('no muestra el inicio');
  $('bCrearEv').click(); await esperar(20);
  $('vNom').value = 'Cena'; $('vDesde').value = '2026-12-31'; $('vHasta').value = '2026-12-31'; $('vAdm').value = 'Djinno'; $('vPass').value = 'secreto1'; $('vRep').value = 'secreto1'; $('vOk').click(); await esperar(300);
  if (!d.querySelector('.inv')) throw new Error('sin invitación: ' + $('toast').textContent + ' ' + errores.join());
  const inv = d.querySelector('.inv').textContent;
  if (!/^https:\/\/script\.google\.com\/macros\/s\/X\/exec\?e=e[a-z0-9]+$/.test(inv)) throw new Error('enlace: ' + inv);
  $('mCerrar').click();
  const a = $('avisos').querySelector('a.inst');
  if (!a || !a.href.startsWith('https://djinnolanger.github.io/organizador-de-festividades/?api=https%3A%2F%2Fscript.google.com') || !a.href.includes('&e=e')) throw new Error('enlace instalar: ' + (a && a.href));
  $('aSalir').click(); await esperar(20);
  $('bAdmin').click(); await esperar(20); $('aUsu').value = 'Djinno'; $('aPass').value = 'mala123'; $('aOk').click(); await esperar(200);
  if ($('toast').textContent !== 'Usuario o contraseña incorrectos.') throw new Error('error sin limpiar prefijo: ' + $('toast').textContent);
  console.log('TODO OK [gas]', d.querySelectorAll('article.com').length, 'tarjetas'); process.exit(0);
})();
