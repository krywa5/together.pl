import { eq, inArray } from 'drizzle-orm';
import type { AppDb } from '../db/index.js';
import { pushSubscriptions } from '../db/schema.js';
import type { Env } from '../types.js';

export interface PushPayload {
  title: string;
  body: string;
  url?: string;
  tag?: string;
  urgency?: 'very-low' | 'low' | 'normal' | 'high';
}

export interface PushDeliveryResult {
  attempted: number;
  delivered: number;
  removed: number;
  errors: string[];
}

export interface PushService {
  readonly enabled: boolean;
  readonly publicKey: string | null;
  sendToUsers(userIds: string[], payload: PushPayload): Promise<PushDeliveryResult>;
}

const encoder = new TextEncoder();

export function base64UrlEncode(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]!);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

export function base64UrlDecode(input: string): Uint8Array<ArrayBuffer> {
  const padded = input + '='.repeat((4 - (input.length % 4)) % 4);
  const base64 = padded.replace(/-/g, '+').replace(/_/g, '/');
  const binary = atob(base64);
  const buffer = new ArrayBuffer(binary.length);
  const out = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

function concatBytes(...chunks: Uint8Array[]): Uint8Array<ArrayBuffer> {
  const totalLength = chunks.reduce((sum, c) => sum + c.length, 0);
  const buffer = new ArrayBuffer(totalLength);
  const out = new Uint8Array(buffer);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }
  return out;
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(new ArrayBuffer(bytes.length));
  copy.set(bytes);
  return copy.buffer;
}

export async function generateVapidKeyPair(): Promise<{
  publicKey: string;
  privateKey: string;
}> {
  const keyPair = (await crypto.subtle.generateKey(
    { name: 'ECDSA', namedCurve: 'P-256' },
    true,
    ['sign', 'verify'],
  )) as CryptoKeyPair;

  const rawPublic = new Uint8Array(
    (await crypto.subtle.exportKey('raw', keyPair.publicKey)) as ArrayBuffer,
  );
  const jwkPrivate = (await crypto.subtle.exportKey('jwk', keyPair.privateKey)) as JsonWebKey;
  if (!jwkPrivate.d) {
    throw new Error('Failed to export VAPID private key component.');
  }

  return {
    publicKey: base64UrlEncode(rawPublic),
    privateKey: jwkPrivate.d,
  };
}

function parseUncompressedP256PublicKey(publicKeyBase64Url: string): {
  raw: Uint8Array<ArrayBuffer>;
  x: string;
  y: string;
} {
  const raw = base64UrlDecode(publicKeyBase64Url);
  if (raw.length !== 65 || raw[0] !== 0x04) {
    throw new Error('Invalid uncompressed P-256 public key (expected 65 bytes starting with 0x04).');
  }
  const x = base64UrlEncode(raw.subarray(1, 33));
  const y = base64UrlEncode(raw.subarray(33, 65));
  return { raw, x, y };
}

export async function buildVapidAuthorizationHeader(params: {
  endpoint: string;
  subject: string;
  publicKey: string;
  privateKey: string;
  expirationSeconds?: number;
}): Promise<string> {
  const { endpoint, subject, publicKey, privateKey, expirationSeconds = 12 * 3600 } = params;
  const origin = new URL(endpoint).origin;
  const { x, y } = parseUncompressedP256PublicKey(publicKey);

  const signingKey = await crypto.subtle.importKey(
    'jwk',
    {
      kty: 'EC',
      crv: 'P-256',
      x,
      y,
      d: privateKey,
    },
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['sign'],
  );

  const headerPart = base64UrlEncode(encoder.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const exp = Math.floor(Date.now() / 1000) + expirationSeconds;
  const payloadPart = base64UrlEncode(
    encoder.encode(
      JSON.stringify({
        aud: origin,
        exp,
        sub: subject,
      }),
    ),
  );

  const unsignedToken = `${headerPart}.${payloadPart}`;
  const signatureBuffer = await crypto.subtle.sign(
    { name: 'ECDSA', hash: 'SHA-256' },
    signingKey,
    toArrayBuffer(encoder.encode(unsignedToken)),
  );
  const signaturePart = base64UrlEncode(new Uint8Array(signatureBuffer));
  return `vapid t=${unsignedToken}.${signaturePart}, k=${publicKey}`;
}

async function hkdfDeriveBytes(params: {
  ikm: Uint8Array;
  salt: Uint8Array;
  info: Uint8Array;
  lengthBytes: number;
}): Promise<Uint8Array<ArrayBuffer>> {
  const key = await crypto.subtle.importKey(
    'raw',
    toArrayBuffer(params.ikm),
    { name: 'HKDF' },
    false,
    ['deriveBits'],
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'HKDF',
      hash: 'SHA-256',
      salt: toArrayBuffer(params.salt),
      info: toArrayBuffer(params.info),
    },
    key,
    params.lengthBytes * 8,
  );
  return new Uint8Array(bits);
}

