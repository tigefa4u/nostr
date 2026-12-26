/**
 * Relay Nostr di Cloudflare Durable Object.
 * Mendukung NIP-01 (event, REQ/CLOSE/EOSE), NIP-09 (hapus event),
 * NIP-10 (tag e/p/q), NIP-25 (kind 7), NIP-40 (expiration), NIP-42 (AUTH),
 * NIP-45 (COUNT), NIP-50 (search), dan NIP-70 (protected event).
 */
import { SCHEMA_STATEMENTS } from './schema';
import type { Env } from './index';
import { isAdminPubkey } from './admins';
import {
  DEFAULT_LIMIT,
  MAX_LIMIT,
  MAX_MESSAGE_LENGTH,
  MAX_SUBS_PER_CONNECTION,
  getDTag,
  isAddressableKind,
  isEphemeralKind,
  isExpired,
  isProtectedEvent,
  isReplaceableKind,
  matchesFilter,
  parseClientMessage,
  searchTerms,
  validateEvent,
  type NostrEvent,
  type NostrFilter,
} from './nostr';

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

interface SqlParts {
  where: string;
  params: unknown[];
}

type Subscriptions = Record<string, NostrFilter[]>;

interface AcceptResult {
  ok: boolean;
  message: string;
  broadcast: boolean;
}

const INDEXED_TAG = /^[a-zA-Z]$/;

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

/** Bangun klausa WHERE untuk satu filter. Null berarti filter tidak bisa cocok. */
function buildFilterSql(filter: NostrFilter, nowSeconds: number): SqlParts | null {
  const clauses: string[] = [];
  const params: unknown[] = [];

  // NIP-40: buang event kedaluwarsa.
  clauses.push(`NOT EXISTS (
    SELECT 1 FROM nostr_tags x
    WHERE x.event_id = e.id AND x.name = 'expiration' AND CAST(x.value AS INTEGER) <= ?
  )`);
  params.push(nowSeconds);

  const addList = (column: string, values: unknown[]) => {
    clauses.push(`${column} IN (${values.map(() => '?').join(',')})`);
    params.push(...values);
  };

  if (filter.ids) {
    if (filter.ids.length === 0) return null;
    addList('e.id', filter.ids);
  }
  if (filter.authors) {
    if (filter.authors.length === 0) return null;
    addList('e.pubkey', filter.authors);
  }
  if (filter.kinds) {
    if (filter.kinds.length === 0) return null;
    addList('e.kind', filter.kinds);
  }
  if (filter.since !== undefined) {
    clauses.push('e.created_at >= ?');
    params.push(filter.since);
  }
  if (filter.until !== undefined) {
    clauses.push('e.created_at <= ?');
    params.push(filter.until);
  }
  if (filter.search) {
    for (const term of searchTerms(filter.search.toLowerCase())) {
      clauses.push(`e.content LIKE ? ESCAPE '\\'`);
      params.push(`%${term.replace(/[\\%_]/g, '\\$&')}%`);
    }
  }
  for (const [name, values] of Object.entries(filter.tags ?? {})) {
    if (values.length === 0) return null;
    clauses.push(
      `EXISTS (SELECT 1 FROM nostr_tags t WHERE t.event_id = e.id AND t.name = ? AND t.value IN (${values
        .map(() => '?')
        .join(',')}))`,
    );
    params.push(name, ...values);
  }

  return { where: clauses.length ? clauses.join(' AND ') : '1=1', params };
}

async function queryFilter(env: Env, filter: NostrFilter, nowSeconds: number): Promise<NostrEvent[]> {
  const parts = buildFilterSql(filter, nowSeconds);
  if (!parts) return [];
  const limit = Math.min(filter.limit ?? DEFAULT_LIMIT, MAX_LIMIT);
  if (limit <= 0) return [];
  const result = await env.DB.prepare(
    `SELECT e.id, e.pubkey, e.created_at, e.kind, e.tags, e.content, e.sig, e.d_tag
     FROM nostr_events e
     WHERE ${parts.where}
     ORDER BY e.created_at DESC, e.id ASC
     LIMIT ?`,
  )
    .bind(...parts.params, limit)
    .all<EventRow>();
  return (result.results ?? []).map(rowToEvent);
}

