import { zipSync, strToU8 } from 'fflate';
import { sha256 } from '@noble/hashes/sha256';
import { bytesToHex } from '@noble/hashes/utils';
import { SCHEMA_STATEMENTS } from './schema';
import { buildSeedStatements, getSeedPubkey } from './seed';
import { getAdminPubkeys, isAdminPubkey } from './admins';
import { validateEvent, type NostrEvent } from './nostr';
import { fetchLinkPreview, LinkPreviewError, normalizePreviewUrl } from './linkPreview';
import { PUBLIC_RELAYS } from '../shared/relays';
import { parseKind0Content } from '../shared/profile';
import {
  MAX_MEDIA_BYTES,
  type ApiError,
  type DashboardDailyPoint,
  type DashboardMediaItem,
  type DashboardResponse,
  type LinkPreview,
  type MetaResponse,
  type RatesResponse,
  type TrendingTag,
} from '../shared/types';

export interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  NOSTR_RELAY: DurableObjectNamespace;
  MEDIA?: R2Bucket;
  APP_NAME?: string;
  APP_AUTHOR_NAME?: string;
  APP_AUTHOR_HANDLE?: string;
  APP_AUTHOR_BIO?: string;
  APP_AUTHOR_LOCATION?: string;
  APP_AUTHOR_FOCUS?: string;
  APP_ADMIN_NPUBS?: string;
  SEED_DEMO?: string;
}

interface Profile {
  name: string;
  handle: string;
  bio: string;
  location: string;
  focus: string;
  pubkey: string;
  nip05: string;
  picture?: string;
  banner?: string;
  website?: string;
}

interface EventRow {
  id: string;
  pubkey: string;
  created_at: number;
  kind: number;
  tags: string;
  content: string;
  sig: string;
  d_tag: string;
}

const MEDIA_KEY_RE = /^notes\/[a-zA-Z0-9-]+\/[a-zA-Z0-9-]+\.(?:jpg|png|webp|gif|avif)$/;
const BLOB_HASH_RE = /^[0-9a-f]{64}$/;
const BLOB_PATH_RE = /^([0-9a-f]{64})(?:\.(?:jpg|png|webp|gif|avif|mp4))?$/;
const MEDIA_TYPES: Record<string, { mime: string; ext: string }> = {
  jpeg: { mime: 'image/jpeg', ext: 'jpg' },
  png: { mime: 'image/png', ext: 'png' },
  webp: { mime: 'image/webp', ext: 'webp' },
  gif: { mime: 'image/gif', ext: 'gif' },
  avif: { mime: 'image/avif', ext: 'avif' },
  mp4: { mime: 'video/mp4', ext: 'mp4' },
};
// Major brand ISO BMFF yang menandakan video MP4 (bukan M4A audio atau AVIF).
const MP4_BRANDS: Record<string, true> = {
  isom: true, iso2: true, iso3: true, iso4: true, iso5: true, iso6: true,
  mp41: true, mp42: true, avc1: true, 'M4V ': true, M4VH: true, M4VP: true,
  'f4v ': true, dash: true, msnv: true, mmp4: true,
};

const NIP11_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': '*',
  'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
};

const STATIC_ASSETS: Record<string, true> = {
  '/favicon.ico': true,
  '/favicon.svg': true,
  '/favicon-32.png': true,
  '/favicon-16.png': true,
  '/apple-touch-icon.png': true,
  '/og-image.png': true,
};

const BLOSSOM_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type, Accept, X-SHA-256',
  'Access-Control-Allow-Methods': 'GET, HEAD, PUT, DELETE, OPTIONS',
  'Access-Control-Expose-Headers': 'Location, X-Reason, X-SHA-256, Content-Range, Accept-Ranges',
  'Access-Control-Max-Age': '86400',
};

/** Dokumen informasi relay (NIP-11). */
function relayInfo(env: Env): Record<string, unknown> {
  return {
    name: env.APP_NAME ? `${env.APP_NAME} relay` : 'catatan relay',
    description:
      'Relay Nostr pribadi untuk catatan Tigefa. Event disimpan di Cloudflare D1. Menulis event dan login hanya untuk pubkey admin lewat NIP-42 (AUTH). Mendukung NIP-01, NIP-09, NIP-10, NIP-11, NIP-25, NIP-40, NIP-42, NIP-45, NIP-50, NIP-51, dan NIP-70.',
    pubkey: primaryPubkey(env),
    supported_nips: [1, 9, 10, 11, 25, 40, 42, 45, 50, 51, 70],
    software: 'https://github.com/tigefa/nostr',
    version: '1.0.0',
    limitation: {
      max_message_length: 262144,
      max_subscriptions: 100,
      max_filters: 10,
      max_limit: 500,
      default_limit: 500,
      max_subid_length: 64,
      max_event_tags: 2000,
      max_content_length: 65536,
      min_pow_difficulty: 0,
      auth_required: false,
      payment_required: false,
      restricted_writes: true,
    },
  };
}

const SECURITY_HEADERS: Record<string, string> = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
  'Content-Security-Policy':
    "default-src 'self'; img-src 'self' data: blob: https:; media-src 'self' blob: https:; style-src 'self' 'unsafe-inline'; font-src 'self' data:; script-src 'self' 'unsafe-inline'; connect-src 'self' ws: wss:; frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
};

let databaseReady: Promise<void> | null = null;

function profileFromEnv(env: Env, host = 'tigefa.top'): Profile {
  const handle = env.APP_AUTHOR_HANDLE || 'tigefa';
  return {
    name: env.APP_AUTHOR_NAME || 'Tigefa',
    handle,
    bio:
      env.APP_AUTHOR_BIO ||
      'Menulis pendek, menyimpan yang penting. Catatan kecil tentang kerja, desain, dan hal-hal yang layak diingat.',
    location: env.APP_AUTHOR_LOCATION || 'Indonesia',
    focus: env.APP_AUTHOR_FOCUS || 'menulis, kerja, desain',
    pubkey: primaryPubkey(env),
    nip05: `${handle}@${host}`,
  };
}

function json(data: unknown, init: ResponseInit = {}): Response {
  const headers = new Headers(init.headers);
  headers.set('Content-Type', 'application/json; charset=utf-8');
  if (!headers.has('Cache-Control')) headers.set('Cache-Control', 'no-store');
  return new Response(JSON.stringify(data), { ...init, headers });
}

function apiError(status: number, error: string, message: string, extra: Record<string, string> = {}): Response {
  const body: ApiError = { error, message };
  return json(body, { status, headers: extra });
}

