/**
 * NIP-19 entitas bech32 (npub, nsec, note, nprofile, nevent, naddr) dan
 * NIP-21/NIP-27 referensi `nostr:` di dalam teks.
 */
import { bech32 } from '@scure/base';
import { bytesToHex, hexToBytes } from '@noble/hashes/utils';

const utf8Encode = new TextEncoder();
const utf8Decode = new TextDecoder();
const HEX64 = /^[0-9a-f]{64}$/;
const MAX_BECH32_LENGTH = 5000;

export type Nip19Entity =
  | { type: 'npub'; pubkey: string }
  | { type: 'nsec'; secret: string }
  | { type: 'note'; id: string }
  | { type: 'nprofile'; pubkey: string; relays: string[] }
  | { type: 'nevent'; id: string; relays: string[]; author?: string; kind?: number }
  | { type: 'naddr'; identifier: string; pubkey: string; kind: number; relays: string[] };

export interface NostrMentions {
  pubkeys: string[];
  eventIds: string[];
  addresses: { kind: number; pubkey: string; identifier: string }[];
}

interface TlvRecord {
  type: number;
  value: Uint8Array;
}

function encodeBech32(prefix: string, bytes: Uint8Array): string {
  return bech32.encode(prefix, bech32.toWords(bytes), MAX_BECH32_LENGTH);
}

function encodeTlv(type: number, value: Uint8Array): Uint8Array {
  if (value.length > 255) throw new Error('Nilai TLV terlalu panjang.');
  const out = new Uint8Array(2 + value.length);
  out[0] = type;
  out[1] = value.length;
  out.set(value, 2);
  return out;
}

