/**
 * Lapisan data Nostr untuk browser. Semua catatan, balasan, suka, simpanan,
 * profil, dan pencarian dibaca dari relay lewat WebSocket; semua perubahan
 * ditulis sebagai event Nostr bertanda tangan.
 */
import { schnorr } from '@noble/curves/secp256k1';
import { sha256 } from '@noble/hashes/sha256';
import { bytesToHex } from '@noble/hashes/utils';
import type { FeedResponse, MetaResponse, Note, NoteImage, ThreadResponse, ToggleResponse } from '../shared/types';
import { PUBLIC_RELAYS } from '../shared/relays';
import { parseKind0Content } from '../shared/profile';
import { isExpired, validateEvent, type NostrEvent, type NostrFilter } from '../worker/nostr';
import type { FeedQuery } from './api';
import { noteMatchesFocus, parseFocusTopics } from './focus';
import { encodeNpub } from './nip19';

const SESSION_KEY = 'catatan.nostr.session';
const HEX64 = /^[0-9a-f]{64}$/;
const utf8 = new TextEncoder();

function relayUrl(): string {
  const scheme = window.location.protocol === 'https:' ? 'wss' : 'ws';
  return `${scheme}://${window.location.host}/relay`;
}

interface StoredSession {
  mode: 'nsec' | 'nip07';
  pubkey: string;
  secret: string | null;
}

function readStoredSession(): StoredSession | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw) as { mode?: string; secret?: string; pubkey?: string };
    if (data.mode === 'nsec' && typeof data.secret === 'string' && HEX64.test(data.secret)) {
      const pubkey = bytesToHex(schnorr.getPublicKey(data.secret));
      return { mode: 'nsec', pubkey, secret: data.secret };
    }
    if (data.mode === 'nip07' && typeof data.pubkey === 'string' && HEX64.test(data.pubkey)) {
      return { mode: 'nip07', pubkey: data.pubkey, secret: null };
    }
  } catch {
    // Sesi tidak bisa dibaca.
  }
  return null;
}

export function currentNostrPubkey(): string | null {
  return readStoredSession()?.pubkey ?? null;
}

export function shortNpub(pubkey: string): string {
  try {
    const npub = encodeNpub(pubkey);
    return `${npub.slice(0, 10)}…${npub.slice(-4)}`;
  } catch {
    return `${pubkey.slice(0, 8)}…`;
  }
}

/** Ubah filter internal (tags) menjadi bentuk protokol NIP-01 (#e, #p, ...). */
function toWireFilter(filter: NostrFilter): Record<string, unknown> {
  const wire: Record<string, unknown> = {};
  if (filter.ids) wire.ids = filter.ids;
  if (filter.authors) wire.authors = filter.authors;
  if (filter.kinds) wire.kinds = filter.kinds;
  if (filter.since !== undefined) wire.since = filter.since;
  if (filter.until !== undefined) wire.until = filter.until;
  if (filter.limit !== undefined) wire.limit = filter.limit;
  if (filter.search) wire.search = filter.search;
  for (const [name, values] of Object.entries(filter.tags ?? {})) wire[`#${name}`] = values;
  return wire;
}

interface RelayQueryOptions {
  timeoutMs?: number;
  verifyEvents?: boolean;
  /** Relay publik boleh timeout setelah mengirim sebagian EVENT; pakai hasil yang sudah masuk. */
  resolveOnTimeout?: boolean;
}