function withSecurityHeaders(response: Response): Response {
  const secured = new Response(response.body, response);
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
    if (!secured.headers.has(name)) secured.headers.set(name, value);
  }
  return secured;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function base64ToBytes(value: string): Uint8Array {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function startsWithBytes(bytes: Uint8Array, signature: number[], offset = 0): boolean {
  if (bytes.length < offset + signature.length) return false;
  return signature.every((byte, index) => bytes[offset + index] === byte);
}

/** Kenali format media dari magic bytes, bukan dari nama atau header klien. */
function sniffMedia(bytes: Uint8Array): { mime: string; ext: string } | null {
  if (startsWithBytes(bytes, [0xff, 0xd8, 0xff])) return MEDIA_TYPES.jpeg;
  if (startsWithBytes(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return MEDIA_TYPES.png;
  if (startsWithBytes(bytes, [0x47, 0x49, 0x46, 0x38])) return MEDIA_TYPES.gif;
  if (
    startsWithBytes(bytes, [0x52, 0x49, 0x46, 0x46]) &&
    startsWithBytes(bytes, [0x57, 0x45, 0x42, 0x50], 8)
  ) {
    return MEDIA_TYPES.webp;
  }
  if (startsWithBytes(bytes, [0x66, 0x74, 0x79, 0x70], 4)) {
    const brand = String.fromCharCode(...bytes.subarray(8, 12));
    if (brand === 'avif' || brand === 'avis') return MEDIA_TYPES.avif;
    if (MP4_BRANDS[brand]) return MEDIA_TYPES.mp4;
  }
  return null;
}

async function ensureDatabase(env: Env): Promise<void> {
  if (!databaseReady) {
    databaseReady = initializeDatabase(env).catch((error) => {
      databaseReady = null;
      throw error;
    });
  }
  return databaseReady;
}

async function initializeDatabase(env: Env): Promise<void> {
  await env.DB.batch(SCHEMA_STATEMENTS.map((statement) => env.DB.prepare(statement)));
  if (env.SEED_DEMO !== 'true') return;
  const countRow = await env.DB.prepare('SELECT COUNT(*) AS count FROM nostr_events WHERE kind = 1').first<{
    count: number;
  }>();
  if ((countRow?.count ?? 0) === 0) {
    const seed = buildSeedStatements(env.DB, Date.now(), profileFromEnv(env));
    // D1 membatasi jumlah statement per batch; kelompokkan agar aman.
    for (let i = 0; i < seed.length; i += 40) {
      await env.DB.batch(seed.slice(i, i + 40));
    }
  }
}

async function enforceRateLimit(
  env: Env,
  request: Request,
  action: string,
  limit: number,
  windowMs: number,
): Promise<Response | null> {
  const ip = request.headers.get('cf-connecting-ip') || 'local-preview';
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(ip));
  const fingerprint = Array.from(new Uint8Array(digest).slice(0, 8))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
  const key = `${action}:${fingerprint}`;
  const now = Date.now();
  const resetAt = now + windowMs;

  await env.DB.prepare(
    `INSERT INTO rate_limits (key, count, reset_at) VALUES (?, 1, ?)
     ON CONFLICT(key) DO UPDATE SET
       count = CASE WHEN reset_at <= ? THEN 1 ELSE count + 1 END,
       reset_at = CASE WHEN reset_at <= ? THEN ? ELSE reset_at END`,
  )
    .bind(key, resetAt, now, now, resetAt)
    .run();

  const row = await env.DB.prepare('SELECT count, reset_at FROM rate_limits WHERE key = ?')
    .bind(key)
    .first<{ count: number; reset_at: number }>();

  if (row && row.count > limit) {
    const retryAfter = Math.max(1, Math.ceil((row.reset_at - now) / 1000));
    return apiError(429, 'rate_limited', 'Terlalu banyak permintaan. Coba lagi sebentar lagi.', {
      'Retry-After': String(retryAfter),
    });
  }

  // Pembersihan oportunistik; tidak dijalankan pada setiap permintaan.
  if (Math.random() < 0.01) {
    await env.DB.prepare('DELETE FROM rate_limits WHERE reset_at <= ?').bind(now).run();
  }
  return null;
}

function withBlossomHeaders(response: Response): Response {
  const headers = new Headers(response.headers);
  for (const [name, value] of Object.entries(BLOSSOM_HEADERS)) {
    if (!headers.has(name)) headers.set(name, value);
  }
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

function blossomError(status: number, code: string, message: string): Response {
  return json(
    { error: code, message },
    { status, headers: { ...BLOSSOM_HEADERS, 'X-Reason': message } },
  );
}

/** Dekode `Authorization: Nostr <base64/base64url(event)>` (BUD-11). */
function decodeBlossomAuthorization(header: string): unknown | null {
  if (!header.startsWith('Nostr ')) return null;
  const encoded = header.slice('Nostr '.length).trim();
  if (!encoded) return null;
  const normalized = encoded.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  try {
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)) as unknown;
  } catch {
    return null;
  }
}

/** Validasi event kind 24242 untuk aksi Blossom; null berarti lolos. */
function verifyBlossomAuth(
  request: Request,
  env: Env,
  url: URL,
  action: 'upload' | 'delete',
  hash: string,
): Response | null {
  const header = request.headers.get('Authorization') || '';
  if (!header.startsWith('Nostr ')) {
    return blossomError(401, 'unauthorized', 'Missing Nostr authorization header.');
  }
  const parsed = decodeBlossomAuthorization(header);
  if (!parsed) return blossomError(401, 'unauthorized', 'Invalid Nostr authorization.');
  const result = validateEvent(parsed);
  if (!result.ok) return blossomError(401, 'unauthorized', 'Invalid Nostr authorization event.');
  const event = result.event;
  if (event.kind !== 24242) {
    return blossomError(401, 'unauthorized', 'Authorization event must be kind 24242.');
  }
  const now = Math.floor(Date.now() / 1000);
  const expirationTag = event.tags.find((tag) => tag[0] === 'expiration');
  const expiration = Number(expirationTag?.[1] ?? '');
  if (!Number.isInteger(expiration) || expiration <= now) {
    return blossomError(401, 'unauthorized', 'Authorization event has no valid expiration.');
  }
  if (event.created_at > now + 300) {
    return blossomError(401, 'unauthorized', 'Authorization event timestamp is in the future.');
  }
  const actions = event.tags.filter((tag) => tag[0] === 't').map((tag) => tag[1]);
  if (!actions.includes(action)) {
    return blossomError(403, 'forbidden', `Authorization event is not valid for ${action}.`);
  }
  const server = event.tags.find((tag) => tag[0] === 'server')?.[1];
  if (server && server.toLowerCase() !== url.host.toLowerCase()) {
    return blossomError(403, 'forbidden', 'Authorization event is for another server.');
  }
  const hashes = event.tags.filter((tag) => tag[0] === 'x').map((tag) => (tag[1] || '').toLowerCase());
  if (!hashes.includes(hash)) {
    return blossomError(403, 'forbidden', 'Authorization event does not match the blob hash.');
  }
  if (!isAdminPubkey(env, event.pubkey)) {
    return blossomError(403, 'forbidden', 'Only app admin pubkeys may use this media server.');
  }
  return null;
}

async function blobExists(env: Env, key: string): Promise<boolean> {
  if (env.MEDIA) return (await env.MEDIA.head(key)) !== null;
  const row = await env.DB.prepare('SELECT 1 AS ok FROM media_blobs WHERE key = ?').bind(key).first();
  return row !== null;
}

/** PUT /blossom/upload (BUD-02): media content-addressed dengan auth kind 24242. */
async function handleBlossomUpload(request: Request, env: Env, url: URL): Promise<Response> {
  const limited = await enforceRateLimit(env, request, 'blossom-upload', 60, 10 * 60_000);
  if (limited) return withBlossomHeaders(limited);

  const declaredLength = Number(request.headers.get('content-length') || '0');
  if (Number.isFinite(declaredLength) && declaredLength > MAX_MEDIA_BYTES) {
    return blossomError(413, 'payload_too_large', 'Media exceeds the 10 MB limit.');
  }

  let bytes: Uint8Array;
  try {
    bytes = new Uint8Array(await request.arrayBuffer());
  } catch {
    return blossomError(400, 'invalid_body', 'Could not read request body.');
  }
  if (bytes.length === 0) return blossomError(400, 'empty_body', 'Request body is empty.');
  if (bytes.length > MAX_MEDIA_BYTES) {
    return blossomError(413, 'payload_too_large', 'Media exceeds the 10 MB limit.');
  }

  const hash = bytesToHex(sha256(bytes));
  const denied = verifyBlossomAuth(request, env, url, 'upload', hash);
  if (denied) return denied;

  const hintedHash = (request.headers.get('x-sha-256') || '').toLowerCase();
  if (hintedHash && hintedHash !== hash) {
    return blossomError(400, 'hash_mismatch', 'X-SHA-256 header does not match the uploaded body.');
  }

  const sniffed = sniffMedia(bytes);
  if (!sniffed) {
    return blossomError(415, 'unsupported_media_type', 'Media must be JPEG, PNG, WebP, GIF, AVIF, or MP4.');
  }

  const key = `blossom/${hash}`;
  const now = Date.now();
  let exists = false;
  try {
    exists = await blobExists(env, key);
    if (!exists) {
      if (env.MEDIA) {
        await env.MEDIA.put(key, bytes, { httpMetadata: { contentType: sniffed.mime } });
      } else {
        // Cadangan Preview: R2 tidak tersedia di lingkungan pratinjau.
        await env.DB.prepare(
          'INSERT OR REPLACE INTO media_blobs (key, mime, data, created_at) VALUES (?, ?, ?, ?)',
        )
          .bind(key, sniffed.mime, bytesToBase64(bytes), now)
          .run();
      }
    }
  } catch (error) {
    console.error('Gagal menyimpan blob Blossom:', error instanceof Error ? error.message : error);
    return blossomError(500, 'upload_failed', 'Could not store blob.');
  }

  const location = `/blossom/${hash}.${sniffed.ext}`;
  const descriptor = {
    url: `${url.origin}${location}`,
    sha256: hash,
    size: bytes.length,
    type: sniffed.mime,
    uploaded: now,
  };
  return json(descriptor, {
    status: exists ? 200 : 201,
    headers: { ...BLOSSOM_HEADERS, Location: location, 'X-SHA-256': hash },
  });
}

type ByteRange = { start: number; end: number } | 'invalid' | null;

function parseByteRange(header: string, total: number): ByteRange {
  if (total === 0) return 'invalid';
  const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!match) return 'invalid';
  const [, rawStart, rawEnd] = match;
  if (!rawStart && !rawEnd) return 'invalid';
  let start: number;
  let end: number;
  if (!rawStart) {
    const suffix = Number(rawEnd);
    if (!Number.isInteger(suffix) || suffix <= 0) return 'invalid';
    start = Math.max(0, total - suffix);
    end = total - 1;
  } else {
    start = Number(rawStart);
    if (!Number.isInteger(start) || start >= total) return 'invalid';
    end = rawEnd ? Number(rawEnd) : total - 1;
    if (!Number.isInteger(end) || end < start) return 'invalid';
    end = Math.min(end, total - 1);
  }
  return { start, end };
}

