// Shows the 6-digit code for a setup key, for trying sample accounts without a phone.
// Usage: node scripts/code.mjs KEY
// It only calculates, like an authenticator app: it reads and stores nothing. Not for real accounts,
// where the key belongs on another device than the password.
import { createHmac } from 'node:crypto';

const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function codeFor(key, seconds) {
  const bits = [...key].map((c) => alphabet.indexOf(c).toString(2).padStart(5, '0')).join('');
  const secret = Buffer.from((bits.match(/.{8}/g) ?? []).map((byte) => parseInt(byte, 2)));
  const step = Buffer.alloc(8);
  step.writeBigUInt64BE(BigInt(Math.floor(seconds / 30)));
  const hash = createHmac('sha1', secret).update(step).digest();
  const at = hash.at(-1) & 15;
  return String((hash.readUInt32BE(at) & 0x7fffffff) % 1_000_000).padStart(6, '0');
}

if (import.meta.main) {
  const key = process.argv.slice(2).join('').replace(/\s/g, '').toUpperCase();
  if (!/^[A-Z2-7]{16,}$/.test(key)) {
    console.error('Usage: node scripts/code.mjs KEY   (the key under "Can\'t scan it?")');
    process.exit(1);
  }
  const now = Date.now() / 1000;
  console.log(`Code now:  ${codeFor(key, now)}   (${30 - Math.floor(now % 30)} seconds left)`);
  console.log(`Code next: ${codeFor(key, now + 30)}`);
}
