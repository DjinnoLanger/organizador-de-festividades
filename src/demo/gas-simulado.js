// ============================================================
//  MODO PRUEBA: imita lo justo de Google Apps Script en el navegador,
//  para correr el mismo código del servidor sin internet.
//  Los datos quedan solo en este navegador (localStorage).
// ============================================================
var GAS_SIMULADO = (function () {
  var CLAVE = 'demo-festividades-v2';
  var estado = { hojas: {}, orden: [], props: {}, cache: {} };
  try { var g = JSON.parse(localStorage.getItem(CLAVE) || 'null'); if (g) estado = g; } catch (e) {}
  function guardar() { try { localStorage.setItem(CLAVE, JSON.stringify(estado)); } catch (e) {} }

  // SHA-256 síncrono (para contraseñas y avisos del modo prueba)
  function sha256(bytes) {
    var K = [0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2];
    var H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
    var m = bytes.map(function (b) { return b & 255; }), l = m.length * 8;
    m.push(0x80); while (m.length % 64 !== 56) m.push(0);
    for (var i = 7; i >= 0; i--) m.push(i > 3 ? 0 : (l >>> (i * 8)) & 255);
    var w = new Array(64);
    for (var o = 0; o < m.length; o += 64) {
      for (i = 0; i < 16; i++) w[i] = (m[o + i * 4] << 24) | (m[o + i * 4 + 1] << 16) | (m[o + i * 4 + 2] << 8) | m[o + i * 4 + 3];
      for (i = 16; i < 64; i++) {
        var s0 = ((w[i - 15] >>> 7) | (w[i - 15] << 25)) ^ ((w[i - 15] >>> 18) | (w[i - 15] << 14)) ^ (w[i - 15] >>> 3);
        var s1 = ((w[i - 2] >>> 17) | (w[i - 2] << 15)) ^ ((w[i - 2] >>> 19) | (w[i - 2] << 13)) ^ (w[i - 2] >>> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
      }
      var a = H[0], b = H[1], c = H[2], d = H[3], e = H[4], f = H[5], g2 = H[6], h = H[7];
      for (i = 0; i < 64; i++) {
        var S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
        var t1 = (h + S1 + ((e & f) ^ (~e & g2)) + K[i] + w[i]) | 0;
        var S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
        var t2 = (S0 + ((a & b) ^ (a & c) ^ (b & c))) | 0;
        h = g2; g2 = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
      }
      H = [H[0] + a, H[1] + b, H[2] + c, H[3] + d, H[4] + e, H[5] + f, H[6] + g2, H[7] + h].map(function (x) { return x | 0; });
    }
    var out = [];
    H.forEach(function (x) { for (var j = 3; j >= 0; j--) { var v = (x >>> (j * 8)) & 255; out.push(v > 127 ? v - 256 : v); } });
    return out;
  }
  function utf8(t) { return Array.prototype.map.call(unescape(encodeURIComponent(String(t))), function (c) { var v = c.charCodeAt(0); return v > 127 ? v - 256 : v; }); }

  function hoja(nombre) {
    var datosH = estado.hojas[nombre];
    var h = {
      setName: function (n) { estado.hojas[n] = estado.hojas[nombre]; delete estado.hojas[nombre]; estado.orden[estado.orden.indexOf(nombre)] = n; nombre = n; datosH = estado.hojas[n]; },
      getName: function () { return nombre; },
      setFrozenRows: function () {},
      getLastRow: function () { var n = datosH.length; while (n && datosH[n - 1].every(function (v) { return v === '' || v == null; })) n--; return n; },
      deleteRows: function (i, n) { datosH.splice(i - 1, n); },
      getRange: function (r, c, nr, nc) {
        return {
          setValues: function (v) { for (var i = 0; i < nr; i++) { datosH[r - 1 + i] = datosH[r - 1 + i] || []; for (var j = 0; j < nc; j++) datosH[r - 1 + i][c - 1 + j] = String(v[i][j]); } return this; },
          getDisplayValues: function () { var o = []; for (var i = 0; i < nr; i++) { var f = []; for (var j = 0; j < nc; j++) { var x = (datosH[r - 1 + i] || [])[c - 1 + j]; f.push(x == null ? '' : x); } o.push(f); } return o; },
          clearContent: function () { for (var i = 0; i < nr; i++) for (var j = 0; j < nc; j++) if (datosH[r - 1 + i]) datosH[r - 1 + i][c - 1 + j] = ''; return this; },
          setFontWeight: function () { return this; }, setNumberFormat: function () { return this; }
        };
      }
    };
    return h;
  }
  var libro = {
    getId: function () { return 'demo'; }, getUrl: function () { return ''; },
    getSheets: function () { return estado.orden.map(hoja); },
    getSheetByName: function (n) { return estado.hojas[n] ? hoja(n) : null; },
    insertSheet: function (n) { estado.hojas[n] = []; estado.orden.push(n); return hoja(n); }
  };
  var g = {
    SpreadsheetApp: {
      create: function () { if (!estado.orden.length) { estado.hojas['Hoja 1'] = []; estado.orden.push('Hoja 1'); } return libro; },
      openById: function () { if (!estado.orden.length) throw new Error('no'); return libro; },
      flush: function () {}
    },
    PropertiesService: { getScriptProperties: function () { return {
      getProperty: function (k) { return k in estado.props ? estado.props[k] : null; },
      setProperty: function (k, v) { estado.props[k] = String(v); },
      deleteProperty: function (k) { delete estado.props[k]; } }; } },
    CacheService: { getScriptCache: function () { return {
      get: function (k) { return k in estado.cache ? estado.cache[k] : null; },
      put: function (k, v) { estado.cache[k] = String(v); },
      remove: function (k) { delete estado.cache[k]; } }; } },
    LockService: { getScriptLock: function () { return { waitLock: function () {}, releaseLock: function () {} }; } },
    Utilities: {
      DigestAlgorithm: { SHA_256: 1 }, Charset: { UTF_8: 1 },
      getUuid: function () { return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function () { return (Math.random() * 16 | 0).toString(16); }); },
      computeDigest: function (a, t) { return sha256(typeof t === 'string' ? utf8(t) : t); },
      base64Encode: function (b) { return btoa(String.fromCharCode.apply(null, b.map(function (x) { return x & 255; }))); },
      newBlob: function (t) { return { getBytes: function () { return utf8(t); } }; },
      formatDate: function (d, zona) { var p = {}; new Intl.DateTimeFormat('en-CA', { timeZone: zona, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(d).forEach(function (x) { p[x.type] = x.value; }); return p.year + '-' + p.month + '-' + p.day; }
    },
    ScriptApp: { getService: function () { return { getUrl: function () { return ''; } }; },
      getProjectTriggers: function () { return []; },
      newTrigger: function () { return { timeBased: function () { return { everyMinutes: function () { return { create: function () {} }; } }; } }; },
      deleteTrigger: function () {} },
    UrlFetchApp: { fetch: function () { return { getResponseCode: function () { return 201; }, getContentText: function () { return ''; } }; } },
    Logger: { log: function () {} }
  };
  return { globales: g, guardar: guardar };
})();
for (var k in GAS_SIMULADO.globales) window[k] = GAS_SIMULADO.globales[k];