/** GET/HEAD /blossom/<sha256>[.ext]. */
async function handleBlossomBlob(request: Request, env: Env, segment: string): Promise<Response> {
  const match = BLOB_PATH_RE.exec(segment);
  if (!match) return blossomError(404, 'not_found', 'Blob not found.');
  const hash = match[1];
  const key = `blossom/${hash}`;
  const rangeHeader = request.headers.get('range');

  const blobHeaders = (mime: string, etag: string): Headers =>
    new Headers({
      ...BLOSSOM_HEADERS,
      'Content-Type': mime,
      'Accept-Ranges': 'bytes',
      'Cache-Control': 'public, max-age=31536000, immutable',
      'X-Content-Type-Options': 'nosniff',
      ETag: etag,
    });

  if (env.MEDIA) {
    if (rangeHeader) {
      const head = await env.MEDIA.head(key);
      if (!head) return blossomError(404, 'not_found', 'Blob not found.');
      const total = head.size;
      const headers = blobHeaders(head.httpMetadata?.contentType || 'application/octet-stream', head.httpEtag);
      const range = parseByteRange(rangeHeader, total);
      if (range === 'invalid' || range === null) {
        headers.set('Content-Range', `bytes */${total}`);
        return new Response(null, { status: 416, headers });
      }
      const length = range.end - range.start + 1;
      headers.set('Content-Range', `bytes ${range.start}-${range.end}/${total}`);
      headers.set('Content-Length', String(length));
      if (request.method === 'HEAD') return new Response(null, { status: 206, headers });
      const object = await env.MEDIA.get(key, { range: { offset: range.start, length } });
      if (!object) return blossomError(404, 'not_found', 'Blob not found.');
      return new Response(object.body, { status: 206, headers });
    }

    const object = await env.MEDIA.get(key);
    if (!object) return blossomError(404, 'not_found', 'Blob not found.');
    const headers = blobHeaders(object.httpMetadata?.contentType || 'application/octet-stream', object.httpEtag);
    headers.set('Content-Length', String(object.size));
    return new Response(request.method === 'HEAD' ? null : object.body, { status: 200, headers });
  }

  const row = await env.DB.prepare('SELECT mime, data FROM media_blobs WHERE key = ?')
    .bind(key)
    .first<{ mime: string; data: string }>();
  if (!row) return blossomError(404, 'not_found', 'Blob not found.');
  const bytes = base64ToBytes(row.data);
  const total = bytes.length;
  const headers = blobHeaders(row.mime, `"${hash}"`);

  let status = 200;
  let payload: Uint8Array | null = bytes;
  if (rangeHeader) {
    const range = parseByteRange(rangeHeader, total);
    if (range === 'invalid') {
      headers.set('Content-Range', `bytes */${total}`);
      return new Response(null, { status: 416, headers });
    }
    if (range) {
      payload = bytes.subarray(range.start, range.end + 1);
      headers.set('Content-Range', `bytes ${range.start}-${range.end}/${total}`);
      headers.set('Content-Length', String(payload.length));
      status = 206;
    }
  }
  if (!headers.has('Content-Length')) headers.set('Content-Length', String(total));
  return new Response(request.method === 'HEAD' ? null : (payload as unknown as BodyInit), { status, headers });
}

/** DELETE /blossom/<sha256> (BUD-12). */
async function handleBlossomDelete(request: Request, env: Env, url: URL, segment: string): Promise<Response> {
  const match = BLOB_PATH_RE.exec(segment);
  if (!match) return blossomError(404, 'not_found', 'Blob not found.');
  const hash = match[1];
  const denied = verifyBlossomAuth(request, env, url, 'delete', hash);
  if (denied) return denied;

  const key = `blossom/${hash}`;
  let existed = false;
  if (env.MEDIA) {
    existed = (await env.MEDIA.head(key)) !== null;
    if (existed) await env.MEDIA.delete(key);
  } else {
    const row = await env.DB.prepare('SELECT 1 AS ok FROM media_blobs WHERE key = ?').bind(key).first();
    existed = row !== null;
    if (existed) await env.DB.prepare('DELETE FROM media_blobs WHERE key = ?').bind(key).run();
  }
  if (!existed) return blossomError(404, 'not_found', 'Blob not found.');
  return new Response(null, { status: 204, headers: BLOSSOM_HEADERS });
}

async function handleBlossom(request: Request, env: Env, url: URL): Promise<Response> {
  await ensureDatabase(env);
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: BLOSSOM_HEADERS });
  }
  const rest = url.pathname.slice('/blossom'.length);
  if (rest === '' || rest === '/') {
    if (request.method === 'GET' || request.method === 'HEAD') {
      return json(
        {
          name: env.APP_NAME ? `${env.APP_NAME} blossom` : 'catatan blossom',
          upload: `${url.origin}/blossom/upload`,
          media: `${url.origin}/blossom/<sha256>`,
          restricted: true,
        },
        { headers: BLOSSOM_HEADERS },
      );
    }
    return blossomError(405, 'method_not_allowed', 'Method not allowed.');
  }
  if (rest === '/upload') {
    if (request.method === 'PUT') return handleBlossomUpload(request, env, url);
    return blossomError(405, 'method_not_allowed', 'Use PUT /blossom/upload.');
  }
  const segment = rest.startsWith('/') ? rest.slice(1) : rest;
  if (BLOB_PATH_RE.test(segment)) {
    if (request.method === 'GET' || request.method === 'HEAD') {
      return handleBlossomBlob(request, env, segment);
    }
    if (request.method === 'DELETE') return handleBlossomDelete(request, env, url, segment);
    return blossomError(405, 'method_not_allowed', 'Method not allowed.');
  }
  return blossomError(404, 'not_found', 'Endpoint not found.');
}