async function countFilters(env: Env, filters: NostrFilter[], nowSeconds: number): Promise<number> {
  const branches: string[] = [];
  const params: unknown[] = [];
  for (const filter of filters) {
    const parts = buildFilterSql(filter, nowSeconds);
    if (!parts) continue;
    branches.push(`(${parts.where})`);
    params.push(...parts.params);
  }
  if (branches.length === 0) return 0;
  const row = await env.DB.prepare(
    `SELECT COUNT(*) AS count FROM nostr_events e WHERE ${branches.join(' OR ')}`,
  )
    .bind(...params)
    .first<{ count: number }>();
  return Number(row?.count) || 0;
}

async function deleteEventById(env: Env, id: string): Promise<void> {
  await env.DB.batch([
    env.DB.prepare('DELETE FROM nostr_tags WHERE event_id = ?').bind(id),
    env.DB.prepare('DELETE FROM nostr_events WHERE id = ?').bind(id),
  ]);
}

async function storeEvent(env: Env, event: NostrEvent): Promise<void> {
  const statements: D1PreparedStatement[] = [
    env.DB.prepare(
      `INSERT OR REPLACE INTO nostr_events
       (id, pubkey, created_at, kind, tags, content, sig, d_tag, received_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).bind(
      event.id,
      event.pubkey,
      event.created_at,
      event.kind,
      JSON.stringify(event.tags),
      event.content,
      event.sig,
      getDTag(event.tags),
      Date.now(),
    ),
  ];

  const seen = new Set<string>();
  for (const tag of event.tags) {
    const name = tag[0];
    const value = tag[1];
    if (typeof name !== 'string' || typeof value !== 'string') continue;
    if (!INDEXED_TAG.test(name) && name !== 'expiration') continue;
    const key = `${name}\u0000${value}`;
    if (seen.has(key)) continue;
    seen.add(key);
    statements.push(
      env.DB.prepare('INSERT OR IGNORE INTO nostr_tags (event_id, name, value) VALUES (?, ?, ?)').bind(
        event.id,
        name,
        value,
      ),
    );
  }

  await env.DB.batch(statements);
}

/** NIP-09: hapus event milik pubkey yang sama. */
async function applyDeletion(env: Env, deletion: NostrEvent): Promise<void> {
  for (const tag of deletion.tags) {
    if (tag[0] === 'e' && tag[1]) {
      const target = await env.DB.prepare(
        'SELECT id, pubkey, created_at, kind FROM nostr_events WHERE id = ?',
      )
        .bind(tag[1])
        .first<{ id: string; pubkey: string; created_at: number; kind: number }>();
      if (!target) continue;
      if (target.pubkey !== deletion.pubkey) continue;
      if (Number(target.kind) === 5) continue; // Menghapus permintaan hapus tidak berpengaruh.
      if (Number(target.created_at) > deletion.created_at) continue;
      await deleteEventById(env, target.id);
    } else if (tag[0] === 'a' && tag[1]) {
      const first = tag[1].indexOf(':');
      const second = first >= 0 ? tag[1].indexOf(':', first + 1) : -1;
      if (first < 0 || second < 0) continue;
      const kind = Number.parseInt(tag[1].slice(0, first), 10);
      const pubkey = tag[1].slice(first + 1, second);
      const dTag = tag[1].slice(second + 1);
      if (!Number.isInteger(kind)) continue;
      if (pubkey !== deletion.pubkey) continue;
      if (isAddressableKind(kind)) {
        await env.DB.batch([
          env.DB.prepare(
            `DELETE FROM nostr_tags WHERE event_id IN (
               SELECT id FROM nostr_events
               WHERE pubkey = ? AND kind = ? AND d_tag = ? AND created_at <= ?
             )`,
          ).bind(pubkey, kind, dTag, deletion.created_at),
          env.DB.prepare(
            'DELETE FROM nostr_events WHERE pubkey = ? AND kind = ? AND d_tag = ? AND created_at <= ?',
          ).bind(pubkey, kind, dTag, deletion.created_at),
        ]);
      } else if (isReplaceableKind(kind)) {
        await env.DB.batch([
          env.DB.prepare(
            `DELETE FROM nostr_tags WHERE event_id IN (
               SELECT id FROM nostr_events
               WHERE pubkey = ? AND kind = ? AND created_at <= ?
             )`,
          ).bind(pubkey, kind, deletion.created_at),
          env.DB.prepare(
            'DELETE FROM nostr_events WHERE pubkey = ? AND kind = ? AND created_at <= ?',
          ).bind(pubkey, kind, deletion.created_at),
        ]);
      }
    }
  }
}

async function processEvent(env: Env, event: NostrEvent): Promise<AcceptResult> {
  // NIP-40: event yang sudah kedaluwarsa tidak boleh disimpan.
  if (isExpired(event)) return { ok: false, message: 'invalid: event has expired', broadcast: false };

  // NIP-70: repost event terproteksi tidak boleh menyematkan event aslinya.
  if (event.kind === 6) {
    try {
      const embedded = JSON.parse(event.content) as { tags?: unknown };
      if (
        embedded &&
        typeof embedded === 'object' &&
        Array.isArray(embedded.tags) &&
        embedded.tags.every(Array.isArray) &&
        embedded.tags.every((tag) => tag.every((item: unknown) => typeof item === 'string')) &&
        isProtectedEvent(embedded.tags as string[][])
      ) {
        return {
          ok: false,
          message: 'blocked: reposts of protected events must not embed the event',
          broadcast: false,
        };
      }
    } catch {
      // Konten repost bukan JSON event: biarkan aturan lain menanganinya.
    }
  }

  const existing = await env.DB.prepare('SELECT id FROM nostr_events WHERE id = ?').bind(event.id).first();
  if (existing) return { ok: true, message: 'duplicate: already have this event', broadcast: false };

  // NIP-42: event AUTH tidak pernah disimpan atau disiarkan.
  if (event.kind === 22242) return { ok: true, message: '', broadcast: false };
  if (isEphemeralKind(event.kind)) return { ok: true, message: '', broadcast: true };

  if (event.kind === 5) {
    await applyDeletion(env, event);
    await storeEvent(env, event);
    return { ok: true, message: '', broadcast: true };
  }

  // Event replaceable dan addressable: simpan hanya versi terbaru.
  if (isReplaceableKind(event.kind) || isAddressableKind(event.kind)) {
    const addressable = isAddressableKind(event.kind);
    const dTag = getDTag(event.tags);
    const previous = addressable
      ? await env.DB.prepare(
          'SELECT id, created_at FROM nostr_events WHERE pubkey = ? AND kind = ? AND d_tag = ?',
        )
          .bind(event.pubkey, event.kind, dTag)
          .all<{ id: string; created_at: number }>()
      : await env.DB.prepare('SELECT id, created_at FROM nostr_events WHERE pubkey = ? AND kind = ?')
          .bind(event.pubkey, event.kind)
          .all<{ id: string; created_at: number }>();

    const rows = previous.results ?? [];
    for (const row of rows) {
      if (row.id === event.id) continue;
      const previousTime = Number(row.created_at);
      if (previousTime > event.created_at || (previousTime === event.created_at && row.id < event.id)) {
        return { ok: true, message: 'duplicate: have a newer event', broadcast: false };
      }
    }
    for (const row of rows) {
      if (row.id !== event.id) await deleteEventById(env, row.id);
    }
  }

  await storeEvent(env, event);
  return { ok: true, message: '', broadcast: true };
}

interface Attachment {
  subs: Subscriptions;
  challenge: string;
  relayUrl: string;
  authedPubkey: string | null;
}

function readAttachment(ws: WebSocket): Attachment {
  try {
    const value = ws.deserializeAttachment() as Partial<Attachment> | null;
    if (value && typeof value === 'object') {
      return {
        subs: value.subs && typeof value.subs === 'object' ? value.subs : {},
        challenge: typeof value.challenge === 'string' ? value.challenge : '',
        relayUrl: typeof value.relayUrl === 'string' ? value.relayUrl : '',
        authedPubkey: typeof value.authedPubkey === 'string' ? value.authedPubkey : null,
      };
    }
  } catch {
    // Lampiran belum ada.
  }
  return { subs: {}, challenge: '', relayUrl: '', authedPubkey: null };
}

function writeAttachment(ws: WebSocket, attachment: Attachment): void {
  try {
    ws.serializeAttachment(attachment);
  } catch {
    // Lanjutkan tanpa lampiran bila gagal.
  }
}

function randomChallenge(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes)
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

/** Cocokkan URL relay tanpa peduli skema dan garis miring akhir. */
function relayUrlMatches(given: string, expected: string): boolean {
  const normalize = (value: string): string => {
    try {
      const url = new URL(value);
      if (url.protocol !== 'ws:' && url.protocol !== 'wss:' && url.protocol !== 'http:' && url.protocol !== 'https:') {
        return '';
      }
      return `${url.host.toLowerCase()}${url.pathname.replace(/\/+$/, '')}`;
    } catch {
      return '';
    }
  };
  const a = normalize(given);
  const b = normalize(expected);
  return a !== '' && a === b;
}

export class NostrRelay {
  private ctx: DurableObjectState;
  private env: Env;
  private schemaReady: Promise<void> | null = null;

  constructor(ctx: DurableObjectState, env: Env) {
    this.ctx = ctx;
    this.env = env;
  }

  private ensureSchema(): Promise<void> {
    if (!this.schemaReady) {
      this.schemaReady = this.env.DB.batch(SCHEMA_STATEMENTS.map((statement) => this.env.DB.prepare(statement)))
        .then(() => undefined)
        .catch((error) => {
          this.schemaReady = null;
          throw error;
        });
    }
    return this.schemaReady;
  }

  async fetch(request: Request): Promise<Response> {
    // Hanya dipanggil Worker lewat stub DO; path publik /relay memakai Upgrade.
    const pathname = new URL(request.url).pathname;
    if (pathname === '/__stats') {
      const sockets = this.ctx.getWebSockets();
      let activeSubscriptions = 0;
      for (const ws of sockets) {
        try {
          activeSubscriptions += Object.keys(readAttachment(ws).subs).length;
        } catch {
          // Lampiran rusak tidak boleh menggagalkan monitoring.
        }
      }
      return new Response(JSON.stringify({ connectedClients: sockets.length, activeSubscriptions }), {
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
      });
    }
    if ((request.headers.get('Upgrade') || '').toLowerCase() !== 'websocket') {
      return new Response(JSON.stringify({ error: 'Upgrade Required' }), {
        status: 426,
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
      });
    }
    await this.ensureSchema();
    const pair = new WebSocketPair();
    const client = pair[0];
    const server = pair[1];
    const challenge = randomChallenge();
    writeAttachment(server, {
      subs: {},
      challenge,
      relayUrl: request.url,
      authedPubkey: null,
    });
    this.ctx.acceptWebSocket(server);
    this.send(server, ['AUTH', challenge]);
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    const text = typeof message === 'string' ? message : new TextDecoder().decode(message);
    if (new TextEncoder().encode(text).length > MAX_MESSAGE_LENGTH) {
      this.send(ws, ['NOTICE', 'invalid: message is too large']);
      return;
    }
    const parsed = parseClientMessage(text);

    if (parsed.type === 'INVALID') {
      this.send(ws, ['NOTICE', parsed.message]);
      return;
    }
    if (parsed.type === 'CLOSED') {
      this.send(ws, ['CLOSED', parsed.subId, parsed.message]);
      return;
    }

    if (parsed.type === 'AUTH') {
      this.handleAuth(ws, parsed.event);
      return;
    }

    if (parsed.type === 'EVENT') {
      const result = validateEvent(parsed.event);
      if (!result.ok) {
        this.send(ws, ['OK', result.id, false, result.message]);
        return;
      }
      const attachment = readAttachment(ws);
      if (!attachment.authedPubkey) {
        const message = isProtectedEvent(result.event.tags)
          ? 'auth-required: this event may only be published by its author'
          : 'auth-required: authenticate with AUTH first';
        this.send(ws, ['OK', result.event.id, false, message]);
        return;
      }
      if (attachment.authedPubkey !== result.event.pubkey) {
        this.send(ws, [
          'OK',
          result.event.id,
          false,
          'restricted: event pubkey does not match the authenticated pubkey',
        ]);
        return;
      }
      if (!isAdminPubkey(this.env, result.event.pubkey)) {
        this.send(ws, ['OK', result.event.id, false, 'restricted: only admin pubkeys may publish']);
        return;
      }
      try {
        await this.ensureSchema();
        const outcome = await processEvent(this.env, result.event);
        this.send(ws, ['OK', result.event.id, outcome.ok, outcome.message]);
        if (outcome.ok && outcome.broadcast) this.broadcast(result.event);
      } catch (error) {
        console.error('Nostr: gagal menyimpan event:', error instanceof Error ? error.message : error);
        this.send(ws, ['OK', result.event.id, false, 'error: could not store event']);
      }
      return;
    }

    if (parsed.type === 'CLOSE') {
      const attachment = readAttachment(ws);
      if (parsed.subId in attachment.subs) {
        delete attachment.subs[parsed.subId];
        writeAttachment(ws, attachment);
      }
      return;
    }

    if (parsed.type === 'REQ') {
      await this.handleReq(ws, parsed.subId, parsed.filters);
      return;
    }

    if (parsed.type === 'COUNT') {
      try {
        await this.ensureSchema();
        const count = await countFilters(this.env, parsed.filters, Math.floor(Date.now() / 1000));
        this.send(ws, ['COUNT', parsed.subId, { count }]);
      } catch (error) {
        console.error('Nostr: gagal menghitung event:', error instanceof Error ? error.message : error);
        this.send(ws, ['CLOSED', parsed.subId, 'error: could not count events']);
      }
    }
  }

  webSocketClose(ws: WebSocket): void {
    const attachment = readAttachment(ws);
    attachment.subs = {};
    attachment.authedPubkey = null;
    writeAttachment(ws, attachment);
  }

  webSocketError(ws: WebSocket): void {
    try {
      ws.close(1011, 'internal error');
    } catch {
      // Koneksi sudah tertutup.
    }
  }

  private handleAuth(ws: WebSocket, rawEvent: unknown): void {
    const result = validateEvent(rawEvent);
    if (!result.ok) {
      this.send(ws, ['OK', result.id, false, result.message]);
      return;
    }
    const event = result.event;
    const fail = (message: string) => this.send(ws, ['OK', event.id, false, message]);

    if (event.kind !== 22242) {
      fail('invalid: AUTH event must be kind 22242');
      return;
    }
    if (Math.abs(Math.floor(Date.now() / 1000) - event.created_at) > 600) {
      fail('invalid: AUTH event timestamp is too far from the current time');
      return;
    }
    const attachment = readAttachment(ws);
    const challenge = event.tags.find((tag) => tag[0] === 'challenge')?.[1] ?? '';
    if (!attachment.challenge || challenge !== attachment.challenge) {
      fail('invalid: challenge does not match');
      return;
    }
    const relay = event.tags.find((tag) => tag[0] === 'relay')?.[1] ?? '';
    if (!relayUrlMatches(relay, attachment.relayUrl)) {
      fail('invalid: relay tag does not match this relay');
      return;
    }
    if (!isAdminPubkey(this.env, event.pubkey)) {
      fail('restricted: only admin pubkeys may authenticate');
      return;
    }

    attachment.authedPubkey = event.pubkey;
    writeAttachment(ws, attachment);
    this.send(ws, ['OK', event.id, true, '']);
  }

  private async handleReq(ws: WebSocket, subId: string, filters: NostrFilter[]): Promise<void> {
    const attachment = readAttachment(ws);
    if (!(subId in attachment.subs) && Object.keys(attachment.subs).length >= MAX_SUBS_PER_CONNECTION) {
      this.send(ws, ['CLOSED', subId, 'rate-limited: too many subscriptions on this connection']);
      return;
    }
    attachment.subs[subId] = filters;
    writeAttachment(ws, attachment);

    try {
      await this.ensureSchema();
      const nowSeconds = Math.floor(Date.now() / 1000);
      const merged = new Map<string, NostrEvent>();
      for (const filter of filters) {
        for (const event of await queryFilter(this.env, filter, nowSeconds)) merged.set(event.id, event);
      }
      const events = [...merged.values()].sort(
        (a, b) => b.created_at - a.created_at || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
      );
      for (const event of events) this.send(ws, ['EVENT', subId, event]);
      this.send(ws, ['EOSE', subId]);
    } catch (error) {
      console.error('Nostr: gagal membaca event:', error instanceof Error ? error.message : error);
      this.send(ws, ['CLOSED', subId, 'error: could not query events']);
    }
  }

  private broadcast(event: NostrEvent): void {
    for (const ws of this.ctx.getWebSockets()) {
      const { subs } = readAttachment(ws);
      for (const [subId, filters] of Object.entries(subs)) {
        if (filters.some((filter) => matchesFilter(event, filter))) {
          this.send(ws, ['EVENT', subId, event]);
        }
      }
    }
  }

  private send(ws: WebSocket, payload: unknown[]): void {
    try {
      ws.send(JSON.stringify(payload));
    } catch {
      try {
        ws.close(1011, 'send failed');
      } catch {
        // Koneksi sudah tertutup.
      }
    }
  }
}
