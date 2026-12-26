/**
 * Login Nostr di sisi browser: kunci nsec (disimpan di perangkat ini) atau
 * ekstensi NIP-07 (`window.nostr`). Event ditandatangani lalu dikirim ke relay
 * lokal lewat NIP-42 AUTH.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { schnorr } from '@noble/curves/secp256k1';
import { sha256 } from '@noble/hashes/sha256';
import { bytesToHex } from '@noble/hashes/utils';
import { decodeNip19, encodeNpub, extractNostrMentions } from './nip19';
import { queryRelay } from './nostrData';

export interface SignedNostrEvent {
  id: string;
  pubkey: string;
  created_at: number;
  kind: number;
  tags: string[][];
  content: string;
  sig: string;
}

interface EventDraft {
  created_at: number;
  kind: number;
  tags: string[][];
  content: string;
}

export interface NostrIdentity {
  pubkey: string;
  npub: string;
  mode: 'nsec' | 'nip07';
}

interface WindowNostr {
  getPublicKey(): Promise<string>;
  signEvent(event: EventDraft): Promise<SignedNostrEvent>;
}

declare global {
  interface Window {
    nostr?: WindowNostr;
  }
}

const SESSION_KEY = 'catatan.nostr.session';
const HEX64 = /^[0-9a-f]{64}$/;

let adminPubkeysPromise: Promise<string[] | null> | null = null;

/** Ambil daftar pubkey admin dari /api/meta; null bila gagal dimuat. */
function loadAdminPubkeys(): Promise<string[] | null> {
  if (!adminPubkeysPromise) {
    adminPubkeysPromise = fetch('/api/meta')
      .then((response) => {
        if (!response.ok) throw new Error('meta gagal dimuat');
        return response.json() as Promise<{ adminPubkeys?: unknown }>;
      })
      .then((data) =>
        Array.isArray(data.adminPubkeys)
          ? data.adminPubkeys.filter((value): value is string => typeof value === 'string')
          : null,
      )
      .catch(() => {
        adminPubkeysPromise = null;
        return null;
      });
  }
  return adminPubkeysPromise;
}

async function verifyAdmin(pubkey: string): Promise<string | null> {
  const admins = await loadAdminPubkeys();
  if (!admins) return 'Gagal memeriksa admin relay. Coba lagi.';
  if (!admins.includes(pubkey)) return 'Kunci ini bukan admin relay. Gunakan kunci admin yang terdaftar.';
  return null;
}

/** URL WebSocket relay lokal (satu origin dengan aplikasi). */
export function relayUrl(): string {
  const scheme = window.location.protocol === 'https:' ? 'wss' : 'ws';
  return `${scheme}://${window.location.host}/relay`;
}

function base64UrlEncode(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** Terima nsec bech32 atau kunci rahasia 64 karakter hex. */
function decodeNsec(input: string): string {
  const value = input.trim();
  if (/^[0-9a-fA-F]{64}$/.test(value)) {
    const hex = value.toLowerCase();
    schnorr.getPublicKey(hex);
    return hex;
  }
  const entity = decodeNip19(value);
  if (!entity || entity.type !== 'nsec') throw new Error('Format nsec tidak valid.');
  schnorr.getPublicKey(entity.secret);
  return entity.secret;
}

function signLocal(secret: string, draft: EventDraft): SignedNostrEvent {
  const pubkey = bytesToHex(schnorr.getPublicKey(secret));
  const serialized = JSON.stringify([0, pubkey, draft.created_at, draft.kind, draft.tags, draft.content]);
  const id = bytesToHex(sha256(new TextEncoder().encode(serialized)));
  const sig = bytesToHex(schnorr.sign(id, secret));
  return {
    id,
    pubkey,
    created_at: draft.created_at,
    kind: draft.kind,
    tags: draft.tags,
    content: draft.content,
    sig,
  };
}

interface Session {
  identity: NostrIdentity;
  secret: string | null;
}

function readSession(): Session | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw) as { mode?: string; secret?: string; pubkey?: string };
    if (data.mode === 'nsec' && typeof data.secret === 'string' && HEX64.test(data.secret)) {
      const pubkey = bytesToHex(schnorr.getPublicKey(data.secret));
      return { identity: { pubkey, npub: encodeNpub(pubkey), mode: 'nsec' }, secret: data.secret };
    }
    if (data.mode === 'nip07' && typeof data.pubkey === 'string' && HEX64.test(data.pubkey)) {
      return { identity: { pubkey: data.pubkey, npub: encodeNpub(data.pubkey), mode: 'nip07' }, secret: null };
    }
  } catch {
    // Sesi rusak: anggap belum masuk.
  }
  return null;
}

