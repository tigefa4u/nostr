/**
 * Validasi dan utilitas event Nostr (NIP-01).
 * Nama tag, filter, dan kind mengikuti spesifikasi NIP.
 */
import { schnorr } from '@noble/curves/secp256k1';
import { sha256 } from '@noble/hashes/sha256';
import { bytesToHex } from '@noble/hashes/utils';

export interface NostrEvent {
  id: string;
  pubkey: string;
  created_at: number;
  kind: number;
  tags: string[][];
  content: string;
  sig: string;
}

export interface NostrFilter {
  ids?: string[];
  authors?: string[];
  kinds?: number[];
  since?: number;
  until?: number;
  limit?: number;
  /** NIP-50: kueri pencarian teks. */
  search?: string;
  /** Filter tag satu huruf, contoh: #e, #p, #q. */
  tags?: Record<string, string[]>;
}

const HEX64 = /^[0-9a-f]{64}$/;
const HEX128 = /^[0-9a-f]{128}$/;
const TAG_KEY = /^#[a-zA-Z]$/;
const SEARCH_EXTENSION = /^[a-z][a-z0-9_-]*:/i;
const MAX_MESSAGE_LENGTH = 262_144;
const MAX_EVENT_TAGS = 2000;
const MAX_CONTENT_LENGTH = 65_536;
const MAX_FILTER_VALUES = 90;
const MAX_SEARCH_LENGTH = 256;
const MAX_SEARCH_TERMS = 8;

export const MAX_SUBID_LENGTH = 64;
export const MAX_SUBS_PER_CONNECTION = 100;
export const MAX_FILTERS = 10;
export const DEFAULT_LIMIT = 500;
export const MAX_LIMIT = 500;

/** Serialisasi kanonik untuk menghitung id event (NIP-01). */
export function serializeEvent(event: Pick<NostrEvent, 'pubkey' | 'created_at' | 'kind' | 'tags' | 'content'>): string {
  return JSON.stringify([0, event.pubkey, event.created_at, event.kind, event.tags, event.content]);
}

export function computeEventId(event: Pick<NostrEvent, 'pubkey' | 'created_at' | 'kind' | 'tags' | 'content'>): string {
  const bytes = new TextEncoder().encode(serializeEvent(event));
  return bytesToHex(sha256(bytes));
}

export function isHex64(value: unknown): value is string {
  return typeof value === 'string' && HEX64.test(value);
}

export function isInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && Number.isFinite(value);
}

export function getDTag(tags: string[][]): string {
  const tag = tags.find((item) => item[0] === 'd');
  return tag && typeof tag[1] === 'string' ? tag[1] : '';
}

/** NIP-40: timestamp kedaluwarsa (detik unix) atau null. */
export function getExpiration(tags: string[][]): number | null {
  const tag = tags.find((item) => item[0] === 'expiration' && typeof item[1] === 'string');
  if (!tag) return null;
  const value = Number(tag[1]);
  return Number.isFinite(value) && value > 0 ? Math.floor(value) : null;
}

export function isExpired(event: Pick<NostrEvent, 'tags'>, nowSeconds = Math.floor(Date.now() / 1000)): boolean {
  const expiration = getExpiration(event.tags);
  return expiration !== null && expiration <= nowSeconds;
}

/** NIP-70: tag `["-"]` menandai event yang hanya boleh diterbitkan penulisnya. */
export function isProtectedEvent(tags: string[][]): boolean {
  return tags.some((tag) => tag.length === 1 && tag[0] === '-');
}

/** Pecah kueri NIP-50 menjadi kata kunci; ekstensi `kunci:nilai` yang tidak didukung diabaikan. */
export function searchTerms(query: string): string[] {
  return query
    .split(/\s+/)
    .map((term) => term.trim())
    .filter((term) => term.length > 0 && !SEARCH_EXTENSION.test(term))
    .slice(0, MAX_SEARCH_TERMS);
}

