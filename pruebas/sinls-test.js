// Navegador que no deja guardar nada (localStorage bloqueado): igual se puede registrar y anotarse.
const { JSDOM } = require('jsdom'); const fs = require('fs');
const S = require('./simulador.js')();
const r = S.ctx.crearEvento({ nombre: 'Cena', desde: '2027-03-10', admin: 'Gloria', clave: 'secreto1' }, true);
const E = r.evento.id;
const html = S.ctx.doGet({ parameter: { e: E } }).h.replace(/<link[^>]+fonts[^>]+>/g, '');
const errores = [];
const dom = new JSDOM(html, { runScripts: 'dangerously', url: 'https://n-abc.script.googleusercontent.com/userCodeAppPanel', pretendToBeVisual: true, beforeParse(w) {
  w.addEventListener('error', e => errores.push(e.message));
  Object.defineProperty(w, 'localStorage', { get() { throw new Error('SecurityError'); } });
  Object.defineProperty(w, 'sessionStorage', { get() { throw new Error('SecurityError'); } });
  const runner = () => { let ok, mal; const rr = new Proxy({}, { get: (t, k) => k === 'withSuccessHandler' ? f => { ok = f; return rr; } : k === 'withFailureHandler' ? f => { mal = f; return rr; } :
    (...a) => setTimeout(() => { try { ok(JSON.parse(JSON.stringify(S.ctx[k](...a)))); } catch (e) { mal(new Error('Exception: ' + e.message)); } }, 10) }); return rr; };
  w.google = { script: { get run() { return runner(); } } };
} });
const w = dom.window, d = w.document, $ = id => d.getElementById(id);
const esperar = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  await esperar(400);
  if (!$('bvCoop')) throw new Error('no ofrece registrarse: ' + $('hoja').textContent + errores);
  $('bvCoop').click(); await esperar(20);
  $('nNombre').value = 'Nicolas'; $('nOk').click(); await esperar(300);
  if (!$('hola').textContent.includes('Nicolas')) throw new Error('no quedó registrado: ' + $('toast').textContent);
  const mesa = [...d.querySelectorAll('article.com')].find(a => a.querySelector('h3').textContent.startsWith('Poner la mesa'));
  [...mesa.querySelectorAll('button')].find(b => b.textContent === 'Me anoto').click(); await esperar(300);
  const m2 = [...d.querySelectorAll('article.com')].find(a => a.querySelector('h3').textContent.startsWith('Poner la mesa'));
  if (!m2.querySelector('.gente').textContent.includes('Nicolas') || errores.length) throw new Error('no se anotó: ' + $('toast').textContent + errores);
  console.log('TODO OK [sin almacenamiento]'); process.exit(0);
})().catch(e => { console.error('FALLA', e.message); process.exit(1); });