async function handleMedia(request: Request, env: Env, key: string): Promise<Response> {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return apiError(405, 'method_not_allowed', 'Metode tidak didukung.');
  }
  let decoded: string;
  try {
    decoded = decodeURIComponent(key);
  } catch {
    return apiError(400, 'invalid_key', 'Kunci media tidak valid.');
  }
  if (!MEDIA_KEY_RE.test(decoded)) return apiError(404, 'not_found', 'Media tidak ditemukan.');

  const headers = new Headers({
    'Cache-Control': 'public, max-age=31536000, immutable',
    'X-Content-Type-Options': 'nosniff',
  });

  if (env.MEDIA) {
    const object = await env.MEDIA.get(decoded);
    if (!object) return apiError(404, 'not_found', 'Media tidak ditemukan.');
    headers.set('Content-Type', object.httpMetadata?.contentType || 'application/octet-stream');
    headers.set('ETag', object.httpEtag);
    return new Response(request.method === 'HEAD' ? null : object.body, { headers });
  }

  const blob = await env.DB.prepare('SELECT mime, data FROM media_blobs WHERE key = ?')
    .bind(decoded)
    .first<{ mime: string; data: string }>();
  if (!blob) return apiError(404, 'not_found', 'Media tidak ditemukan.');
  headers.set('Content-Type', blob.mime);
  const bytes = base64ToBytes(blob.data);
  return new Response(request.method === 'HEAD' ? null : (bytes as unknown as BodyInit), { headers });
}

/* ------------------------------ Kurs Frankfurter ------------------------------ */

const FRANKFURTER_V2 = 'https://api.frankfurter.dev/v2/rates';
const FRANKFURTER_V1 = 'https://api.frankfurter.dev/v1/latest';
const FX_QUOTES = [
  'USD', 'IDR', 'EUR', 'SGD', 'JPY', 'MYR', 'GBP', 'AUD', 'CNY', 'KRW',
  'INR', 'THB', 'CAD', 'CHF', 'HKD', 'VND', 'PHP', 'SAR', 'AED', 'NZD',
];
const FX_TTL_MS = 6 * 60 * 60 * 1000;
const FX_MEMORY_TTL_MS = 5 * 60 * 1000;
const fxMemory = new Map<string, { payload: RatesResponse; expiresAt: number }>();

class UnsupportedCurrencyError extends Error {}