/** Baca event dari relay lewat REQ lalu tunggu EOSE. */
function queryRelayAt(
  url: string,
  filters: NostrFilter[],
  signal?: AbortSignal,
  options: RelayQueryOptions = {},
): Promise<NostrEvent[]> {
  const { timeoutMs = 10000, verifyEvents = false, resolveOnTimeout = false } = options;
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Aborted', 'AbortError'));
      return;
    }
    let ws: WebSocket;
    try {
      ws = new WebSocket(url);
    } catch {
      reject(new Error('Browser tidak mendukung WebSocket.'));
      return;
    }
    const subId = `q${Math.random().toString(36).slice(2, 10)}`;
    const events: NostrEvent[] = [];
    let settled = false;

    const onAbort = () => finish(new DOMException('Aborted', 'AbortError'));
    const timer = window.setTimeout(() => {
      if (resolveOnTimeout) finish();
      else finish(new Error('Waktu habis saat membaca relay Nostr.'));
    }, timeoutMs);

    function finish(error?: unknown) {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
      try {
        ws.close();
      } catch {
        // Sudah tertutup.
      }
      if (error) reject(error);
      else resolve(events);
    }

    signal?.addEventListener('abort', onAbort);
    ws.addEventListener('open', () =>
      ws.send(JSON.stringify(['REQ', subId, ...filters.map((filter) => toWireFilter(filter))])),
    );
    ws.addEventListener('error', () => {
      if (resolveOnTimeout) finish();
      else finish(new Error('Tidak bisa terhubung ke relay Nostr.'));
    });
    ws.addEventListener('close', () => {
      if (!settled) resolve(events);
    });
    ws.addEventListener('message', (messageEvent) => {
      let data: unknown;
      try {
        data = JSON.parse(String(messageEvent.data));
      } catch {
        return;
      }
      if (!Array.isArray(data)) return;
      if (data[0] === 'EVENT' && data[1] === subId && data[2] && typeof data[2] === 'object') {
        const event = data[2] as NostrEvent;
        if (!Array.isArray(event.tags) || isExpired(event)) return;
        if (verifyEvents) {
          const result = validateEvent(event);
          if (result.ok) events.push(result.event);
        } else {
          events.push(event);
        }
      } else if (data[0] === 'EOSE' && data[1] === subId) {
        finish();
      } else if (data[0] === 'CLOSED' && data[1] === subId) {
        if (resolveOnTimeout) finish();
        else finish(new Error(typeof data[2] === 'string' ? data[2] : 'Relay menolak kueri.'));
      }
    });
  });
}

export function queryRelay(filters: NostrFilter[], signal?: AbortSignal): Promise<NostrEvent[]> {
  return queryRelayAt(relayUrl(), filters, signal);
}

function chunk<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) chunks.push(items.slice(i, i + size));
  return chunks;
}

async function queryByTag(
  kind: number,
  tagName: string,
  ids: string[],
  extra: Partial<NostrFilter> = {},
  signal?: AbortSignal,
): Promise<NostrEvent[]> {
  if (ids.length === 0) return [];
  const groups = await Promise.all(
    chunk(ids, 50).map((values) =>
      queryRelay([{ kinds: [kind], ...extra, tags: { [tagName]: values }, limit: 500 }], signal).catch(
        () => [] as NostrEvent[],
      ),
    ),
  );
  return groups.flat();
}

async function queryAuthors(kind: number, authors: string[], signal?: AbortSignal): Promise<NostrEvent[]> {
  if (authors.length === 0) return [];
  const groups = await Promise.all(
    chunk(authors, 50).map((values) =>
      queryRelay([{ kinds: [kind], authors: values, limit: 500 }], signal).catch(() => [] as NostrEvent[]),
    ),
  );
  return groups.flat();
}

const PROFILE_CACHE_TTL_MS = 5 * 60_000;
const PROFILE_CACHE_MISS_TTL_MS = 30_000;

interface CachedProfile {
  event: NostrEvent | null;
  fetchedAt: number;
}

/** Cache kind 0 per pubkey agar linimasa tidak membuka WebSocket publik berulang kali. */
const globalProfileCache = new Map<string, CachedProfile>();

function newestProfileEvent(events: NostrEvent[]): NostrEvent | null {
  let newest: NostrEvent | null = null;
  for (const event of events) {
    if (event.kind !== 0) continue;
    if (
      !newest ||
      event.created_at > newest.created_at ||
      (event.created_at === newest.created_at && event.id < newest.id)
    ) {
      newest = event;
    }
  }
  return newest;
}

