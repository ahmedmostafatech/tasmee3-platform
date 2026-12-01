import { webcrypto } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { decryptStudentPin, encryptStudentPin } from './student-pin-vault';

const studentId = '11111111-1111-4111-8111-111111111111';
const otherId = '22222222-2222-4222-8222-222222222222';
const pepper = 'test-only-pin-vault-pepper-over-thirty-two-characters';
beforeEach(() => vi.stubGlobal('crypto', webcrypto));
afterEach(() => vi.unstubAllGlobals());

describe('server-only student PIN vault', () => {
  it('recovers the exact original PIN including leading zeroes', async () => {
    const envelope = await encryptStudentPin(studentId, '0012', pepper);
    expect(envelope).toMatch(/^v1\.[A-Za-z0-9_-]{16}\.[A-Za-z0-9_-]{27}$/);
    expect(await decryptStudentPin(studentId, envelope, pepper)).toBe('0012');
  });
  it('uses fresh random IVs for repeated copies of the same PIN', async () => {
    const first = await encryptStudentPin(studentId, '1234', pepper);
    const second = await encryptStudentPin(studentId, '1234', pepper);
    expect(first).not.toBe(second);
    expect(await decryptStudentPin(studentId, second, pepper)).toBe('1234');
  });
  it('binds ciphertext to its student and rejects another student or key', async () => {
    const envelope = await encryptStudentPin(studentId, '0123', pepper);
    expect(await decryptStudentPin(otherId, envelope, pepper)).toBeNull();
    expect(await decryptStudentPin(studentId, envelope, `${pepper}-other`)).toBeNull();
  });
  it('rejects tampering, malformed envelopes and unavailable older copies', async () => {
    const envelope = await encryptStudentPin(studentId, '0123', pepper);
    const tampered = envelope.slice(0, -2) + (envelope.at(-2) === 'A' ? 'B' : 'A') + envelope.at(-1);
    expect(await decryptStudentPin(studentId, tampered, pepper)).toBeNull();
    for (const value of [null, undefined, '', '0123', 'v2.anything', `${envelope}.extra`]) {
      expect(await decryptStudentPin(studentId, value, pepper)).toBeNull();
    }
  });
  it('accepts UUID case consistently and rejects invalid inputs before encryption', async () => {
    const identity = 'abcdefab-abcd-4abc-8abc-abcdefabcdef';
    const envelope = await encryptStudentPin(identity.toUpperCase(), '0123', pepper);
    expect(await decryptStudentPin(identity, envelope, pepper)).toBe('0123');
    await expect(encryptStudentPin(studentId, '123', pepper)).rejects.toThrow('four digits');
    await expect(encryptStudentPin(studentId, '🍎⭐🚗', pepper)).rejects.toThrow('four digits');
    await expect(encryptStudentPin('wrong-id', '0123', pepper)).rejects.toThrow('identity');
    await expect(encryptStudentPin(studentId, '0123', 'short')).rejects.toThrow('not configured');
  });
});