async function fetchFrankfurterJson(url: string): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    return await fetch(url, { headers: { Accept: 'application/json' }, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

/** Ambil kurs dari Frankfurter v2; v1 dipakai sebagai cadangan bila v2 gagal. */
async function fetchFrankfurterRates(base: string): Promise<{ date: string; rates: Record<string, number> }> {
  const quotes = FX_QUOTES.filter((code) => code !== base);
  const today = new Date().toISOString().slice(0, 10);

  try {
    const response = await fetchFrankfurterJson(
      `${FRANKFURTER_V2}?base=${base}&quotes=${quotes.join(',')}`,
    );
    if ([400, 404, 422].includes(response.status)) throw new UnsupportedCurrencyError(base);
    if (response.ok) {
      const data = (await response.json()) as unknown;
      if (Array.isArray(data)) {
        const rates: Record<string, number> = {};
        let latestDate = '';
        for (const item of data as Array<{ date?: unknown; quote?: unknown; rate?: unknown }>) {
          const quote = typeof item.quote === 'string' ? item.quote.toUpperCase() : '';
          const rate = Number(item.rate);
          if (quote && Number.isFinite(rate) && rate > 0) {
            rates[quote] = rate;
            if (typeof item.date === 'string' && item.date > latestDate) latestDate = item.date;
          }
        }
        if (Object.keys(rates).length > 0) return { date: latestDate || today, rates };
      }
    }
  } catch (error) {
    if (error instanceof UnsupportedCurrencyError) throw error;
    // Jaringan atau format v2 bermasalah: lanjut ke v1.
  }

  const fallback = await fetchFrankfurterJson(
    `${FRANKFURTER_V1}?base=${base}&symbols=${quotes.join(',')}`,
  );
  if ([400, 404, 422].includes(fallback.status)) throw new UnsupportedCurrencyError(base);
  if (!fallback.ok) throw new Error(`Frankfurter HTTP ${fallback.status}`);
  const data = (await fallback.json()) as { date?: unknown; rates?: Record<string, unknown> };
  const rates: Record<string, number> = {};
  for (const [quote, raw] of Object.entries(data.rates ?? {})) {
    const rate = Number(raw);
    if (quote && Number.isFinite(rate) && rate > 0) rates[quote.toUpperCase()] = rate;
  }
  if (Object.keys(rates).length === 0) throw new Error('Frankfurter mengembalikan data kosong');
  return { date: typeof data.date === 'string' ? data.date : today, rates };
}

function ratesResponse(payload: RatesResponse, maxAge: number): Response {
  return json(payload, {
    headers: { 'Cache-Control': payload.stale ? 'public, max-age=60' : `public, max-age=${maxAge}` },
  });
}

async function handleRates(env: Env, url: URL): Promise<Response> {
  const base = (url.searchParams.get('base') || 'IDR').trim().toUpperCase();
  if (!/^[A-Z]{3}$/.test(base)) {
    return apiError(400, 'invalid_base', 'Kode mata uang harus 3 huruf, contoh IDR.');
  }

  const now = Date.now();
  const memory = fxMemory.get(base);
  if (memory && memory.expiresAt > now) return ratesResponse(memory.payload, 300);

  let cached: RatesResponse | null = null;
  let fetchedAt = 0;
  try {
    const row = await env.DB.prepare('SELECT payload, fetched_at FROM fx_rates_cache WHERE base = ?')
      .bind(base)
      .first<{ payload: string; fetched_at: number }>();
    if (row) {
      fetchedAt = Number(row.fetched_at) || 0;
      const parsed = JSON.parse(row.payload) as RatesResponse;
      if (parsed && parsed.base === base && parsed.rates && typeof parsed.rates === 'object') cached = parsed;
    }
  } catch (error) {
    console.error('Gagal membaca cache kurs:', error instanceof Error ? error.message : error);
  }

  if (cached && now - fetchedAt < FX_TTL_MS) {
    fxMemory.set(base, { payload: cached, expiresAt: now + FX_MEMORY_TTL_MS });
    return ratesResponse(cached, 900);
  }

  try {
    const fresh = await fetchFrankfurterRates(base);
    const payload: RatesResponse = {
      base,
      date: fresh.date,
      rates: fresh.rates,
      fetchedAt: now,
      source: 'frankfurter',
    };
    fxMemory.set(base, { payload, expiresAt: now + FX_MEMORY_TTL_MS });
    try {
      await env.DB.prepare(
        `INSERT INTO fx_rates_cache (base, payload, fetched_at) VALUES (?, ?, ?)
         ON CONFLICT(base) DO UPDATE SET payload = excluded.payload, fetched_at = excluded.fetched_at`,
      )
        .bind(base, JSON.stringify(payload), now)
        .run();
    } catch (error) {
      console.error('Gagal menyimpan cache kurs:', error instanceof Error ? error.message : error);
    }
    return ratesResponse(payload, 900);
  } catch (error) {
    if (error instanceof UnsupportedCurrencyError) {
      return apiError(404, 'unsupported_currency', `Kurs untuk ${base} tidak tersedia di Frankfurter.`);
    }
    console.error('Gagal mengambil kurs Frankfurter:', error instanceof Error ? error.message : error);
    if (cached) {
      const stale: RatesResponse = { ...cached, stale: true };
      fxMemory.set(base, { payload: stale, expiresAt: now + 60_000 });
      return ratesResponse(stale, 60);
    }
    return apiError(502, 'rates_unavailable', 'Layanan kurs Frankfurter sedang tidak bisa dihubungi. Coba lagi nanti.');
  }
}

/* ---------------------------- Pratinjau tautan ---------------------------- */

const LINK_PREVIEW_TTL_MS = 24 * 60 * 60 * 1000;
const LINK_PREVIEW_MEMORY_TTL_MS = 30 * 60 * 1000;
const linkPreviewMemory = new Map<string, { payload: LinkPreview; expiresAt: number }>();

function rememberLinkPreview(key: string, payload: LinkPreview, expiresAt: number): void {
  if (linkPreviewMemory.size >= 200 && !linkPreviewMemory.has(key)) {
    const oldest = linkPreviewMemory.keys().next().value;
    if (oldest !== undefined) linkPreviewMemory.delete(oldest);
  }
  linkPreviewMemory.set(key, { payload, expiresAt });
}

function linkPreviewResponse(payload: LinkPreview, maxAgeSeconds: number): Response {
  return json(payload, { headers: { 'Cache-Control': `public, max-age=${maxAgeSeconds}` } });
}

function isStoredLinkPreview(value: unknown): value is LinkPreview {
  if (!value || typeof value !== 'object') return false;
  const item = value as Record<string, unknown>;
  return (
    typeof item.url === 'string' &&
    Boolean(item.url) &&
    typeof item.title === 'string' &&
    typeof item.description === 'string' &&
    (item.image === null || typeof item.image === 'string') &&
    (item.siteName === null || typeof item.siteName === 'string')
  );
}

async function handlePreview(env: Env, request: Request, url: URL): Promise<Response> {
  const raw = (url.searchParams.get('url') || '').trim();
  if (!raw) return apiError(400, 'invalid_url', 'Parameter url wajib diisi.');

  let key: string;
  try {
    key = normalizePreviewUrl(raw);
  } catch (error) {
    if (error instanceof LinkPreviewError) return apiError(error.status, error.code, error.message);
    throw error;
  }

  const now = Date.now();
  const memory = linkPreviewMemory.get(key);
  if (memory && memory.expiresAt > now) return linkPreviewResponse(memory.payload, 1800);

  let cached: LinkPreview | null = null;
  let fetchedAt = 0;
  try {
    const row = await env.DB.prepare('SELECT payload, fetched_at FROM link_previews WHERE url = ?')
      .bind(key)
      .first<{ payload: string; fetched_at: number }>();
    if (row) {
      fetchedAt = Number(row.fetched_at) || 0;
      const parsed = JSON.parse(row.payload) as unknown;
      if (isStoredLinkPreview(parsed)) cached = parsed;
    }
  } catch (error) {
    console.error('Gagal membaca cache pratinjau:', error instanceof Error ? error.message : error);
  }

  if (cached && now - fetchedAt < LINK_PREVIEW_TTL_MS) {
    rememberLinkPreview(key, cached, now + LINK_PREVIEW_MEMORY_TTL_MS);
    return linkPreviewResponse(cached, 1800);
  }

  const limited = await enforceRateLimit(env, request, 'link-preview', 120, 60_000);
  if (limited) {
    if (cached) return linkPreviewResponse(cached, 300);
    return limited;
  }

  try {
    const payload = await fetchLinkPreview(key);
    const fetchedNow = Date.now();
    rememberLinkPreview(key, payload, fetchedNow + LINK_PREVIEW_MEMORY_TTL_MS);
    try {
      await env.DB.prepare(
        `INSERT INTO link_previews (url, payload, fetched_at) VALUES (?, ?, ?)
         ON CONFLICT(url) DO UPDATE SET payload = excluded.payload, fetched_at = excluded.fetched_at`,
      )
        .bind(key, JSON.stringify(payload), fetchedNow)
        .run();
    } catch (error) {
      console.error('Gagal menyimpan cache pratinjau:', error instanceof Error ? error.message : error);
    }
    if (Math.random() < 0.02) {
      try {
        await env.DB.prepare('DELETE FROM link_previews WHERE fetched_at <= ?')
          .bind(fetchedNow - 7 * LINK_PREVIEW_TTL_MS)
          .run();
      } catch {
        // Pembersihan cache bersifat opsional.
      }
    }
    return linkPreviewResponse(payload, 1800);
  } catch (error) {
    if (cached) {
      rememberLinkPreview(key, cached, Date.now() + 60_000);
      return linkPreviewResponse(cached, 300);
    }
    if (error instanceof LinkPreviewError) return apiError(error.status, error.code, error.message);
    console.error('Gagal mengambil pratinjau tautan:', error instanceof Error ? error.message : error);
    return apiError(422, 'preview_failed', 'Pratinjau tautan gagal dimuat.');
  }
}

/* ---------------------------------- Meta ---------------------------------- */

function rowToEvent(row: EventRow): NostrEvent {
  return {
    id: row.id,
    pubkey: row.pubkey,
    created_at: Number(row.created_at),
    kind: Number(row.kind),
    tags: JSON.parse(row.tags) as string[][],
    content: row.content,
    sig: row.sig,
  };
}

async function fetchTrendingTags(env: Env, limit = 6): Promise<TrendingTag[]> {
  const tagRows = await env.DB.prepare(
    `SELECT t.value AS tag, COUNT(*) AS count
     FROM nostr_tags t JOIN nostr_events e ON e.id = t.event_id
     WHERE t.name = 't' AND e.kind = 1
     GROUP BY t.value
     ORDER BY count DESC, t.value ASC
     LIMIT ?`,
  )
    .bind(limit)
    .all<{ tag: string; count: number }>();
  return (tagRows.results ?? []).map((row) => ({
    tag: row.tag,
    count: Number(row.count) || 0,
  }));
}

async function handleMeta(env: Env, url: URL): Promise<Response> {
  const host = url.hostname;
  const fallback = profileFromEnv(env, host);
  let profile = fallback;

  // Profil utama dibaca dari event kind 0 milik pubkey admin.
  const kind0 = await env.DB.prepare(
    'SELECT content FROM nostr_events WHERE kind = 0 AND pubkey = ? ORDER BY created_at DESC LIMIT 1',
  )
    .bind(fallback.pubkey)
    .first<{ content: string }>();
  if (kind0) {
    const parsed = parseKind0Content(kind0.content);
    if (parsed) {
      const handle = parsed.handle || fallback.handle;
      profile = {
        ...fallback,
        name: parsed.name || fallback.name,
        handle,
        bio: parsed.bio || fallback.bio,
        location: parsed.location || fallback.location,
        focus: parsed.focus || fallback.focus,
        nip05: parsed.nip05 || `${handle}@${host}`,
        ...(parsed.picture ? { picture: parsed.picture } : {}),
        ...(parsed.banner ? { banner: parsed.banner } : {}),
        ...(parsed.website ? { website: parsed.website } : {}),
      };
    }
  }

  const statsRow = await env.DB.prepare(
    `SELECT
      (SELECT COUNT(*) FROM nostr_events e WHERE e.kind = 1
        AND NOT EXISTS (SELECT 1 FROM nostr_tags t WHERE t.event_id = e.id AND t.name = 'e')) AS notes,
      (SELECT COUNT(*) FROM nostr_events e WHERE e.kind = 1
        AND EXISTS (SELECT 1 FROM nostr_tags t WHERE t.event_id = e.id AND t.name = 'e')) AS replies,
      (SELECT COUNT(*) FROM nostr_events WHERE kind = 7) AS likes`,
  ).first<{ notes: number; replies: number; likes: number }>();

  const trending = await fetchTrendingTags(env, 6);

  const secure = url.protocol === 'https:';
  const meta: MetaResponse = {
    profile,
    stats: {
      notes: statsRow?.notes ?? 0,
      replies: statsRow?.replies ?? 0,
      likes: statsRow?.likes ?? 0,
    },
    trending,
    adminPubkeys: getAdminPubkeys(env),
    discovery: {
      relay: `${secure ? 'wss' : 'ws'}://${url.host}/relay`,
      blossom: `${url.protocol}//${url.host}/blossom`,
    },
    archive: { sourceZip: '/notes.zip', exportUrl: '/api/export' },
  };
  return json(meta);
}

/* ------------------------------- Dashboard ------------------------------- */

const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const DASHBOARD_DAYS = 14;
const R2_LIST_MAX_PAGES = 10;

async function readRelayRuntimeStats(
  env: Env,
): Promise<{ connectedClients: number; activeSubscriptions: number }> {
  try {
    const stub = env.NOSTR_RELAY.get(env.NOSTR_RELAY.idFromName('main'));
    const response = await stub.fetch('https://relay.internal/__stats');
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = (await response.json()) as { connectedClients?: unknown; activeSubscriptions?: unknown };
    return {
      connectedClients: Number(data.connectedClients) || 0,
      activeSubscriptions: Number(data.activeSubscriptions) || 0,
    };
  } catch (error) {
    console.error('Gagal membaca statistik relay:', error instanceof Error ? error.message : error);
    return { connectedClients: 0, activeSubscriptions: 0 };
  }
}

interface BlossomCollection {
  blobs: number;
  bytes: number;
  truncated: boolean;
  recent: DashboardMediaItem[];
  lastUploadAt: number | null;
  daily: Map<string, number>;
  storageError?: string;
}

async function collectBlossomStats(
  env: Env,
  origin: string,
  days: string[],
  startMs: number,
): Promise<BlossomCollection> {
  const daily = new Map<string, number>();
  const daySet = new Set(days);

  if (env.MEDIA) {
    let blobs = 0;
    let bytes = 0;
    let truncated = false;
    let cursor: string | undefined;
    let page = 0;
    let lastUploadAt: number | null = null;
    const recent: DashboardMediaItem[] = [];
    try {
      while (page < R2_LIST_MAX_PAGES) {
        const listed = await env.MEDIA.list({
          prefix: 'blossom/',
          limit: 1000,
          ...(cursor ? { cursor } : {}),
        });
        for (const object of listed.objects) {
          blobs += 1;
          bytes += object.size;
          const uploadedAt = object.uploaded.getTime();
          if (lastUploadAt === null || uploadedAt > lastUploadAt) lastUploadAt = uploadedAt;
          const day = new Date(uploadedAt + WIB_OFFSET_MS).toISOString().slice(0, 10);
          if (daySet.has(day)) daily.set(day, (daily.get(day) ?? 0) + 1);
          const hash = object.key.slice('blossom/'.length);
          recent.push({
            key: object.key,
            url: `${origin}/blossom/${hash}`,
            size: object.size,
            mime: object.httpMetadata?.contentType || 'application/octet-stream',
            uploadedAt,
          });
        }
        if (!listed.truncated || !listed.cursor) break;
        cursor = listed.cursor;
        page += 1;
        if (page >= R2_LIST_MAX_PAGES) {
          truncated = true;
          break;
        }
      }
      recent.sort((a, b) => b.uploadedAt - a.uploadedAt);
      return { blobs, bytes, truncated, recent: recent.slice(0, 5), lastUploadAt, daily };
    } catch (error) {
      console.error('Gagal membaca objek Blossom R2:', error instanceof Error ? error.message : error);
      return {
        blobs: 0,
        bytes: 0,
        truncated: false,
        recent: [],
        lastUploadAt: null,
        daily,
        storageError: 'Daftar objek R2 gagal dibaca.',
      };
    }
  }

  try {
    const metaRow = await env.DB.prepare(
      `SELECT COUNT(*) AS count,
              COALESCE(SUM(LENGTH(data)), 0) AS encoded,
              MAX(created_at) AS last_upload
       FROM media_blobs WHERE key LIKE 'blossom/%'`,
    ).first<{ count: number; encoded: number; last_upload: number | null }>();
    const dayRows = await env.DB.prepare(
      `SELECT strftime('%Y-%m-%d', created_at / 1000, 'unixepoch', '+7 hours') AS day,
              COUNT(*) AS count
       FROM media_blobs
       WHERE key LIKE 'blossom/%' AND created_at >= ?
       GROUP BY day`,
    )
      .bind(startMs)
      .all<{ day: string; count: number }>();
    const recentRows = await env.DB.prepare(
      `SELECT key, mime, created_at, LENGTH(data) AS encoded
       FROM media_blobs WHERE key LIKE 'blossom/%'
       ORDER BY created_at DESC LIMIT 5`,
    ).all<{ key: string; mime: string; created_at: number; encoded: number }>();
    for (const row of dayRows.results ?? []) {
      if (daySet.has(row.day)) daily.set(row.day, Number(row.count) || 0);
    }
    const recent: DashboardMediaItem[] = (recentRows.results ?? []).map((row) => ({
      key: row.key,
      url: `${origin}/blossom/${row.key.slice('blossom/'.length)}`,
      size: Math.floor((Number(row.encoded) * 3) / 4),
      mime: row.mime,
      uploadedAt: Number(row.created_at) || 0,
    }));
    return {
      blobs: Number(metaRow?.count) || 0,
      bytes: Math.floor(((Number(metaRow?.encoded) || 0) * 3) / 4),
      truncated: false,
      recent,
      lastUploadAt: metaRow?.last_upload === null || metaRow?.last_upload === undefined ? null : Number(metaRow.last_upload),
      daily,
    };
  } catch (error) {
    console.error('Gagal membaca media Blossom D1:', error instanceof Error ? error.message : error);
    return {
      blobs: 0,
      bytes: 0,
      truncated: false,
      recent: [],
      lastUploadAt: null,
      daily,
      storageError: 'Statistik media D1 gagal dibaca.',
    };
  }
}

async function handleDashboard(env: Env, url: URL): Promise<Response> {
  const now = Date.now();
  const wibNow = new Date(now + WIB_OFFSET_MS);
  const todayUtc = Date.UTC(wibNow.getUTCFullYear(), wibNow.getUTCMonth(), wibNow.getUTCDate());
  const dates = Array.from({ length: DASHBOARD_DAYS }, (_, index) =>
    new Date(todayUtc - (DASHBOARD_DAYS - 1 - index) * DAY_MS).toISOString().slice(0, 10),
  );
  const startSec = Math.floor((todayUtc - (DASHBOARD_DAYS - 1) * DAY_MS - WIB_OFFSET_MS) / 1000);
  const startMs = startSec * 1000;

  const statsRow = await env.DB.prepare(
    `SELECT COUNT(*) AS events,
            COUNT(DISTINCT e.pubkey) AS authors,
            COALESCE(SUM(CASE WHEN e.kind = 1
              AND NOT EXISTS (SELECT 1 FROM nostr_tags t WHERE t.event_id = e.id AND t.name = 'e')
              THEN 1 ELSE 0 END), 0) AS notes,
            COALESCE(SUM(CASE WHEN e.kind = 1
              AND EXISTS (SELECT 1 FROM nostr_tags t WHERE t.event_id = e.id AND t.name = 'e')
              THEN 1 ELSE 0 END), 0) AS replies,
            COALESCE(SUM(CASE WHEN e.kind = 7 THEN 1 ELSE 0 END), 0) AS likes,
            MAX(e.received_at) AS last_event_at
     FROM nostr_events e`,
  ).first<{
    events: number;
    authors: number;
    notes: number;
    replies: number;
    likes: number;
    last_event_at: number | null;
  }>();

  const dailyRows = await env.DB.prepare(
    `SELECT strftime('%Y-%m-%d', e.created_at, 'unixepoch', '+7 hours') AS day,
            COUNT(*) AS events,
            SUM(CASE WHEN e.kind = 1
              AND NOT EXISTS (SELECT 1 FROM nostr_tags t WHERE t.event_id = e.id AND t.name = 'e')
              THEN 1 ELSE 0 END) AS notes,
            SUM(CASE WHEN e.kind = 1
              AND EXISTS (SELECT 1 FROM nostr_tags t WHERE t.event_id = e.id AND t.name = 'e')
              THEN 1 ELSE 0 END) AS replies,
            SUM(CASE WHEN e.kind = 7 THEN 1 ELSE 0 END) AS likes
     FROM nostr_events e
     WHERE e.created_at >= ?
     GROUP BY day`,
  )
    .bind(startSec)
    .all<{ day: string; events: number; notes: number; replies: number; likes: number }>();

  const kindsRows = await env.DB.prepare(
    `SELECT kind, COUNT(*) AS count
     FROM nostr_events
     GROUP BY kind
     ORDER BY count DESC, kind ASC
     LIMIT 8`,
  ).all<{ kind: number; count: number }>();

  const recentRows = await env.DB.prepare(
    `SELECT id, pubkey, created_at, kind, content
     FROM nostr_events
     ORDER BY created_at DESC, id ASC
     LIMIT 8`,
  ).all<{ id: string; pubkey: string; created_at: number; kind: number; content: string }>();

  const trending = await fetchTrendingTags(env, 8);
  const [media, runtime] = await Promise.all([
    collectBlossomStats(env, url.origin, dates, startMs),
    readRelayRuntimeStats(env),
  ]);

  const info = relayInfo(env);
  const limitation = (
    info.limitation && typeof info.limitation === 'object' ? info.limitation : {}
  ) as Record<string, unknown>;
  const supportedNips = Array.isArray(info.supported_nips)
    ? info.supported_nips.filter((item): item is number => typeof item === 'number')
    : [];

  const dailyMap = new Map<string, { events: number; notes: number; replies: number; likes: number }>();
  for (const row of dailyRows.results ?? []) {
    dailyMap.set(row.day, {
      events: Number(row.events) || 0,
      notes: Number(row.notes) || 0,
      replies: Number(row.replies) || 0,
      likes: Number(row.likes) || 0,
    });
  }
  const daily: DashboardDailyPoint[] = dates.map((date) => {
    const row = dailyMap.get(date);
    return {
      date,
      notes: row?.notes ?? 0,
      replies: row?.replies ?? 0,
      likes: row?.likes ?? 0,
      events: row?.events ?? 0,
      media: media.daily.get(date) ?? 0,
    };
  });

  const secure = url.protocol === 'https:';
  const dashboard: DashboardResponse = {
    generatedAt: now,
    stats: {
      notes: Number(statsRow?.notes) || 0,
      replies: Number(statsRow?.replies) || 0,
      likes: Number(statsRow?.likes) || 0,
      events: Number(statsRow?.events) || 0,
      authors: Number(statsRow?.authors) || 0,
    },
    daily,
    kinds: (kindsRows.results ?? []).map((row) => ({
      kind: Number(row.kind) || 0,
      count: Number(row.count) || 0,
    })),
    trending,
    relay: {
      url: `${secure ? 'wss' : 'ws'}://${url.host}/relay`,
      name: typeof info.name === 'string' ? info.name : 'catatan relay',
      version: typeof info.version === 'string' ? info.version : '1.0.0',
      description: typeof info.description === 'string' ? info.description : '',
      supportedNips,
      authRequired: Boolean(limitation.auth_required),
      restrictedWrites: Boolean(limitation.restricted_writes),
      connectedClients: runtime.connectedClients,
      activeSubscriptions: runtime.activeSubscriptions,
      lastEventAt:
        statsRow?.last_event_at === null || statsRow?.last_event_at === undefined
          ? null
          : Number(statsRow.last_event_at),
    },
    blossom: {
      url: `${url.origin}/blossom`,
      name: env.APP_NAME ? `${env.APP_NAME} blossom` : 'catatan blossom',
      storage: env.MEDIA ? 'r2' : 'd1',
      restricted: true,
      blobs: media.blobs,
      bytes: media.bytes,
      truncated: media.truncated,
      recent: media.recent,
      lastUploadAt: media.lastUploadAt,
      ...(media.storageError ? { storageError: media.storageError } : {}),
    },
    recentEvents: (recentRows.results ?? []).map((row) => ({
      id: row.id,
      pubkey: row.pubkey,
      kind: Number(row.kind) || 0,
      createdAt: (Number(row.created_at) || 0) * 1000,
      preview: row.content.replace(/\s+/g, ' ').trim().slice(0, 140),
    })),
  };
  return json(dashboard);
}

/* ------------------------------ NIP-05 ------------------------------ */

const NIP05_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': '*',
  'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
};

function primaryPubkey(env: Env): string {
  return getAdminPubkeys(env)[0] ?? getSeedPubkey();
}

/** GET/HEAD `/.well-known/nostr.json` (NIP-05), same payload as tigefa.dev. */
function handleNip05(request: Request, env: Env): Response {
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: NIP05_HEADERS });
  }
  const handle = (env.APP_AUTHOR_HANDLE || 'tigefa').toLowerCase();
  const pubkey = primaryPubkey(env);
  const names = [...new Set(['sugeng', handle, '_'])];
  const nameLines = names
    .map((name) => `    ${JSON.stringify(name)}: ${JSON.stringify(pubkey)}`)
    .join(',\n');
  const relayList = PUBLIC_RELAYS.map((relay) => JSON.stringify(relay)).join(', ');
  const body = `{\n  "names": {\n${nameLines}\n  },\n  "relays": {\n    ${JSON.stringify(pubkey)}: [ ${relayList} ]\n  }\n}\n`;
  return new Response(request.method === 'HEAD' ? null : body, {
    status: 200,
    headers: {
      ...NIP05_HEADERS,
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'public, max-age=0, must-revalidate',
    },
  });
}

