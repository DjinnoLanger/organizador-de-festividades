// La app instalable abierta con el enlace personal (?e=…&u=…) entra directo como esa persona.
const { JSDOM } = require('jsdom'); const fs = require('fs');
const S = require('./simulador.js')();
const r = S.ctx.crearEvento({ nombre: 'Cumple', desde: '2027-03-10', admin: 'Carla', clave: 'carla123' }, true);
const ana = S.ctx.registrar(r.evento.id, 'Ana', '');
const html = fs.readFileSync(require('path').join(__dirname, '../dist/app-instalable/index.html'), 'utf8').replace('<script src="config.js"></script>', '<script>window.CONFIG_APP = {api: "https://script.google.com/macros/s/ABC_123/exec"};</script>').replace(/<link[^>]+fonts[^>]+>/g, '');
const errores = [];
const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://djinnolanger.github.io/organizador-de-festividades/?e=' + r.evento.id + '&u=' + ana.token, beforeParse(w) {
  w.addEventListener('error', e => errores.push(e.message));
  w.fetch = async (u, o) => { if (!o) throw new Error('sin red'); const t = S.ctx.doPost({ postData: { contents: o.body } }).t; return { json: async () => JSON.parse(t) }; };
} });
const w = dom.window, $ = id => w.document.getElementById(id);
setTimeout(() => {
  const ok = $('hola').textContent.includes('Ana') && $('tEvento').textContent === 'Cumple' && w.location.search === '' && !$('velo').classList.contains('ver') && !errores.length;
  if (!ok) { console.error('FALLA enlace personal', $('hola').textContent, w.location.search, errores); process.exit(1); }
  console.log('TODO OK [enlace personal]'); process.exit(0);
}, 500);