export interface PublishNoteInput {
  body: string;
  images?: Array<{ url: string; mime: string; size: number }>;
  replyEventId?: string | null;
  rootEventId?: string | null;
  parentPubkey?: string | null;
}

interface NostrContextValue {
  identity: NostrIdentity | null;
  loginWithNsec: (input: string) => Promise<string | null>;
  loginWithExtension: () => Promise<string | null>;
  logout: () => void;
  publishNote: (input: PublishNoteInput) => Promise<{ ok: boolean; event?: SignedNostrEvent; error?: string }>;
  signBlossomUpload: (sha256: string) => Promise<string>;
}

const NostrContext = createContext<NostrContextValue | null>(null);

async function publishSigned(
  signed: SignedNostrEvent,
  signDraft: (draft: EventDraft) => Promise<SignedNostrEvent>,
): Promise<{ ok: boolean; error?: string }> {
  const url = relayUrl();
  return new Promise((resolve) => {
    let settled = false;
    let ws: WebSocket;
    let authId = '';
    let timer = 0;

    const finish = (ok: boolean, error?: string) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      try {
        ws.close();
      } catch {
        // Sudah tertutup.
      }
      resolve({ ok, error });
    };

    timer = window.setTimeout(() => finish(false, 'Waktu habis saat menghubungi relay.'), 10000);

    try {
      ws = new WebSocket(url);
    } catch {
      finish(false, 'Browser tidak mendukung WebSocket.');
      return;
    }

    ws.addEventListener('error', () => finish(false, 'Tidak bisa terhubung ke relay Nostr.'));
    ws.addEventListener('message', (event) => {
      let data: unknown;
      try {
        data = JSON.parse(String(event.data));
      } catch {
        return;
      }
      if (!Array.isArray(data)) return;

      if (data[0] === 'AUTH' && typeof data[1] === 'string') {
        const challenge = data[1];
        void signDraft({
          kind: 22242,
          created_at: Math.floor(Date.now() / 1000),
          tags: [
            ['relay', url],
            ['challenge', challenge],
          ],
          content: '',
        })
          .then((auth) => {
            authId = auth.id;
            ws.send(JSON.stringify(['AUTH', auth]));
          })
          .catch(() => finish(false, 'Gagal menandatangani permintaan AUTH.'));
        return;
      }

      if (data[0] === 'OK' && typeof data[1] === 'string') {
        const accepted = data[2] === true;
        const message = typeof data[3] === 'string' ? data[3] : '';
        if (authId && data[1] === authId) {
          if (!accepted) {
            finish(false, message || 'Relay menolak AUTH.');
            return;
          }
          ws.send(JSON.stringify(['EVENT', signed]));
          return;
        }
        if (data[1] === signed.id) {
          finish(accepted, accepted ? undefined : message || 'Relay menolak event.');
        }
      }
    });
  });
}

