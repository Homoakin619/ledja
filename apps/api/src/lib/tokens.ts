import { createHash, randomBytes } from 'node:crypto';

/** URL-safe opaque token for refresh / reset flows. Only the SHA-256 hash is persisted. */
export function generateToken(bytes = 32): string {
  return randomBytes(bytes).toString('base64url');
}

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export function sha1(input: string): string {
  return createHash('sha1').update(input).digest('hex');
}
