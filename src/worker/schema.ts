/**
 * Skema D1. Dijalankan secara idempoten saat isolate pertama kali melayani
 * permintaan. Tidak ada data rahasia di sini.
 *
 * Sumber data utama adalah event Nostr (nostr_events + nostr_tags).
 */
export const SCHEMA_STATEMENTS = [
  // Cadangan media untuk Preview (yang tidak memuat binding R2).
  // Di produksi, berkas gambar selalu ditulis ke R2.
  `CREATE TABLE IF NOT EXISTS media_blobs (
    key TEXT PRIMARY KEY,
    mime TEXT NOT NULL,
    data TEXT NOT NULL,
    created_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS rate_limits (
    key TEXT PRIMARY KEY,
    count INTEGER NOT NULL,
    reset_at INTEGER NOT NULL
  )`,
  // Cache kurs Frankfurter per mata uang dasar agar hemat panggilan keluar.
  `CREATE TABLE IF NOT EXISTS fx_rates_cache (
    base TEXT PRIMARY KEY,
    payload TEXT NOT NULL,
    fetched_at INTEGER NOT NULL
  )`,
  // Cache metadata Open Graph per URL agar pratinjau tautan tidak fetch ulang.
  `CREATE TABLE IF NOT EXISTS link_previews (
    url TEXT PRIMARY KEY,
    payload TEXT NOT NULL,
    fetched_at INTEGER NOT NULL
  )`,
  // Relay Nostr: event mentah disimpan apa adanya (NIP-01).
  `CREATE TABLE IF NOT EXISTS nostr_events (
    id TEXT PRIMARY KEY,
    pubkey TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    kind INTEGER NOT NULL,
    tags TEXT NOT NULL,
    content TEXT NOT NULL,
    sig TEXT NOT NULL,
    d_tag TEXT NOT NULL DEFAULT '',
    received_at INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_nostr_events_created
    ON nostr_events(created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_nostr_events_pubkey_kind
    ON nostr_events(pubkey, kind, created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_nostr_events_kind_created
    ON nostr_events(kind, created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_nostr_events_d
    ON nostr_events(pubkey, kind, d_tag)`,
  // Indeks tag satu huruf untuk filter #e, #p, #q, dll.
  `CREATE TABLE IF NOT EXISTS nostr_tags (
    event_id TEXT NOT NULL REFERENCES nostr_events(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    value TEXT NOT NULL,
    PRIMARY KEY (event_id, name, value)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_nostr_tags_name_value
    ON nostr_tags(name, value, event_id)`,
] as const;