function rememberProfileEvents(authors: string[], events: NostrEvent[]): NostrEvent[] {
  const wanted = new Set(authors);
  const latest = new Map<string, NostrEvent>();
  for (const event of events) {
    if (event.kind !== 0 || !wanted.has(event.pubkey)) continue;
    const current = latest.get(event.pubkey);
    if (
      !current ||
      event.created_at > current.created_at ||
      (event.created_at === current.created_at && event.id < current.id)
    ) {
      latest.set(event.pubkey, event);
    }
  }
  const fetchedAt = Date.now();
  for (const author of authors) {
    globalProfileCache.set(author, { event: latest.get(author) ?? null, fetchedAt });
  }
  return [...latest.values()];
}

/** Query seluruh relay publik; kegagalan satu relay tidak menggagalkan relay lain. */
async function queryGlobalRelay(
  filters: NostrFilter[],
  signal?: AbortSignal,
  timeoutMs = 2500,
): Promise<NostrEvent[]> {
  const groups = await Promise.all(
    PUBLIC_RELAYS.map((url) =>
      queryRelayAt(url, filters, signal, {
        timeoutMs,
        verifyEvents: true,
        resolveOnTimeout: true,
      }).catch(() => [] as NostrEvent[]),
    ),
  );
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
  return groups.flat();
}

async function queryGlobalProfiles(
  authors: string[],
  signal?: AbortSignal,
  forceRefresh = false,
): Promise<NostrEvent[]> {
  if (authors.length === 0) return [];
  const now = Date.now();
  const missing: string[] = [];
  const cached: NostrEvent[] = [];
  for (const author of authors) {
    const hit = globalProfileCache.get(author);
    const ttl = hit?.event ? PROFILE_CACHE_TTL_MS : PROFILE_CACHE_MISS_TTL_MS;
    if (!forceRefresh && hit && now - hit.fetchedAt < ttl) {
      if (hit.event) cached.push(hit.event);
    } else {
      missing.push(author);
    }
  }
  if (missing.length > 0) {
    const events = await queryGlobalRelay([{ kinds: [0], authors: missing, limit: 500 }], signal);
    cached.push(...rememberProfileEvents(missing, events));
  }
  return cached;
}

/** Ambil metadata kind 0 dari relay publik; field yang tidak ada tidak menimpa fallback. */
export async function fetchGlobalProfileNostr(
  pubkey: string,
  signal?: AbortSignal,
): Promise<Partial<MetaResponse['profile']> | null> {
  const events = await queryGlobalProfiles([pubkey], signal);
  const event = newestProfileEvent(events.filter((item) => item.pubkey === pubkey));
  if (!event) return null;
  const parsed = parseKind0Content(event.content);
  if (!parsed) return null;

  const patch: Partial<MetaResponse['profile']> = {};
  if (parsed.name) patch.name = parsed.name;
  if (parsed.handle) patch.handle = parsed.handle;
  if (parsed.bio) patch.bio = parsed.bio;
  if (parsed.location) patch.location = parsed.location;
  if (parsed.focus) patch.focus = parsed.focus;
  if (parsed.nip05) patch.nip05 = parsed.nip05;
  if (parsed.picture) patch.picture = parsed.picture;
  if (parsed.banner) patch.banner = parsed.banner;
  if (parsed.website) patch.website = parsed.website;
  return Object.keys(patch).length > 0 ? patch : null;
}

async function queryByIds(kind: number, ids: string[], signal?: AbortSignal): Promise<NostrEvent[]> {
  if (ids.length === 0) return [];
  const groups = await Promise.all(
    chunk(ids, 50).map((values) =>
      queryRelay([{ kinds: [kind], ids: values, limit: 500 }], signal).catch(() => [] as NostrEvent[]),
    ),
  );
  return groups.flat();
}

function signStored(
  secret: string,
  draft: { kind: number; created_at: number; tags: string[][]; content: string },
): NostrEvent {
  const pubkey = bytesToHex(schnorr.getPublicKey(secret));
  const serialized = JSON.stringify([0, pubkey, draft.created_at, draft.kind, draft.tags, draft.content]);
  const id = bytesToHex(sha256(utf8.encode(serialized)));
  const sig = bytesToHex(schnorr.sign(id, secret));
  return { id, pubkey, ...draft, sig };
}