/**
 * Encrypts a Web Push payload according to RFC 8291 (aes128gcm content encoding).
 */
export async function encryptWebPushPayload(params: {
  payload: string | Uint8Array;
  clientPublicKey: string;
  clientAuth: string;
}): Promise<Uint8Array<ArrayBuffer>> {
  const payloadBytes =
    typeof params.payload === 'string' ? encoder.encode(params.payload) : params.payload;
  const uaPublicBytes = base64UrlDecode(params.clientPublicKey);
  if (uaPublicBytes.length !== 65 || uaPublicBytes[0] !== 0x04) {
    throw new Error('Invalid subscriber p256dh public key.');
  }
  const authSecretBytes = base64UrlDecode(params.clientAuth);
  if (authSecretBytes.length !== 16) {
    throw new Error('Invalid subscriber auth secret (expected 16 bytes).');
  }

  const uaPublicKey = await crypto.subtle.importKey(
    'raw',
    toArrayBuffer(uaPublicBytes),
    { name: 'ECDH', namedCurve: 'P-256' },
    false,
    [],
  );

  const serverKeyPair = (await crypto.subtle.generateKey(
    { name: 'ECDH', namedCurve: 'P-256' },
    true,
    ['deriveBits'],
  )) as CryptoKeyPair;

  const asPublicBytes = new Uint8Array(
    (await crypto.subtle.exportKey('raw', serverKeyPair.publicKey)) as ArrayBuffer,
  );

  const sharedSecretBits = await crypto.subtle.deriveBits(
    { name: 'ECDH', public: uaPublicKey } as unknown as SubtleCryptoDeriveKeyAlgorithm,
    serverKeyPair.privateKey,
    256,
  );
  const ecdhSecret = new Uint8Array(sharedSecretBits);

  // RFC 8291 Section 3.3: IKM derivation
  const keyInfo = concatBytes(
    encoder.encode('WebPush: info\0'),
    uaPublicBytes,
    asPublicBytes,
  );
  const ikm = await hkdfDeriveBytes({
    ikm: ecdhSecret,
    salt: authSecretBytes,
    info: keyInfo,
    lengthBytes: 32,
  });

  // RFC 8291 Section 3.4: CEK & Nonce derivation
  const salt = new Uint8Array(new ArrayBuffer(16));
  crypto.getRandomValues(salt);

  const cek = await hkdfDeriveBytes({
    ikm,
    salt,
    info: encoder.encode('Content-Encoding: aes128gcm\0'),
    lengthBytes: 16,
  });

  const nonce = await hkdfDeriveBytes({
    ikm,
    salt,
    info: encoder.encode('Content-Encoding: nonce\0'),
    lengthBytes: 12,
  });

  const aesKey = await crypto.subtle.importKey(
    'raw',
    toArrayBuffer(cek),
    { name: 'AES-GCM' },
    false,
    ['encrypt'],
  );

  // Delimiter 0x02 marks final record per RFC 8188
  const paddedPlaintext = concatBytes(payloadBytes, new Uint8Array([0x02]));
  const ciphertext = new Uint8Array(
    await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv: toArrayBuffer(nonce) },
      aesKey,
      toArrayBuffer(paddedPlaintext),
    ),
  );

  // RFC 8188 header: salt(16) || rs(4 BE) || idlen(1) || keyid(65)
  const recordSize = new Uint8Array(4);
  new DataView(recordSize.buffer).setUint32(0, 4096, false);
  const idLen = new Uint8Array([asPublicBytes.length]);

  return concatBytes(salt, recordSize, idLen, asPublicBytes, ciphertext);
}

