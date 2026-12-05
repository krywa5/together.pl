import { describe, expect, it, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import { createApp } from '../app.js';
import { createDb } from '../db/index.js';
import { pushSubscriptions } from '../db/schema.js';
import { createInMemoryD1 } from '../test/inMemoryD1.js';
import {
  WebPushService,
  base64UrlDecode,
  base64UrlEncode,
  buildVapidAuthorizationHeader,
  encryptWebPushPayload,
  generateVapidKeyPair,
} from './webPush.js';

const decoder = new TextDecoder();
const encoder = new TextEncoder();

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(new ArrayBuffer(bytes.length));
  copy.set(bytes);
  return copy.buffer;
}

async function decryptAes128GcmForTest(params: {
  encrypted: Uint8Array;
  clientPrivateKey: CryptoKey;
  clientPublicBytes: Uint8Array;
  authSecretBytes: Uint8Array;
}): Promise<string> {
  const { encrypted, clientPrivateKey, clientPublicBytes, authSecretBytes } = params;
  const salt = encrypted.subarray(0, 16);
  const idLen = encrypted[20]!;
  const asPublicBytes = encrypted.subarray(21, 21 + idLen);
  const ciphertext = encrypted.subarray(21 + idLen);

  const asPublicKey = await crypto.subtle.importKey(
    'raw',
    toArrayBuffer(asPublicBytes),
    { name: 'ECDH', namedCurve: 'P-256' },
    false,
    [],
  );

  const ecdhSecret = new Uint8Array(
    await crypto.subtle.deriveBits(
      { name: 'ECDH', public: asPublicKey } as unknown as SubtleCryptoDeriveKeyAlgorithm,
      clientPrivateKey,
      256,
    ),
  );

  const keyInfo = new Uint8Array(
    'WebPush: info\0'.length + clientPublicBytes.length + asPublicBytes.length,
  );
  keyInfo.set(encoder.encode('WebPush: info\0'), 0);
  keyInfo.set(clientPublicBytes, 'WebPush: info\0'.length);
  keyInfo.set(asPublicBytes, 'WebPush: info\0'.length + clientPublicBytes.length);

  const ecdhHkdfKey = await crypto.subtle.importKey(
    'raw',
    toArrayBuffer(ecdhSecret),
    { name: 'HKDF' },
    false,
    ['deriveBits'],
  );
  const ikm = new Uint8Array(
    await crypto.subtle.deriveBits(
      {
        name: 'HKDF',
        hash: 'SHA-256',
        salt: toArrayBuffer(authSecretBytes),
        info: toArrayBuffer(keyInfo),
      },
      ecdhHkdfKey,
      256,
    ),
  );

  const prkHkdfKey = await crypto.subtle.importKey(
    'raw',
    toArrayBuffer(ikm),
    { name: 'HKDF' },
    false,
    ['deriveBits'],
  );

  const cek = new Uint8Array(
    await crypto.subtle.deriveBits(
      {
        name: 'HKDF',
        hash: 'SHA-256',
        salt: toArrayBuffer(salt),
        info: toArrayBuffer(encoder.encode('Content-Encoding: aes128gcm\0')),
      },
      prkHkdfKey,
      128,
    ),
  );

  const nonce = new Uint8Array(
    await crypto.subtle.deriveBits(
      {
        name: 'HKDF',
        hash: 'SHA-256',
        salt: toArrayBuffer(salt),
        info: toArrayBuffer(encoder.encode('Content-Encoding: nonce\0')),
      },
      prkHkdfKey,
      96,
    ),
  );

  const aesKey = await crypto.subtle.importKey(
    'raw',
    toArrayBuffer(cek),
    { name: 'AES-GCM' },
    false,
    ['decrypt'],
  );

  const decrypted = new Uint8Array(
    await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: toArrayBuffer(nonce) },
      aesKey,
      toArrayBuffer(ciphertext),
    ),
  );

  // Last non-zero byte must be 0x02 record delimiter
  let end = decrypted.length - 1;
  while (end >= 0 && decrypted[end] === 0) end -= 1;
  expect(decrypted[end]).toBe(0x02);
  return decoder.decode(decrypted.subarray(0, end));
}