type ExtensionSigner = { signEvent(event: unknown): Promise<NostrEvent> };

/** Tanda tangani dan kirim event ke relay lokal dengan AUTH NIP-42. */
async function publishStored(draft: {
  kind: number;
  tags: string[][];
  content: string;
  created_at?: number;
}): Promise<NostrEvent> {
  const session = readStoredSession();
  if (!session) throw new Error('Belum masuk Nostr.');
  const created_at = draft.created_at ?? Math.floor(Date.now() / 1000);
  const fullDraft = { kind: draft.kind, created_at, tags: draft.tags, content: draft.content };

  const sign = async (input: typeof fullDraft): Promise<NostrEvent> => {
    if (session.mode === 'nsec' && session.secret) return signStored(session.secret, input);
    const ext = (window as unknown as { nostr?: ExtensionSigner }).nostr;
    if (!ext) throw new Error('Ekstensi Nostr tidak ditemukan.');
    return await ext.signEvent(input);
  };

  const signed = await sign(fullDraft);
  const url = relayUrl();

  await new Promise<void>((resolve, reject) => {
    const ws = new WebSocket(url);
    let authId = '';
    let settled = false;
    const finish = (error?: string) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      try {
        ws.close();
      } catch {
        // Sudah tertutup.
      }
      if (error) reject(new Error(error));
      else resolve();
    };
    const timer = window.setTimeout(() => finish('Waktu habis saat menghubungi relay.'), 10000);
    ws.addEventListener('error', () => finish('Tidak bisa terhubung ke relay Nostr.'));
    ws.addEventListener('message', (messageEvent) => {
      let data: unknown;
      try {
        data = JSON.parse(String(messageEvent.data));
      } catch {
        return;
      }
      if (!Array.isArray(data)) return;
      if (data[0] === 'AUTH' && typeof data[1] === 'string') {
        const authDraft = {
          kind: 22242,
          created_at: Math.floor(Date.now() / 1000),
          tags: [
            ['relay', url],
            ['challenge', data[1]],
          ],
          content: '',
        };
        void sign(authDraft)
          .then((auth) => {
            authId = auth.id;
            ws.send(JSON.stringify(['AUTH', auth]));
          })
          .catch(() => finish('Gagal menandatangani permintaan AUTH.'));
        return;
      }
      if (data[0] === 'OK' && typeof data[1] === 'string') {
        const accepted = data[2] === true;
        const message = typeof data[3] === 'string' ? data[3] : '';
        if (authId && data[1] === authId) {
          if (!accepted) finish(message || 'Relay menolak AUTH.');
          else ws.send(JSON.stringify(['EVENT', signed]));
          return;
        }
        if (data[1] === signed.id) finish(accepted ? undefined : message || 'Relay menolak event.');
      }
    });
  });

  return signed;
}

/* ------------------------------ Pemetaan event ------------------------------ */

function eventETags(event: NostrEvent): string[][] {
  return event.tags.filter((tag) => tag[0] === 'e' && typeof tag[1] === 'string');
}

export function parentIdOf(event: NostrEvent): string | null {
  const tags = eventETags(event);
  if (tags.length === 0) return null;
  const reply = tags.find((tag) => tag[3] === 'reply');
  if (reply) return reply[1];
  const root = tags.find((tag) => tag[3] === 'root');
  if (root) return root[1];
  // Skema posisional lama: tag e terakhir adalah target balasan.
  return tags[tags.length - 1][1];
}

export function rootIdOf(event: NostrEvent): string | null {
  const tags = eventETags(event);
  if (tags.length === 0) return null;
  const root = tags.find((tag) => tag[3] === 'root');
  if (root) return root[1];
  // Satu tag e: event ini membalas event tersebut (sekaligus akar utasnya).
  return tags[0][1];
}

export function imagesOf(event: NostrEvent): NoteImage[] {
  const images: NoteImage[] = [];
  for (const tag of event.tags) {
    if (tag[0] !== 'imeta') continue;
    let url = '';
    let mime = '';
    let size = 0;
    for (const item of tag.slice(1)) {
      if (typeof item !== 'string') continue;
      if (item.startsWith('url ')) url = item.slice(4);
      else if (item.startsWith('m ')) mime = item.slice(2);
      else if (item.startsWith('size ')) size = Number.parseInt(item.slice(5), 10) || 0;
    }
    if (url) images.push({ id: `${event.id}-${images.length}`, url, mime, size });
  }
  return images;
}