function concatBytes(parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

function encodeRelayTlvs(relays: string[] | undefined): Uint8Array[] {
  return (relays ?? []).filter((relay) => relay.length > 0).map((relay) => encodeTlv(1, utf8Encode.encode(relay)));
}

function encodeKindTlv(kind: number): Uint8Array {
  if (!Number.isInteger(kind) || kind < 0 || kind > 0xffffffff) throw new Error('Kind tidak valid.');
  const out = new Uint8Array(4);
  new DataView(out.buffer).setUint32(0, kind, false);
  return encodeTlv(3, out);
}

function assertHex32(value: string, label: string): Uint8Array {
  if (!HEX64.test(value)) throw new Error(`${label} harus 64 karakter hex.`);
  return hexToBytes(value);
}

function parseTlv(bytes: Uint8Array): TlvRecord[] | null {
  const records: TlvRecord[] = [];
  let offset = 0;
  while (offset < bytes.length) {
    if (offset + 2 > bytes.length) return null;
    const type = bytes[offset];
    const length = bytes[offset + 1];
    const end = offset + 2 + length;
    if (end > bytes.length) return null;
    records.push({ type, value: bytes.subarray(offset + 2, end) });
    offset = end;
  }
  return records;
}

function readKind(value: Uint8Array): number | null {
  if (value.length !== 4) return null;
  return new DataView(value.buffer, value.byteOffset, 4).getUint32(0, false);
}

function decodeTlvEntity(prefix: string, bytes: Uint8Array): Nip19Entity | null {
  const records = parseTlv(bytes);
  if (!records) return null;
  const relays: string[] = [];

  if (prefix === 'nprofile') {
    let pubkey: string | null = null;
    for (const record of records) {
      if (record.type === 0 && record.value.length === 32) pubkey = bytesToHex(record.value);
      else if (record.type === 1) relays.push(utf8Decode.decode(record.value));
    }
    return pubkey ? { type: 'nprofile', pubkey, relays } : null;
  }

  if (prefix === 'nevent') {
    let id: string | null = null;
    let author: string | undefined;
    let kind: number | undefined;
    for (const record of records) {
      if (record.type === 0 && record.value.length === 32) id = bytesToHex(record.value);
      else if (record.type === 1) relays.push(utf8Decode.decode(record.value));
      else if (record.type === 2 && record.value.length === 32) author = bytesToHex(record.value);
      else if (record.type === 3) {
        const parsed = readKind(record.value);
        if (parsed !== null) kind = parsed;
      }
    }
    if (!id) return null;
    return { type: 'nevent', id, relays, ...(author ? { author } : {}), ...(kind !== undefined ? { kind } : {}) };
  }

  if (prefix === 'naddr') {
    let identifier: string | undefined;
    let pubkey: string | null = null;
    let kind: number | undefined;
    for (const record of records) {
      if (record.type === 0) identifier = utf8Decode.decode(record.value);
      else if (record.type === 1) relays.push(utf8Decode.decode(record.value));
      else if (record.type === 2 && record.value.length === 32) pubkey = bytesToHex(record.value);
      else if (record.type === 3) {
        const parsed = readKind(record.value);
        if (parsed !== null) kind = parsed;
      }
    }
    if (identifier === undefined || !pubkey || kind === undefined) return null;
    return { type: 'naddr', identifier, pubkey, kind, relays };
  }

  return null;
}

export function encodeNpub(pubkey: string): string {
  return encodeBech32('npub', assertHex32(pubkey, 'Pubkey'));
}

export function encodeNote(id: string): string {
  return encodeBech32('note', assertHex32(id, 'Id event'));
}

export function encodeNprofile(input: { pubkey: string; relays?: string[] }): string {
  return encodeBech32(
    'nprofile',
    concatBytes([encodeTlv(0, assertHex32(input.pubkey, 'Pubkey')), ...encodeRelayTlvs(input.relays)]),
  );
}

export function encodeNevent(input: { id: string; relays?: string[]; author?: string; kind?: number }): string {
  const parts: Uint8Array[] = [encodeTlv(0, assertHex32(input.id, 'Id event')), ...encodeRelayTlvs(input.relays)];
  if (input.author) parts.push(encodeTlv(2, assertHex32(input.author, 'Author')));
  if (input.kind !== undefined) parts.push(encodeKindTlv(input.kind));
  return encodeBech32('nevent', concatBytes(parts));
}

export function encodeNaddr(input: {
  identifier: string;
  pubkey: string;
  kind: number;
  relays?: string[];
}): string {
  const identifier = utf8Encode.encode(input.identifier);
  if (identifier.length > 255) throw new Error('Identifier terlalu panjang.');
  return encodeBech32(
    'naddr',
    concatBytes([
      encodeTlv(0, identifier),
      ...encodeRelayTlvs(input.relays),
      encodeTlv(2, assertHex32(input.pubkey, 'Pubkey')),
      encodeKindTlv(input.kind),
    ]),
  );
}

/** Decode satu string bech32 NIP-19; null jika tidak dikenal atau rusak. */
export function decodeNip19(input: string): Nip19Entity | null {
  const value = input.trim().toLowerCase();
  if (value.length === 0 || value.length > MAX_BECH32_LENGTH || !value.includes('1')) return null;
  let prefix: string;
  let words: number[];
  try {
    const decoded = bech32.decode(value as `${string}1${string}`, MAX_BECH32_LENGTH);
    prefix = decoded.prefix;
    words = decoded.words as number[];
  } catch {
    return null;
  }
  let bytes: Uint8Array;
  try {
    bytes = Uint8Array.from(bech32.fromWords(words));
  } catch {
    return null;
  }

  if (prefix === 'npub') return bytes.length === 32 ? { type: 'npub', pubkey: bytesToHex(bytes) } : null;
  if (prefix === 'nsec') return bytes.length === 32 ? { type: 'nsec', secret: bytesToHex(bytes) } : null;
  if (prefix === 'note') return bytes.length === 32 ? { type: 'note', id: bytesToHex(bytes) } : null;
  if (prefix === 'nprofile' || prefix === 'nevent' || prefix === 'naddr') return decodeTlvEntity(prefix, bytes);
  return null;
}

const NOSTR_MENTION_RE = /(?<![a-z0-9])(?:nostr:)?(?:npub|nsec|note|nprofile|nevent|naddr)1[qpzry9x8gf2tvdw0s3jn54khce6mua7l]+(?![a-z0-9])/gi;

/** Ambil referensi profil dan event dari teks (NIP-21/NIP-27). */
export function extractNostrMentions(text: string): NostrMentions {
  const pubkeys = new Set<string>();
  const eventIds = new Set<string>();
  const addresses = new Map<string, NostrMentions['addresses'][number]>();

  for (const match of text.matchAll(NOSTR_MENTION_RE)) {
    const entity = decodeNip19(match[0].replace(/^nostr:/i, ''));
    if (!entity) continue;
    if (entity.type === 'npub' || entity.type === 'nprofile') pubkeys.add(entity.pubkey);
    else if (entity.type === 'note') eventIds.add(entity.id);
    else if (entity.type === 'nevent') {
      eventIds.add(entity.id);
      if (entity.author) pubkeys.add(entity.author);
    } else if (entity.type === 'naddr') {
      pubkeys.add(entity.pubkey);
      addresses.set(`${entity.kind}:${entity.pubkey}:${entity.identifier}`, {
        kind: entity.kind,
        pubkey: entity.pubkey,
        identifier: entity.identifier,
      });
    }
  }

  return { pubkeys: [...pubkeys], eventIds: [...eventIds], addresses: [...addresses.values()] };
}