export class NoopPushService implements PushService {
  readonly enabled = false;
  readonly publicKey = null;

  async sendToUsers(): Promise<PushDeliveryResult> {
    return { attempted: 0, delivered: 0, removed: 0, errors: [] };
  }
}

export class WebPushService implements PushService {
  readonly enabled = true;

  constructor(
    private readonly db: AppDb,
    public readonly publicKey: string,
    private readonly privateKey: string,
    private readonly subject: string,
    private readonly fetchImpl?: typeof fetch,
  ) {}

  async sendToUsers(userIds: string[], payload: PushPayload): Promise<PushDeliveryResult> {
    const uniqueUserIds = Array.from(new Set(userIds.filter(Boolean)));
    if (uniqueUserIds.length === 0) {
      return { attempted: 0, delivered: 0, removed: 0, errors: [] };
    }

    const subscriptions = await this.db
      .select()
      .from(pushSubscriptions)
      .where(inArray(pushSubscriptions.userId, uniqueUserIds))
      .all();

    if (subscriptions.length === 0) {
      return { attempted: 0, delivered: 0, removed: 0, errors: [] };
    }

    const jsonPayload = JSON.stringify({
      title: payload.title,
      body: payload.body,
      url: payload.url ?? '/',
      tag: payload.tag ?? 'together-notification',
    });

    let delivered = 0;
    let removed = 0;
    const errors: string[] = [];

    await Promise.all(
      subscriptions.map(async (sub) => {
        try {
          const [authorization, body] = await Promise.all([
            buildVapidAuthorizationHeader({
              endpoint: sub.endpoint,
              subject: this.subject,
              publicKey: this.publicKey,
              privateKey: this.privateKey,
            }),
            encryptWebPushPayload({
              payload: jsonPayload,
              clientPublicKey: sub.p256dh,
              clientAuth: sub.auth,
            }),
          ]);

          const init: RequestInit = {
            method: 'POST',
            headers: {
              Authorization: authorization,
              'Content-Encoding': 'aes128gcm',
              'Content-Type': 'application/octet-stream',
              TTL: '86400',
              Urgency: payload.urgency ?? 'normal',
            },
            body: toArrayBuffer(body),
          };

          // Always invoke fetch without binding `this` to WebPushService
          // (Cloudflare Workers throws TypeError: Illegal invocation otherwise).
          const response = this.fetchImpl
            ? await this.fetchImpl.call(undefined, sub.endpoint, init)
            : await fetch(sub.endpoint, init);

          if (response.status >= 200 && response.status < 300) {
            delivered += 1;
          } else if (response.status === 404 || response.status === 410) {
            await this.db.delete(pushSubscriptions).where(eq(pushSubscriptions.id, sub.id));
            removed += 1;
            errors.push(`Subskrypcja wygasła (HTTP ${response.status}) i została usunięta.`);
          } else {
            const detail = (await response.text().catch(() => '')).trim().slice(0, 180);
            const msg = `Serwer Push zwrócił HTTP ${response.status}${detail ? `: ${detail}` : ''}`;
            errors.push(msg);
            console.warn(`[web-push] ${msg} (subscription ${sub.id})`);
          }
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          errors.push(msg);
          console.error(`[web-push] Failed sending push to subscription ${sub.id}:`, err);
        }
      }),
    );

    return {
      attempted: subscriptions.length,
      delivered,
      removed,
      errors,
    };
  }
}

export function createPushService(env: Env, db: AppDb): PushService {
  const publicKey = env.VAPID_PUBLIC_KEY?.trim().replace(/=+$/g, '');
  const privateKey = env.VAPID_PRIVATE_KEY?.trim().replace(/=+$/g, '');
  if (!publicKey || !privateKey) {
    return new NoopPushService();
  }

  let subject =
    env.VAPID_SUBJECT?.trim() ||
    (env.GMAIL_USER ? `mailto:${env.GMAIL_USER.trim()}` : 'mailto:contact@together.pl');
  if (!subject.startsWith('mailto:') && !subject.startsWith('https://')) {
    subject = subject.includes('@') ? `mailto:${subject}` : 'mailto:contact@together.pl';
  }

  return new WebPushService(db, publicKey, privateKey, subject);
}