describe('Web Push RFC 8291 & VAPID RFC 8292', () => {
  it('encrypts payload with aes128gcm so recipient can decrypt it identically', async () => {
    const clientKeys = (await crypto.subtle.generateKey(
      { name: 'ECDH', namedCurve: 'P-256' },
      true,
      ['deriveBits'],
    )) as CryptoKeyPair;
    const clientPublicBytes = new Uint8Array(
      (await crypto.subtle.exportKey('raw', clientKeys.publicKey)) as ArrayBuffer,
    );
    const authSecretBytes = new Uint8Array(16);
    crypto.getRandomValues(authSecretBytes);

    const payloadJson = JSON.stringify({
      title: 'Nowe spotkanie w okolicy',
      body: 'Spacer w Parku Łazienkowskim za 15 minut!',
      url: '/meetings/abc-123',
    });

    const encrypted = await encryptWebPushPayload({
      payload: payloadJson,
      clientPublicKey: base64UrlEncode(clientPublicBytes),
      clientAuth: base64UrlEncode(authSecretBytes),
    });

    // RFC 8188 header is 16 (salt) + 4 (rs) + 1 (idlen) + 65 (keyid) = 86 bytes
    expect(encrypted.length).toBeGreaterThan(86 + 16);
    expect(encrypted[20]).toBe(65);

    const decrypted = await decryptAes128GcmForTest({
      encrypted,
      clientPrivateKey: clientKeys.privateKey,
      clientPublicBytes,
      authSecretBytes,
    });

    expect(decrypted).toBe(payloadJson);
  });

  it('signs a valid ES256 VAPID Authorization header verifiable with public key', async () => {
    const vapid = await generateVapidKeyPair();
    const header = await buildVapidAuthorizationHeader({
      endpoint: 'https://fcm.googleapis.com/fcm/send/example-token',
      subject: 'mailto:contact@together.pl',
      publicKey: vapid.publicKey,
      privateKey: vapid.privateKey,
    });

    expect(header.startsWith('vapid t=')).toBe(true);
    const match = /^vapid t=([^,]+), k=(.+)$/.exec(header);
    expect(match).not.toBeNull();
    const token = match![1]!;
    const keyParam = match![2]!;
    expect(keyParam).toBe(vapid.publicKey);

    const [hPart, pPart, sPart] = token.split('.');
    expect(hPart && pPart && sPart).toBeTruthy();

    const payload = JSON.parse(decoder.decode(base64UrlDecode(pPart!))) as {
      aud: string;
      sub: string;
      exp: number;
    };
    expect(payload.aud).toBe('https://fcm.googleapis.com');
    expect(payload.sub).toBe('mailto:contact@together.pl');
    expect(payload.exp).toBeGreaterThan(Math.floor(Date.now() / 1000));

    const verifyKey = await crypto.subtle.importKey(
      'raw',
      toArrayBuffer(base64UrlDecode(vapid.publicKey)),
      { name: 'ECDSA', namedCurve: 'P-256' },
      false,
      ['verify'],
    );
    const valid = await crypto.subtle.verify(
      { name: 'ECDSA', hash: 'SHA-256' },
      verifyKey,
      toArrayBuffer(base64UrlDecode(sPart!)),
      toArrayBuffer(encoder.encode(`${hPart}.${pPart}`)),
    );
    expect(valid).toBe(true);
  });

  it('subscribes via API, delivers push, and prunes expired 410 subscriptions', async () => {
    const d1 = createInMemoryD1();
    const db = createDb(d1);
    const vapid = await generateVapidKeyPair();

    let callCount = 0;
    const fetchMock = vi.fn(function (this: unknown) {
      // Simulate Cloudflare Workers workerd strict `this` check on global fetch
      if (this !== undefined && this !== globalThis) {
        throw new TypeError('Illegal invocation');
      }
      callCount += 1;
      return Promise.resolve(new Response(null, { status: callCount === 1 ? 201 : 410 }));
    }) as unknown as typeof fetch;

    const pushService = new WebPushService(
      db,
      vapid.publicKey,
      vapid.privateKey,
      'mailto:test@together.pl',
      fetchMock,
    );

    const app = createApp({ pushService, awaitNotifications: true });
    const env = {
      DB: d1,
      JWT_SECRET: 'test-secret-key-at-least-32-characters-long',
      APP_URL: 'http://localhost:5173',
      VAPID_PUBLIC_KEY: vapid.publicKey,
      VAPID_PRIVATE_KEY: vapid.privateKey,
    };

    // Register user
    const regRes = await app.request(
      'http://localhost/api/v1/auth/register',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'pushuser@example.com',
          password: 'Password123!',
          firstName: 'Ala',
          lastName: 'Nowak',
        }),
      },
      env,
    );
    expect(regRes.status).toBe(201);
    const cookie = regRes.headers.get('set-cookie')!.split(';')[0]!;

    // Check push config
    const cfgRes = await app.request(
      'http://localhost/api/v1/push/config',
      { headers: { Cookie: cookie } },
      env,
    );
    expect(cfgRes.status).toBe(200);
    const cfg = (await cfgRes.json()) as {
      enabled: boolean;
      publicKey: string | null;
      subscriptionCount: number;
    };
    expect(cfg.enabled).toBe(true);
    expect(cfg.publicKey).toBe(vapid.publicKey);
    expect(cfg.subscriptionCount).toBe(0);

    // Create valid browser-like ECDH key + auth secret
    const browserKeys = (await crypto.subtle.generateKey(
      { name: 'ECDH', namedCurve: 'P-256' },
      true,
      ['deriveBits'],
    )) as CryptoKeyPair;
    const p256dh = base64UrlEncode(
      new Uint8Array(
        (await crypto.subtle.exportKey('raw', browserKeys.publicKey)) as ArrayBuffer,
      ),
    );
    const authBytes = new Uint8Array(16);
    crypto.getRandomValues(authBytes);
    const auth = base64UrlEncode(authBytes);

    const subRes = await app.request(
      'http://localhost/api/v1/push/subscribe',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: cookie },
        body: JSON.stringify({
          endpoint: 'https://fcm.googleapis.com/fcm/send/device-1',
          p256dh,
          auth,
        }),
      },
      env,
    );
    expect(subRes.status).toBe(200);
    expect(await subRes.json()).toEqual({ subscribed: true, subscriptionCount: 1 });

    // First test push succeeds (201)
    const testRes1 = await app.request(
      'http://localhost/api/v1/push/test',
      { method: 'POST', headers: { Cookie: cookie } },
      env,
    );
    expect(testRes1.status).toBe(200);
    expect(await testRes1.json()).toEqual({ attempted: 1, delivered: 1, removed: 0, errors: [] });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Second test push gets 410 Gone -> automatically prunes subscription
    const testRes2 = await app.request(
      'http://localhost/api/v1/push/test',
      { method: 'POST', headers: { Cookie: cookie } },
      env,
    );
    expect(testRes2.status).toBe(200);
    const body2 = (await testRes2.json()) as {
      attempted: number;
      delivered: number;
      removed: number;
      errors?: string[];
    };
    expect(body2.attempted).toBe(1);
    expect(body2.delivered).toBe(0);
    expect(body2.removed).toBe(1);
    expect(body2.errors?.length).toBe(1);

    const remaining = await db
      .select()
      .from(pushSubscriptions)
      .where(eq(pushSubscriptions.endpoint, 'https://fcm.googleapis.com/fcm/send/device-1'))
      .all();
    expect(remaining).toHaveLength(0);
  });
});