export function isReplaceableKind(kind: number): boolean {
  return kind === 0 || kind === 3 || (kind >= 10000 && kind < 20000);
}

export function isEphemeralKind(kind: number): boolean {
  return kind >= 20000 && kind < 30000;
}

export function isAddressableKind(kind: number): boolean {
  return kind >= 30000 && kind < 40000;
}

export type EventResult =
  | { ok: true; event: NostrEvent }
  | { ok: false; id: string; message: string };

/** Periksa bentuk event, hash id, dan tanda tangan Schnorr (BIP-340). */
export function validateEvent(input: unknown): EventResult {
  const raw = input as Record<string, unknown> | null;
  const id = typeof raw?.id === 'string' ? raw.id : '';
  const fail = (message: string): EventResult => ({ ok: false, id, message });

  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return fail('invalid: event must be an object');
  if (!isHex64(raw.id)) return fail('invalid: id must be 64 lowercase hex characters');
  if (!isHex64(raw.pubkey)) return fail('invalid: pubkey must be 64 lowercase hex characters');
  if (typeof raw.sig !== 'string' || !HEX128.test(raw.sig)) {
    return fail('invalid: sig must be 128 lowercase hex characters');
  }
  if (!isInteger(raw.created_at) || raw.created_at < 0) return fail('invalid: created_at must be a non-negative integer');
  if (!isInteger(raw.kind) || raw.kind < 0 || raw.kind > 65535) return fail('invalid: kind must be between 0 and 65535');
  if (typeof raw.content !== 'string') return fail('invalid: content must be a string');
  if (raw.content.length > MAX_CONTENT_LENGTH) return fail('invalid: content is too long');
  if (!Array.isArray(raw.tags)) return fail('invalid: tags must be an array');
  if (raw.tags.length > MAX_EVENT_TAGS) return fail('invalid: too many tags');
  for (const tag of raw.tags) {
    if (!Array.isArray(tag) || tag.length === 0) return fail('invalid: each tag must be a non-empty array');
    for (const item of tag) {
      if (typeof item !== 'string') return fail('invalid: tag values must be strings');
    }
  }

  const event: NostrEvent = {
    id: raw.id,
    pubkey: raw.pubkey,
    created_at: raw.created_at,
    kind: raw.kind,
    tags: raw.tags as string[][],
    content: raw.content,
    sig: raw.sig,
  };

  const expected = computeEventId(event);
  if (expected !== event.id) return fail('invalid: event id does not match its hash');

  try {
    if (!schnorr.verify(event.sig, event.id, event.pubkey)) {
      return fail('invalid: bad signature');
    }
  } catch {
    return fail('invalid: bad signature');
  }

  return { ok: true, event };
}

/** Ubah objek filter mentah menjadi filter tervalidasi. */
export function parseFilter(input: unknown): NostrFilter | null {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
  const raw = input as Record<string, unknown>;
  const filter: NostrFilter = {};

  const hexList = (value: unknown): string[] | null => {
    if (!Array.isArray(value)) return null;
    if (value.length > MAX_FILTER_VALUES) return null;
    if (!value.every(isHex64)) return null;
    return value as string[];
  };
  const intList = (value: unknown, min: number, max: number): number[] | null => {
    if (!Array.isArray(value)) return null;
    if (value.length > MAX_FILTER_VALUES) return null;
    if (!value.every((item) => isInteger(item) && item >= min && item <= max)) return null;
    return value as number[];
  };

  for (const [key, value] of Object.entries(raw)) {
    if (key === 'ids' || key === 'authors') {
      const list = hexList(value);
      if (!list) return null;
      filter[key] = list;
    } else if (key === 'kinds') {
      const list = intList(value, 0, 65535);
      if (!list) return null;
      filter.kinds = list;
    } else if (key === 'since' || key === 'until') {
      if (!isInteger(value) || value < 0) return null;
      filter[key] = value;
    } else if (key === 'limit') {
      if (!isInteger(value) || value < 0) return null;
      filter.limit = value;
    } else if (key === 'search') {
      if (typeof value !== 'string' || value.length > MAX_SEARCH_LENGTH) return null;
      if (value.trim()) filter.search = value;
    } else if (TAG_KEY.test(key)) {
      if (!Array.isArray(value) || value.length > MAX_FILTER_VALUES) return null;
      if (!value.every((item) => typeof item === 'string')) return null;
      filter.tags ??= {};
      filter.tags[key.slice(1)] = value as string[];
    } else {
      // Kunci filter tidak dikenal: tolak agar klien tahu.
      return null;
    }
  }
  return filter;
}

