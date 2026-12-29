// Simula Google Apps Script para probar dist/Codigo.gs
const vm = require('vm'), fs = require('fs'), crypto = require('crypto');
module.exports = function crearServidor(codigoInicial) {
const code = codigoInicial || fs.readFileSync(require('path').join(__dirname, '../dist/Codigo.gs'), 'utf8');
function hojaFalsa(nombre) {
  const filas = [];
  const h = {
    nombre, filas,
    setName(n) { h.nombre = n; }, getName() { return h.nombre; },
    getLastRow() { let n = filas.length; while (n && filas[n-1].every(v => v === '' || v == null)) n--; return n; },
    setFrozenRows() {}, deleteRows(i, n) { filas.splice(i - 1, n); },
    getRange(r, c, nr, nc) {
      return {
        setValues(v) { for (let i = 0; i < nr; i++) { filas[r-1+i] = filas[r-1+i] || []; for (let j = 0; j < nc; j++) filas[r-1+i][c-1+j] = String(v[i][j]); } return this; },
        getDisplayValues() { const o = []; for (let i = 0; i < nr; i++) { const f = []; for (let j = 0; j < nc; j++) f.push((filas[r-1+i] || [])[c-1+j] ?? ''); o.push(f); } return o; },
        clearContent() { for (let i = 0; i < nr; i++) for (let j = 0; j < nc; j++) if (filas[r-1+i]) filas[r-1+i][c-1+j] = ''; return this; },
        setFontWeight() { return this; }, setNumberFormat() { return this; }
      };
    }
  };
  return h;
}
const props = {}, cache = {};
let libro = null, creados = 0;
const ctx = {
  console,
  SpreadsheetApp: {
    create(n) { creados++; const hojas = [hojaFalsa('Hoja 1')]; libro = { id: 'ID1', getId: () => 'ID1', getUrl: () => 'url', getSheets: () => hojas, insertSheet(n) { const h = hojaFalsa(n); hojas.push(h); return h; }, getSheetByName(n) { return hojas.find(h => h.nombre === n); } }; return libro; },
    openById(id) { if (!libro) throw new Error('no'); return libro; },
    flush() {}
  },
  PropertiesService: { getScriptProperties: () => ({ getProperty: k => props[k] ?? null, setProperty: (k, v) => { props[k] = v; }, deleteProperty: k => { delete props[k]; } }) },
  LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
  CacheService: { getScriptCache: () => ({ get: k => cache[k] ?? null, put: (k, v) => { cache[k] = v; } }) },
  Utilities: { getUuid: () => 'sal-123', DigestAlgorithm: { SHA_256: 1 }, Charset: { UTF_8: 1 },
    computeDigest: (a, s) => [...crypto.createHash('sha256').update(s, 'utf8').digest()].map(b => b > 127 ? b - 256 : b),
    base64Encode: b => Buffer.from(b.map(x => x & 255)).toString('base64') },
  ScriptApp: { getService: () => ({ getUrl: () => 'https://script.google.com/macros/s/X/exec' }) },
  HtmlService: { createHtmlOutput: h => { const o = { h, setTitle() { return o; }, addMetaTag() { return o; } }; return o; } },
  Logger: { log() {} }
};
const enviados = [];
ctx.UrlFetchApp = { fetch: (u, o) => { enviados.push({ u, o }); return { getResponseCode: () => (u.includes('muerta') ? 410 : 201), getContentText: () => '' }; } };
const triggers = [];
ctx.ScriptApp.getProjectTriggers = () => triggers;
ctx.ScriptApp.newTrigger = fn => ({ timeBased: () => ({ everyMinutes: m => ({ create: () => { triggers.push({ getHandlerFunction: () => fn, m }); } }) }) });
ctx.ScriptApp.deleteTrigger = t => triggers.splice(triggers.indexOf(t), 1);
ctx.ContentService = { MimeType: { JSON: 'json' }, createTextOutput: t => ({ t, setMimeType() { return this; } }) };
ctx.Utilities.base64EncodeWebSafe = b => { if (b.some(x => x < -128 || x > 127)) throw new Error('byte fuera de rango'); return Buffer.from(b.map(x => x & 255)).toString('base64').replace(/\+/g, '-').replace(/\//g, '_'); };
ctx.Utilities.newBlob = t => ({ getBytes: () => [...Buffer.from(t, 'utf8')].map(b => b > 127 ? b - 256 : b) });
ctx.Utilities.computeDigest = (a, s) => [...crypto.createHash('sha256').update(typeof s === 'string' ? Buffer.from(s, 'utf8') : Buffer.from(s.map(x => x & 255))).digest()].map(b => b > 127 ? b - 256 : b);
ctx.Utilities.formatDate = (d, tz, f) => { const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(d).map(x => [x.type, x.value])); return f.replace('yyyy', p.year).replace('MM', p.month).replace('dd', p.day); };
ctx.CacheService = { getScriptCache: () => ({ get: k => cache[k] ?? null, put: (k, v) => { cache[k] = v; }, remove: k => { delete cache[k]; } }) };
vm.createContext(ctx); vm.runInContext(code, ctx); vm.runInContext('var __realNow = Date.now;', ctx);
const fijarHora = ms => vm.runInContext(ms == null ? 'Date.now = __realNow' : 'Date.now = function () { return ' + ms + '; }', ctx);
const cargar = c => vm.runInContext(c, ctx);
return { cargar, fijarHora, ctx, props, cache, enviados, triggers, libro: () => libro, creados: () => creados };
};