interface ProfileInfo {
  name: string;
  handle: string;
  picture?: string;
}

function parseProfile(event: NostrEvent | undefined, pubkey: string): ProfileInfo {
  if (event) {
    const parsed = parseKind0Content(event.content);
    if (parsed?.name) {
      return {
        name: parsed.name,
        handle: parsed.handle || shortNpub(pubkey),
        ...(parsed.picture ? { picture: parsed.picture } : {}),
      };
    }
  }
  return { name: 'Anonim', handle: shortNpub(pubkey) };
}

function isLikeReaction(event: NostrEvent): boolean {
  const content = event.content.trim();
  return content === '+' || content === '';
}

async function enrichEvents(events: NostrEvent[], me: string | null, signal?: AbortSignal): Promise<Note[]> {
  if (events.length === 0) return [];
  const ids = [...new Set(events.map((event) => event.id))];
  const authors = [...new Set(events.map((event) => event.pubkey))];

  const [localProfiles, globalProfiles, reactions, replies, myReactions, bookmarkLists, myBookmarks] = await Promise.all([
    queryAuthors(0, authors, signal),
    queryGlobalProfiles(authors, signal).catch(() => [] as NostrEvent[]),
    queryByTag(7, 'e', ids, {}, signal),
    queryByTag(1, 'e', ids, {}, signal),
    me ? queryByTag(7, 'e', ids, { authors: [me] }, signal) : Promise.resolve([] as NostrEvent[]),
    queryByTag(10003, 'e', ids, {}, signal),
    me
      ? queryRelay([{ kinds: [10003], authors: [me], limit: 1 }], signal).catch(() => [] as NostrEvent[])
      : Promise.resolve([] as NostrEvent[]),
  ]);

  const idSet = new Set(ids);

  const localProfileByPubkey = new Map<string, NostrEvent>();
  for (const profile of localProfiles) {
    const current = localProfileByPubkey.get(profile.pubkey);
    if (!current || profile.created_at > current.created_at) localProfileByPubkey.set(profile.pubkey, profile);
  }
  const globalProfileByPubkey = new Map<string, NostrEvent>();
  for (const profile of globalProfiles) {
    const current = globalProfileByPubkey.get(profile.pubkey);
    if (
      !current ||
      profile.created_at > current.created_at ||
      (profile.created_at === current.created_at && profile.id < current.id)
    ) {
      globalProfileByPubkey.set(profile.pubkey, profile);
    }
  }

  const likeCounts = new Map<string, number>();
  for (const reaction of reactions) {
    if (!isLikeReaction(reaction)) continue;
    const targets = new Set(eventETags(reaction).map((tag) => tag[1]).filter((id) => idSet.has(id)));
    for (const target of targets) likeCounts.set(target, (likeCounts.get(target) ?? 0) + 1);
  }

  const liked = new Set<string>();
  for (const reaction of myReactions) {
    if (!isLikeReaction(reaction)) continue;
    for (const tag of eventETags(reaction)) {
      if (idSet.has(tag[1])) liked.add(tag[1]);
    }
  }

  const replyCounts = new Map<string, number>();
  for (const reply of replies) {
    const parentId = parentIdOf(reply);
    if (parentId && idSet.has(parentId)) replyCounts.set(parentId, (replyCounts.get(parentId) ?? 0) + 1);
  }

  const bookmarkCounts = new Map<string, number>();
  for (const list of bookmarkLists) {
    const targets = new Set(eventETags(list).map((tag) => tag[1]).filter((id) => idSet.has(id)));
    for (const target of targets) bookmarkCounts.set(target, (bookmarkCounts.get(target) ?? 0) + 1);
  }

  const bookmarked = new Set<string>();
  for (const tag of eventETags(myBookmarks[0] ?? ({ tags: [] } as unknown as NostrEvent))) {
    if (idSet.has(tag[1])) bookmarked.add(tag[1]);
  }

  return events.map((event) => {
    const profileEvent = globalProfileByPubkey.get(event.pubkey) ?? localProfileByPubkey.get(event.pubkey);
    const profile = parseProfile(profileEvent, event.pubkey);
    return {
      id: event.id,
      body: event.content,
      parentId: parentIdOf(event),
      rootId: rootIdOf(event),
      createdAt: event.created_at * 1000,
      updatedAt: event.created_at * 1000,
      likeCount: likeCounts.get(event.id) ?? 0,
      replyCount: replyCounts.get(event.id) ?? 0,
      bookmarkCount: bookmarkCounts.get(event.id) ?? 0,
      liked: liked.has(event.id),
      bookmarked: bookmarked.has(event.id),
      images: imagesOf(event),
      author: { ...profile, pubkey: event.pubkey },
    };
  });
}