/** Cocokkan event dengan satu filter (untuk pengiriman real-time). */
export function matchesFilter(event: NostrEvent, filter: NostrFilter): boolean {
  if (filter.ids && !filter.ids.includes(event.id)) return false;
  if (filter.authors && !filter.authors.includes(event.pubkey)) return false;
  if (filter.kinds && !filter.kinds.includes(event.kind)) return false;
  if (filter.since !== undefined && event.created_at < filter.since) return false;
  if (filter.until !== undefined && event.created_at > filter.until) return false;
  if (isExpired(event)) return false;
  if (filter.search) {
    const content = event.content.toLowerCase();
    if (!searchTerms(filter.search.toLowerCase()).every((term) => content.includes(term))) return false;
  }
  for (const [name, values] of Object.entries(filter.tags ?? {})) {
    const tagValues = event.tags.filter((tag) => tag[0] === name).map((tag) => tag[1]);
    if (!tagValues.some((value) => values.includes(value))) return false;
  }
  return true;
}

export { MAX_MESSAGE_LENGTH };

export type IncomingMessage =
  | { type: 'EVENT'; event: unknown }
  | { type: 'AUTH'; event: unknown }
  | { type: 'REQ'; subId: string; filters: NostrFilter[] }
  | { type: 'COUNT'; subId: string; filters: NostrFilter[] }
  | { type: 'CLOSE'; subId: string }
  | { type: 'CLOSED'; subId: string; message: string }
  | { type: 'INVALID'; message: string };

export function parseClientMessage(text: string): IncomingMessage {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { type: 'INVALID', message: 'invalid: message must be valid JSON' };
  }
  if (!Array.isArray(data) || typeof data[0] !== 'string') {
    return { type: 'INVALID', message: 'invalid: message must be a JSON array with a type' };
  }
  const [type, ...rest] = data as [string, ...unknown[]];

  if (type === 'EVENT' || type === 'AUTH') {
    if (rest.length !== 1) return { type: 'INVALID', message: `invalid: ${type} needs exactly one event` };
    return { type, event: rest[0] };
  }

  const parseFilters = (): NostrFilter[] | string => {
    if (rest.length < 2) return 'invalid: at least one filter is required';
    if (rest.length - 1 > MAX_FILTERS) return `invalid: at most ${MAX_FILTERS} filters are allowed`;
    const filters: NostrFilter[] = [];
    for (const raw of rest.slice(1)) {
      const filter = parseFilter(raw);
      if (!filter) return 'invalid: unsupported or malformed filter';
      filters.push(filter);
    }
    return filters;
  };

  if (type === 'REQ' || type === 'COUNT') {
    const subId = typeof rest[0] === 'string' ? rest[0] : '';
    if (!subId || subId.length > MAX_SUBID_LENGTH) {
      return { type: 'INVALID', message: `invalid: subscription id must be 1 to ${MAX_SUBID_LENGTH} characters` };
    }
    const filters = parseFilters();
    if (typeof filters === 'string') {
      return { type: 'CLOSED', subId, message: filters };
    }
    return { type, subId, filters };
  }

  if (type === 'CLOSE') {
    const subId = typeof rest[0] === 'string' ? rest[0] : '';
    if (!subId) return { type: 'INVALID', message: 'invalid: CLOSE needs a subscription id' };
    return { type: 'CLOSE', subId };
  }

  return { type: 'INVALID', message: `invalid: unknown message type ${type}` };
}
