/**
 * Daftar pubkey admin relay. Nilai berasal dari env `APP_ADMIN_NPUBS`
 * (dipisah koma/spasi, menerima npub atau hex 64 karakter). Bila env kosong,
 * npub admin bawaan dipakai agar instalasi pertama tetap terkunci ke pemilik.
 */
import { bech32 } from '@scure/base';
import { bytesToHex } from '@noble/hashes/utils';

export const DEFAULT_ADMIN_NPUBS = [
  'npub1mazv30wv7ps559ldtcucjghjxfu8wmma2xfy22dl4y5zcaxehe8qjpgyh3',
] as const;

const HEX64 = /^[0-9a-f]{64}$/;
const MAX_BECH32_LENGTH = 5000;

function decodeAdminPubkey(input: string): string | null {
  const value = input.trim().toLowerCase();
  if (!value) return null;
  if (HEX64.test(value)) return value;
  if (!value.includes('1')) return null;
  try {
    const decoded = bech32.decode(value as `${string}1${string}`, MAX_BECH32_LENGTH);
    if (decoded.prefix !== 'npub') return null;
    const bytes = Uint8Array.from(bech32.fromWords(decoded.words as number[]));
    return bytes.length === 32 ? bytesToHex(bytes) : null;
  } catch {
    return null;
  }
}

function parseAdminList(raw: string): string[] {
  const entries = raw.trim() ? raw.split(/[\s,]+/).filter(Boolean) : DEFAULT_ADMIN_NPUBS;
  const pubkeys: string[] = [];
  for (const entry of entries) {
    const pubkey = decodeAdminPubkey(entry);
    if (pubkey && !pubkeys.includes(pubkey)) pubkeys.push(pubkey);
  }
  return pubkeys;
}

const cache = new Map<string, string[]>();

export function getAdminPubkeys(env: { APP_ADMIN_NPUBS?: string }): string[] {
  const raw = env.APP_ADMIN_NPUBS ?? '';
  const cached = cache.get(raw);
  if (cached) return cached;
  let pubkeys = parseAdminList(raw);
  if (pubkeys.length === 0) pubkeys = parseAdminList('');
  cache.set(raw, pubkeys);
  return pubkeys;
}

export function isAdminPubkey(env: { APP_ADMIN_NPUBS?: string }, pubkey: string): boolean {
  return getAdminPubkeys(env).includes(pubkey.toLowerCase());
}