function formatDateId(timestamp: number): string {
  return new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(timestamp));
}

function sqlString(value: string): string {
  return `'${value.replace(/'/g, "''")}'`;
}

function imetaUrls(event: NostrEvent): string[] {
  const urls: string[] = [];
  for (const tag of event.tags) {
    if (tag[0] !== 'imeta') continue;
    for (const item of tag.slice(1)) {
      if (typeof item === 'string' && item.startsWith('url ')) urls.push(item.slice(4));
    }
  }
  return urls;
}

/** Petakan URL media relatif atau absolut ke key storage dan path file arsip. */
function exportMediaTarget(rawUrl: string): { key: string; relativeFile: string } | null {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl, 'https://export.invalid');
  } catch {
    return null;
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
  const path = parsed.pathname;
  if (path.startsWith('/media/')) {
    let key: string;
    try {
      key = decodeURIComponent(path.slice('/media/'.length));
    } catch {
      return null;
    }
    if (!MEDIA_KEY_RE.test(key)) return null;
    return { key, relativeFile: key.replace(/^notes\//, 'media/') };
  }
  if (path.startsWith('/blossom/')) {
    const segment = path.slice('/blossom/'.length).split('/')[0] ?? '';
    const hash = segment.split('.')[0];
    if (!BLOB_HASH_RE.test(hash)) return null;
    return { key: `blossom/${hash}`, relativeFile: `media/blossom/${hash}` };
  }
  return null;
}

function buildMarkdown(events: NostrEvent[], exportedAt: number): string {
  const lines: string[] = [
    '# Arsip event Nostr catatan',
    '',
    `${events.length} event, diekspor ${formatDateId(exportedAt)} WIB.`,
    '',
    '> Setiap catatan dan balasan adalah event Nostr bertanda tangan. Impor ulang event ini ke relay mana pun.',
    '',
  ];

  const notes = events
    .filter((event) => event.kind === 1)
    .sort((a, b) => a.created_at - b.created_at);

  for (const note of notes) {
    lines.push(`## ${formatDateId(note.created_at * 1000)} WIB`);
    lines.push('');
    lines.push(`\`@${note.pubkey.slice(0, 12)}…\``);
    lines.push('');
    for (const paragraph of note.content.split('\n')) {
      lines.push(paragraph.length ? paragraph : ' ');
      lines.push('');
    }
    for (const url of imetaUrls(note)) {
      lines.push(`![Lampiran catatan](${url})`);
      lines.push('');
    }
    lines.push('---');
    lines.push('');
  }
  return lines.join('\n');
}

/** Bangun ZIP ekspor dari seluruh event Nostr di D1 + media R2 (atau cadangan Preview). */
async function handleExport(env: Env): Promise<Response> {
  const exportedAt = Date.now();
  const result = await env.DB.prepare(
    `SELECT id, pubkey, created_at, kind, tags, content, sig, d_tag
     FROM nostr_events ORDER BY created_at ASC, id ASC`,
  ).all<EventRow>();
  const events = (result.results ?? []).map(rowToEvent);

  const entries: Record<string, Uint8Array> = {};
  const sqlLines: string[] = [
    '-- Pemulihan event Nostr hasil ekspor tigefa.top',
    '-- Jalankan pada database D1 yang sama, lalu unggah media dengan restore-media.sh.',
    'PRAGMA foreign_keys = OFF;',
    '',
  ];

  for (const event of events) {
    sqlLines.push(
      `INSERT OR REPLACE INTO nostr_events (id, pubkey, created_at, kind, tags, content, sig, d_tag, received_at) VALUES (${[
        sqlString(event.id),
        sqlString(event.pubkey),
        String(event.created_at),
        String(event.kind),
        sqlString(JSON.stringify(event.tags)),
        sqlString(event.content),
        sqlString(event.sig),
        sqlString(event.tags.find((tag) => tag[0] === 'd')?.[1] ?? ''),
        String(Date.now()),
      ].join(', ')});`,
    );

    const seenTags = new Set<string>();
    for (const tag of event.tags) {
      const [name, value] = tag;
      if (typeof name !== 'string' || typeof value !== 'string') continue;
      if (!/^[a-zA-Z]$/.test(name) && name !== 'expiration') continue;
      const dedupe = `${name}\u0000${value}`;
      if (seenTags.has(dedupe)) continue;
      seenTags.add(dedupe);
      sqlLines.push(
        `INSERT OR IGNORE INTO nostr_tags (event_id, name, value) VALUES (${[
          sqlString(event.id),
          sqlString(name),
          sqlString(value),
        ].join(', ')});`,
      );
    }

    for (const url of imetaUrls(event)) {
      const target = exportMediaTarget(url);
      if (!target) continue;
      const { key, relativeFile } = target;
      if (entries[relativeFile]) continue;
      let bytes: Uint8Array | null = null;
      if (env.MEDIA) {
        const object = await env.MEDIA.get(key);
        if (object) bytes = new Uint8Array(await object.arrayBuffer());
      }
      if (!bytes) {
        const blob = await env.DB.prepare('SELECT data FROM media_blobs WHERE key = ?')
          .bind(key)
          .first<{ data: string }>();
        if (blob) bytes = base64ToBytes(blob.data);
      }
      if (bytes) entries[relativeFile] = bytes;
    }
  }
  sqlLines.push('', 'PRAGMA foreign_keys = ON;', '');

  const readme = `# catatan — arsip event Nostr

Arsip ini dibuat ${formatDateId(exportedAt)} WIB dari tigefa.top.

## Isi arsip

- \`data/notes.json\` — seluruh event Nostr mentah (kind 0, 1, 7) beserta tanda tangannya.
- \`data/notes.md\` — catatan dan balasan yang enak dibaca manusia.
- \`data/notes.sql\` — perintah SQL pemulihan event ke tabel \`nostr_events\` dan \`nostr_tags\` di D1.
- \`media/\` — berkas gambar asli.
- \`restore-media.sh\` — bantuan unggah media ke R2 lewat Wrangler.

## Melanjutkan di Omarchy (Arch Linux)

1. Unduh juga arsip proyek \`notes.zip\` dari tombol "Unduh proyek" di aplikasi, lalu ekstrak dan jalankan:

   \`\`\`bash
   mkdir -p ~/Projects/tigefa-notes && cd ~/Projects/tigefa-notes
   unzip ~/Downloads/notes.zip
   npm install
   npm run dev
   \`\`\`

2. Untuk memakai kembali event dari arsip ini di database lokal:

   \`\`\`bash
   npx wrangler d1 execute tigefa-notes --local --file=data/notes.sql
   bash restore-media.sh --local
   \`\`\`

3. Semua event juga bisa dikirim ke relay Nostr mana pun lewat WebSocket, karena bentuknya event NIP-01 biasa.
`;

  const restoreScript = `#!/usr/bin/env bash
# Unggah media dari arsip ini ke R2. Contoh: bash restore-media.sh --local
set -euo pipefail
MODE="\${1:---local}"
BUCKET="\${R2_BUCKET:-tigefa-notes-media}"
if [ ! -d "media" ]; then
  echo "Folder media/ tidak ditemukan. Jalankan dari folder hasil ekstrak arsip."
  exit 1
fi
find media -type f | while read -r file; do
  relative="\${file#media/}"
  case "$relative" in
    blossom/*) key="$relative" ;;
    *) key="notes/$relative" ;;
  esac
  echo "→ $key"
  npx wrangler r2 object put "$BUCKET/$key" --file "$file" "$MODE"
done
echo "Selesai. Media diunggah ke bucket $BUCKET."
`;

  entries['README.md'] = strToU8(readme);
  entries['data/notes.json'] = strToU8(
    JSON.stringify(
      {
        exportedAt: new Date(exportedAt).toISOString(),
        profile: profileFromEnv(env),
        events,
      },
      null,
      2,
    ),
  );
  entries['data/notes.md'] = strToU8(buildMarkdown(events, exportedAt));
  entries['data/notes.sql'] = strToU8(sqlLines.join('\n'));
  entries['restore-media.sh'] = strToU8(restoreScript);

  const zipped = zipSync(entries, { level: 0 });
  return new Response(zipped as unknown as BodyInit, {
    headers: {
      'Content-Type': 'application/zip',
      'Content-Disposition': 'attachment; filename="notes.zip"',
      'Cache-Control': 'no-store',
    },
  });
}

async function handleApi(request: Request, env: Env, url: URL): Promise<Response> {
  await ensureDatabase(env);
  const path = url.pathname;
  const method = request.method;

  if (path === '/api/health' && method === 'GET') {
    return json({ ok: true, app: env.APP_NAME || 'catatan', time: new Date().toISOString() });
  }

  if (path === '/api/meta' && method === 'GET') return handleMeta(env, url);
  if (path === '/api/dashboard' && method === 'GET') return handleDashboard(env, url);
  if (path === '/api/rates' && method === 'GET') return handleRates(env, url);
  if (path === '/api/preview' && method === 'GET') return handlePreview(env, request, url);
  if (path === '/api/export' && method === 'GET') return handleExport(env);

  return apiError(404, 'not_found', 'Endpoint tidak ditemukan.');
}

export { NostrRelay } from './relay';

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    try {
      // Relay Nostr: kanonik di /relay (NIP-11 di URI yang sama); /nostr dipertahankan sebagai alias lama.
      if (
        url.pathname === '/relay' ||
        url.pathname.startsWith('/relay/') ||
        url.pathname === '/nostr' ||
        url.pathname.startsWith('/nostr/')
      ) {
        if ((request.headers.get('Upgrade') || '').toLowerCase() === 'websocket') {
          const id = env.NOSTR_RELAY.idFromName('main');
          return env.NOSTR_RELAY.get(id).fetch(request);
        }
        if (request.method === 'OPTIONS') {
          return new Response(null, { status: 204, headers: NIP11_HEADERS });
        }
        if (request.method === 'GET' || request.method === 'HEAD') {
          return withSecurityHeaders(json(relayInfo(env), { headers: NIP11_HEADERS }));
        }
        return withSecurityHeaders(apiError(405, 'method_not_allowed', 'Metode tidak didukung.'));
      }
      // Media server Blossom lokal untuk aplikasi ini (BUD-01/BUD-02/BUD-11/BUD-12).
      if (url.pathname === '/blossom' || url.pathname.startsWith('/blossom/')) {
        return withSecurityHeaders(await handleBlossom(request, env, url));
      }
      if (url.pathname === '/.well-known/nostr.json') {
        return handleNip05(request, env);
      }
      if (url.pathname.startsWith('/api/')) {
        return withSecurityHeaders(await handleApi(request, env, url));
      }
      if (url.pathname.startsWith('/media/')) {
        return withSecurityHeaders(await handleMedia(request, env, url.pathname.slice('/media/'.length)));
      }
      if (STATIC_ASSETS[url.pathname]) {
        return withSecurityHeaders(await env.ASSETS.fetch(request));
      }
      const assetResponse = await env.ASSETS.fetch(request);
      return withSecurityHeaders(assetResponse);
    } catch (error) {
      console.error('Kesalahan Worker:', error instanceof Error ? error.stack : String(error));
      if (url.pathname.startsWith('/api/')) {
        return withSecurityHeaders(
          apiError(500, 'internal_error', 'Terjadi kesalahan di server. Coba lagi sebentar lagi.'),
        );
      }
      return withSecurityHeaders(
        new Response('Terjadi kesalahan saat memuat halaman. Coba muat ulang.', {
          status: 500,
          headers: { 'Content-Type': 'text/plain; charset=utf-8' },
        }),
      );
    }
  },
} satisfies ExportedHandler<Env>;