export function NostrProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(readSession);

  const signDraft = useCallback(
    async (draft: EventDraft): Promise<SignedNostrEvent> => {
      if (!session) throw new Error('Belum masuk Nostr.');
      if (session.identity.mode === 'nsec') {
        if (!session.secret) throw new Error('Kunci rahasia tidak tersedia.');
        return signLocal(session.secret, draft);
      }
      if (!window.nostr) throw new Error('Ekstensi Nostr tidak ditemukan.');
      return await window.nostr.signEvent(draft);
    },
    [session],
  );

  const loginWithNsec = useCallback(async (input: string): Promise<string | null> => {
    try {
      const secret = decodeNsec(input);
      const pubkey = bytesToHex(schnorr.getPublicKey(secret));
      const denied = await verifyAdmin(pubkey);
      if (denied) return denied;
      const next: Session = {
        identity: { pubkey, npub: encodeNpub(pubkey), mode: 'nsec' },
        secret,
      };
      setSession(next);
      try {
        localStorage.setItem(SESSION_KEY, JSON.stringify({ mode: 'nsec', secret }));
      } catch {
        // Tetap masuk untuk sesi ini saja.
      }
      return null;
    } catch (error) {
      return error instanceof Error ? error.message : 'Kunci tidak valid.';
    }
  }, []);

  const loginWithExtension = useCallback(async (): Promise<string | null> => {
    if (!window.nostr) return 'Ekstensi Nostr (NIP-07) tidak ditemukan di browser ini.';
    try {
      const pubkey = (await window.nostr.getPublicKey()).toLowerCase();
      if (!HEX64.test(pubkey)) return 'Ekstensi memberi kunci publik yang tidak valid.';
      const denied = await verifyAdmin(pubkey);
      if (denied) return denied;
      const next: Session = {
        identity: { pubkey, npub: encodeNpub(pubkey), mode: 'nip07' },
        secret: null,
      };
      setSession(next);
      try {
        localStorage.setItem(SESSION_KEY, JSON.stringify({ mode: 'nip07', pubkey }));
      } catch {
        // Tetap masuk untuk sesi ini saja.
      }
      return null;
    } catch {
      return 'Gagal meminta kunci publik dari ekstensi.';
    }
  }, []);

  const logout = useCallback(() => {
    setSession(null);
    try {
      localStorage.removeItem(SESSION_KEY);
    } catch {
      // Abaikan.
    }
  }, []);

  const signBlossomUpload = useCallback(
    async (hash: string): Promise<string> => {
      if (!session) throw new Error('Belum masuk Nostr.');
      if (!HEX64.test(hash)) throw new Error('Hash gambar tidak valid.');
      const now = Math.floor(Date.now() / 1000);
      const signed = await signDraft({
        kind: 24242,
        created_at: now,
        tags: [
          ['t', 'upload'],
          ['x', hash],
          ['server', window.location.host],
          ['expiration', String(now + 600)],
        ],
        content: `Upload ${hash}`,
      });
      return `Nostr ${base64UrlEncode(new TextEncoder().encode(JSON.stringify(signed)))}`;
    },
    [session, signDraft],
  );

  /** Umumkan /relay (NIP-65) dan /blossom (NIP-10063) hanya ke relay aplikasi ini. */
  const announceDiscovery = useCallback(async () => {
    if (!session) return;
    const relay = relayUrl();
    const blossom = `${window.location.protocol}//${window.location.host}/blossom`;
    const existing = await queryRelay([
      { authors: [session.identity.pubkey], kinds: [10002, 10063], limit: 2 },
    ]);

    const publishList = async (kind: 10002 | 10063, tagName: 'r' | 'server', value: string) => {
      const current = existing.find((event) => event.kind === kind);
      if (current?.tags.some((tag) => tag[0] === tagName && tag[1] === value)) return;
      const tags = (current?.tags ?? []).map((tag) => [...tag]);
      tags.push([tagName, value]);
      const signed = await signDraft({
        kind,
        created_at: Math.max(Math.floor(Date.now() / 1000), (current?.created_at ?? 0) + 1),
        tags,
        content: current?.content ?? '',
      });
      const result = await publishSigned(signed, signDraft);
      if (!result.ok) throw new Error(result.error || 'Gagal mengumumkan alamat aplikasi.');
    };

    await publishList(10002, 'r', relay);
    await publishList(10063, 'server', blossom);
  }, [session, signDraft]);

  // Sesi lama dari kunci non-admin tidak boleh dipertahankan; admin mengumumkan alamat aplikasi.
  useEffect(() => {
    if (!session) return;
    let cancelled = false;
    void loadAdminPubkeys().then(async (admins) => {
      if (cancelled || !admins) return;
      if (!admins.includes(session.identity.pubkey)) {
        logout();
        return;
      }
      try {
        await announceDiscovery();
      } catch (error) {
        console.warn('Gagal mengumumkan relay/media server aplikasi:', error instanceof Error ? error.message : error);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [session, logout, announceDiscovery]);

  const publishNote = useCallback(
    async (input: PublishNoteInput): Promise<{ ok: boolean; event?: SignedNostrEvent; error?: string }> => {
      if (!session) return { ok: false, error: 'Belum masuk Nostr.' };
      const url = relayUrl();
      const tags: string[][] = [];

      for (const image of input.images ?? []) {
        tags.push(['imeta', `url ${image.url}`, `m ${image.mime}`, `size ${String(image.size)}`]);
      }

      if (input.replyEventId) {
        const rootId = input.rootEventId || input.replyEventId;
        tags.push(['e', rootId, url, 'root']);
        if (input.replyEventId !== rootId) tags.push(['e', input.replyEventId, url, 'reply']);
        if (input.parentPubkey) tags.push(['p', input.parentPubkey, url]);
      }

      const seen = new Set<string>();
      for (const match of input.body.matchAll(/#[\p{L}\p{N}_]+/gu)) {
        const tag = match[0].slice(1).toLowerCase();
        if (tag.length < 2 || seen.has(tag)) continue;
        seen.add(tag);
        tags.push(['t', tag]);
      }

      // NIP-27: referensi profil dan catatan di isi teks menjadi tag p/q/a.
      const mentions = extractNostrMentions(input.body);
      const taggedPubkeys = new Set(tags.filter((tag) => tag[0] === 'p').map((tag) => tag[1]));
      for (const pubkey of mentions.pubkeys) {
        if (pubkey === session.identity.pubkey || taggedPubkeys.has(pubkey)) continue;
        taggedPubkeys.add(pubkey);
        tags.push(['p', pubkey]);
      }
      const taggedEventIds = new Set(tags.filter((tag) => tag[0] === 'e').map((tag) => tag[1]));
      for (const id of mentions.eventIds) {
        if (taggedEventIds.has(id)) continue;
        taggedEventIds.add(id);
        tags.push(['q', id]);
      }
      for (const address of mentions.addresses) {
        tags.push(['a', `${address.kind}:${address.pubkey}:${address.identifier}`]);
      }

      const content = input.body.trim();

      try {
        const signed = await signDraft({
          kind: 1,
          created_at: Math.floor(Date.now() / 1000),
          tags,
          content,
        });
        const result = await publishSigned(signed, signDraft);
        if (!result.ok) return { ok: false, error: result.error };
        return { ok: true, event: signed };
      } catch (error) {
        return { ok: false, error: error instanceof Error ? error.message : 'Gagal menerbitkan ke Nostr.' };
      }
    },
    [session, signDraft],
  );

  const value = useMemo<NostrContextValue>(
    () => ({
      identity: session?.identity ?? null,
      loginWithNsec,
      loginWithExtension,
      logout,
      publishNote,
      signBlossomUpload,
    }),
    [session, loginWithNsec, loginWithExtension, logout, publishNote, signBlossomUpload],
  );

  return <NostrContext.Provider value={value}>{children}</NostrContext.Provider>;
}

export function useNostr(): NostrContextValue {
  const value = useContext(NostrContext);
  if (!value) throw new Error('useNostr harus dipakai di dalam NostrProvider');
  return value;
}
