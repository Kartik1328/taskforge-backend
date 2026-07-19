import crypto from 'crypto';
import ApiError from './ApiError.js';

const ALGORITHM = 'aes-256-cbc';
const IV_LENGTH = 16;
const TAG_LENGTH = 32;

let cachedKeys;

// Derives separate encryption/MAC keys from ID_ENCRYPTION_KEY so the env var can be
// any passphrase length and the two keys are never reused for different purposes.
const getKeys = () => {
  if (cachedKeys) return cachedKeys;

  const secret = process.env.ID_ENCRYPTION_KEY;
  if (!secret) {
    throw new Error('ID_ENCRYPTION_KEY is not set');
  }

  cachedKeys = {
    encKey: crypto.createHash('sha256').update(`${secret}:enc`).digest(),
    macKey: crypto.createHash('sha256').update(`${secret}:mac`).digest(),
  };
  return cachedKeys;
};

// Encrypts a numeric database id into an opaque, URL-safe token for API responses.
// Uses a synthetic (HMAC-derived) IV rather than a random one so the same id always
// produces the same token — callers rely on a resource's public id being stable
// across requests/responses, not just decryptable. An encrypt-then-MAC tag guards
// against tampering (CBC alone is malleable and vulnerable to padding-oracle abuse).
export const encryptId = (id) => {
  if (id === null || id === undefined) return null;

  const { encKey, macKey } = getKeys();
  const plaintext = String(id);
  const iv = crypto.createHmac('sha256', macKey).update(plaintext).digest().subarray(0, IV_LENGTH);

  const cipher = crypto.createCipheriv(ALGORITHM, encKey, iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = crypto.createHmac('sha256', macKey).update(Buffer.concat([iv, ciphertext])).digest();

  return Buffer.concat([iv, ciphertext, tag]).toString('base64url');
};

// Decrypts a token produced by encryptId back into the original numeric id.
// Throws a 400 ApiError on malformed/tampered/foreign tokens rather than letting
// crypto's low-level error reach the client.
export const decryptId = (token) => {
  if (typeof token !== 'string' || token.length === 0) {
    throw new ApiError(400, 'Invalid id');
  }

  try {
    const { encKey, macKey } = getKeys();
    const buf = Buffer.from(token, 'base64url');

    const iv = buf.subarray(0, IV_LENGTH);
    const ciphertext = buf.subarray(IV_LENGTH, buf.length - TAG_LENGTH);
    const tag = buf.subarray(buf.length - TAG_LENGTH);

    const expectedTag = crypto.createHmac('sha256', macKey).update(Buffer.concat([iv, ciphertext])).digest();
    if (tag.length !== expectedTag.length || !crypto.timingSafeEqual(tag, expectedTag)) {
      throw new Error('tag mismatch');
    }

    const decipher = crypto.createDecipheriv(ALGORITHM, encKey, iv);
    const plaintext = Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');

    const id = Number(plaintext);
    if (!Number.isInteger(id)) throw new Error('decrypted value is not an integer id');
    return id;
  } catch (err) {
    throw new ApiError(400, 'Invalid id');
  }
};
