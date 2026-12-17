/** AES-256-GCM for credentials at rest. Key: ENCRYPTION_KEY (64 hex chars). Format: v1.<iv>.<tag>.<ciphertext> (base64url). */
import crypto from 'node:crypto';

function key(): Buffer {
  const k = process.env.ENCRYPTION_KEY || '';
  if (!/^[0-9a-f]{64}$/i.test(k)) throw new Error('ENCRYPTION_KEY must be 32 random bytes as 64 hex characters (see .env.example)');
  return Buffer.from(k, 'hex');
}
export function encryptJson(data: unknown): string {
  const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', key(), iv);
  const ct = Buffer.concat([c.update(JSON.stringify(data), 'utf8'), c.final()]);
  return ['v1', ...[iv, c.getAuthTag(), ct].map((b) => b.toString('base64url'))].join('.');
}
export function decryptJson<T>(text: string): T {
  const [v, iv, tag, ct] = text.split('.');
  if (v !== 'v1') throw new Error('Unknown credentials format');
  const d = crypto.createDecipheriv('aes-256-gcm', key(), Buffer.from(iv, 'base64url'));
  d.setAuthTag(Buffer.from(tag, 'base64url'));
  return JSON.parse(Buffer.concat([d.update(Buffer.from(ct, 'base64url')), d.final()]).toString('utf8')) as T;
}