function byCreatedDesc(a: NostrEvent, b: NostrEvent): number {
  return b.created_at - a.created_at || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}

/* --------------------------------- Feed --------------------------------- */

export async function fetchFeedNostr(query: FeedQuery, signal?: AbortSignal): Promise<FeedResponse> {
  const me = currentNostrPubkey();
  const limit = query.limit ?? 20;
  const offset = query.offset ?? 0;
  const q = (query.q ?? '').trim().toLowerCase();
  const tag = (query.tag ?? '').trim().replace(/^#/, '').toLowerCase();
  const focusTopics = parseFocusTopics(query.focus);
  const hasTextFilter = Boolean(q) || focusTopics.length > 0;

  let events: NostrEvent[];

  if (query.view === 'saved') {
    if (!me) return { notes: [], nextOffset: null };
    const lists = await queryRelay([{ kinds: [10003], authors: [me], limit: 1 }], signal);
    const ids = [...new Set(eventETags(lists[0] ?? ({ tags: [] } as unknown as NostrEvent)).map((item) => item[1]))];
    events = await queryByIds(1, ids, signal);
  } else {
    // Dorong filter ke relay (NIP-01 #t/#p dan NIP-50 search); saring ulang lokal untuk sisa aturan.
    const relayFilter: NostrFilter = { kinds: [1], limit: 200 };
    if (q) relayFilter.search = q;
    if (tag) relayFilter.tags = { t: [tag] };
    if (query.authors && query.authors.length > 0) relayFilter.authors = query.authors;
    events = await queryRelay([relayFilter], signal);
  }

  let filtered = events;

  if (query.view !== 'saved') {
    if (query.view === 'replies') {
      filtered = filtered.filter((event) => parentIdOf(event) !== null);
    } else if (!hasTextFilter) {
      filtered = filtered.filter((event) => parentIdOf(event) === null);
    }
  }
  if (q) {
    const terms = q.split(/\s+/).filter(Boolean);
    filtered = filtered.filter((event) => {
      const content = event.content.toLowerCase();
      return terms.every((term) => content.includes(term));
    });
  }
  if (focusTopics.length > 0) {
    filtered = filtered.filter((event) => noteMatchesFocus(event.content, event.tags, focusTopics));
  }
  if (tag) {
    filtered = filtered.filter((event) =>
      event.tags.some((item) => item[0] === 't' && typeof item[1] === 'string' && item[1].toLowerCase() === tag),
    );
  }
  if (query.view === 'media') filtered = filtered.filter((event) => imagesOf(event).length > 0);
  if (query.authors && query.authors.length > 0) {
    const allowed = new Set(query.authors);
    filtered = filtered.filter((event) => allowed.has(event.pubkey));
  }

  if (query.sort === 'popular') {
    const candidates = [...filtered].sort(byCreatedDesc).slice(0, 150);
    const enriched = await enrichEvents(candidates, me, signal);
    enriched.sort(
      (a, b) =>
        b.likeCount * 3 + b.replyCount * 2 - (a.likeCount * 3 + a.replyCount * 2) ||
        b.createdAt - a.createdAt,
    );
    const notes = enriched.slice(offset, offset + limit);
    return { notes, nextOffset: offset + limit < enriched.length ? offset + limit : null };
  }

  filtered.sort(byCreatedDesc);
  const pageEvents = filtered.slice(offset, offset + limit);
  const notes = await enrichEvents(pageEvents, me, signal);
  return { notes, nextOffset: offset + limit < filtered.length ? offset + limit : null };
}

/* --------------------------------- Utas --------------------------------- */

export async function fetchThreadNostr(id: string, signal?: AbortSignal): Promise<ThreadResponse> {
  const me = currentNostrPubkey();
  const [noteEvent] = await queryRelay([{ kinds: [1], ids: [id], limit: 1 }], signal);
  if (!noteEvent) throw new Error('Catatan tidak ditemukan.');

  const ancestorsEvents: NostrEvent[] = [];
  let parentId = parentIdOf(noteEvent);
  for (let depth = 0; parentId && depth < 12; depth += 1) {
    const [parent] = await queryRelay([{ ids: [parentId], limit: 1 }], signal);
    if (!parent) break;
    ancestorsEvents.unshift(parent);
    parentId = parentIdOf(parent);
  }

  const replyEvents = await queryRelay([{ kinds: [1], tags: { e: [noteEvent.id] }, limit: 100 }], signal);
  const directReplies = replyEvents
    .filter((event) => event.id !== noteEvent.id && parentIdOf(event) === noteEvent.id)
    .sort((a, b) => a.created_at - b.created_at || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

  const allEvents = [...ancestorsEvents, noteEvent, ...directReplies];
  const notes = await enrichEvents(allEvents, me, signal);
  const ancestorCount = ancestorsEvents.length;

  return {
    note: notes[ancestorCount],
    ancestors: notes.slice(0, ancestorCount),
    replies: notes.slice(ancestorCount + 1),
  };
}

/* ------------------------------ Suka & simpan ------------------------------ */

export async function toggleNostr(id: string, action: 'like' | 'bookmark'): Promise<ToggleResponse> {
  const me = currentNostrPubkey();
  if (!me) throw new Error('Masuk Nostr dulu untuk menyukai atau menyimpan catatan.');

  if (action === 'like') {
    const mine = await queryRelay([{ kinds: [7], authors: [me], tags: { e: [id] }, limit: 50 }]);
    const existing = mine.find(isLikeReaction);
    if (existing) {
      // NIP-09: hapus reaksi sendiri dengan permintaan hapus.
      await publishStored({ kind: 5, tags: [['e', existing.id], ['k', '7']], content: '' });
    } else {
      const [note] = await queryRelay([{ kinds: [1], ids: [id], limit: 1 }]);
      const tags: string[][] = [
        ['e', id],
        ['k', '1'],
      ];
      if (note) tags.push(['p', note.pubkey]);
      await publishStored({ kind: 7, tags, content: '+' });
    }
    const reactions = await queryRelay([{ kinds: [7], tags: { e: [id] }, limit: 500 }]);
    const count = reactions.filter(isLikeReaction).length;
    return { active: !existing, count };
  }

  // NIP-51: daftar simpanan kind 10003 (replaceable).
  const [current] = await queryRelay([{ kinds: [10003], authors: [me], limit: 1 }]);
  const currentTags = eventETags(current ?? ({ tags: [] } as unknown as NostrEvent));
  const wasBookmarked = currentTags.some((tag) => tag[1] === id);
  const nextIds = wasBookmarked
    ? currentTags.map((tag) => tag[1]).filter((value) => value !== id)
    : [...currentTags.map((tag) => tag[1]), id];
  const nextCreatedAt = Math.max(Math.floor(Date.now() / 1000), (current?.created_at ?? 0) + 1);

  await publishStored({
    kind: 10003,
    created_at: nextCreatedAt,
    tags: nextIds.map((value) => ['e', value]),
    content: '',
  });

  const lists = await queryRelay([{ kinds: [10003], tags: { e: [id] }, limit: 500 }]);
  return { active: !wasBookmarked, count: new Set(lists.map((list) => list.pubkey)).size };
}
