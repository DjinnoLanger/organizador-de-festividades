const P = require('../src/firma.js'), crypto = require('crypto');
for (let i = 0; i < 20; i++) {
  const k = P.crearClave([...crypto.randomBytes(40)]);
  const jwk = { kty: 'EC', crv: 'P-256', x: Buffer.from(k.pub.slice(1, 33)).toString('base64url'), y: Buffer.from(k.pub.slice(33)).toString('base64url'), d: Buffer.from(k.d.padStart(64, '0'), 'hex').toString('base64url') };
  const priv = crypto.createPrivateKey({ key: jwk, format: 'jwk' }); // falla si pub no corresponde a d
  const pubDeNode = crypto.createPublicKey(priv).export({ format: 'jwk' });
  if (pubDeNode.x !== jwk.x || pubDeNode.y !== jwk.y) throw new Error('pub no coincide');
  const msg = Buffer.from('hola.' + i);
  const sig = P.firmar(k.d, [...crypto.createHash('sha256').update(msg).digest()], [...crypto.randomBytes(40)]);
  const ok = crypto.verify('sha256', msg, { key: crypto.createPublicKey({ key: jwk, format: 'jwk' }), dsaEncoding: 'ieee-p1363' }, Buffer.from(sig));
  if (!ok) throw new Error('firma inválida');
}
console.log('firma OK x20');
