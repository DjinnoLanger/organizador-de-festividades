const { JSDOM } = require('jsdom');
const S = require('./simulador.js')();
const html = S.ctx.doGet().h.replace(/<link[^>]+fonts[^>]+>/g, '');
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
  $('nNombre').value = 'Ana'; $('nTel').value = 'abc'; $('nOk').click(); await esperar(200);
  if (!$('toast').textContent.startsWith('El número')) throw new Error('error sin limpiar prefijo: ' + $('toast').textContent);
  $('nTel').value = ''; $('nOk').click(); await esperar(100);
  const a = $('avisos').querySelector('a.inst');
  if (!a || !a.href.startsWith('https://djinnolanger.github.io/organizador-de-festividades/?api=https%3A%2F%2Fscript.google.com')) throw new Error('enlace instalar: ' + (a && a.href));
  console.log('TODO OK [gas]', d.querySelectorAll('article.com').length, 'tarjetas'); process.exit(0);
})();
