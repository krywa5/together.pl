import { webcrypto } from 'node:crypto';

const subtle = webcrypto.subtle;

const toBase64Url = (bytes) =>
  Buffer.from(bytes)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');

const keyPair = await subtle.generateKey(
  { name: 'ECDSA', namedCurve: 'P-256' },
  true,
  ['sign', 'verify'],
);

const rawPublic = new Uint8Array(await subtle.exportKey('raw', keyPair.publicKey));
const jwkPrivate = await subtle.exportKey('jwk', keyPair.privateKey);

console.log('# Dodaj do apps/api/.dev.vars (lokalnie) lub ustaw przez wrangler secret put (produkcja):');
console.log(`VAPID_PUBLIC_KEY=${toBase64Url(rawPublic)}`);
console.log(`VAPID_PRIVATE_KEY=${jwkPrivate.d}`);
console.log('VAPID_SUBJECT=mailto:contact@together.pl');
