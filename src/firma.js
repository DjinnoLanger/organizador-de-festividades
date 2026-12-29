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

if (typeof module !== 'undefined') module.exports = P256;
