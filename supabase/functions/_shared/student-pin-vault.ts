const encoder = new TextEncoder();
const envelopePattern = /^v1\.([A-Za-z0-9_-]{16})\.([A-Za-z0-9_-]{27})$/;
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function studentIdentity(studentId: string): string {
  if (!uuidPattern.test(studentId)) throw new Error('Invalid student identity');
  return studentId.toLowerCase();
}

async function vaultKey(pepper: string): Promise<CryptoKey> {
  if (pepper.length < 32) throw new Error('Student authentication is not configured');
  const material = await crypto.subtle.importKey('raw', encoder.encode(pepper), 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey({
    name: 'HKDF', hash: 'SHA-256',
    salt: encoder.encode('tasmee3/student-login-cards/v1'),
    info: encoder.encode('AES-GCM PIN recovery'),
  }, material, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

function encode(value: Uint8Array): string {
  return btoa(String.fromCharCode(...value)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function decode(value: string): Uint8Array<ArrayBuffer> {
  const binary = atob(value.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - value.length % 4) % 4));
  return Uint8Array.from(binary, character => character.charCodeAt(0));
}

/** Server-only recoverable copy. The login verifier continues to use its separate bcrypt hash. */
export async function encryptStudentPin(studentId: string, pin: string, pepper: string): Promise<string> {
  const identity = studentIdentity(studentId);
  if (!/^\d{4}$/.test(pin)) throw new Error('A student login PIN must have four digits');
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = await crypto.subtle.encrypt({
    name: 'AES-GCM', iv, additionalData: encoder.encode(`student-login-card:v1:${identity}`), tagLength: 128,
  }, await vaultKey(pepper), encoder.encode(pin));
  return `v1.${encode(iv)}.${encode(new Uint8Array(ciphertext))}`;
}

/** Missing, damaged, wrong-key, and wrong-student envelopes all stay unavailable. */
export async function decryptStudentPin(studentId: string, envelope: unknown, pepper: string): Promise<string | null> {
  try {
    if (typeof envelope !== 'string') return null;
    const match = envelopePattern.exec(envelope);
    if (!match) return null;
    const plaintext = await crypto.subtle.decrypt({
      name: 'AES-GCM', iv: decode(match[1]),
      additionalData: encoder.encode(`student-login-card:v1:${studentIdentity(studentId)}`), tagLength: 128,
    }, await vaultKey(pepper), decode(match[2]));
    const pin = new TextDecoder('utf-8', { fatal: true }).decode(plaintext);
    return /^\d{4}$/.test(pin) ? pin : null;
  } catch { return null; }
}
