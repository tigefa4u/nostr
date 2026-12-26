/**
 * Data contoh untuk basis data kosong. Semua contoh adalah event Nostr
 * bertanda tangan sah: catatan kind 1, balasan kind 1, profil kind 0,
 * dan reaksi kind 7.
 */
import { schnorr } from '@noble/curves/secp256k1';
import { sha256 } from '@noble/hashes/sha256';
import { bytesToHex } from '@noble/hashes/utils';
import { computeEventId, type NostrEvent } from './nostr';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const utf8 = new TextEncoder();

const SEED_SECRET = bytesToHex(sha256(utf8.encode('tigefa-notes-seed-key')));

export function getSeedPubkey(): string {
  return bytesToHex(schnorr.getPublicKey(SEED_SECRET));
}

interface SeedProfile {
  name: string;
  handle: string;
  bio: string;
  location: string;
  focus: string;
}

interface SeedNote {
  key: string;
  body: string;
  ago: number;
  parentKey?: string;
  likes: number;
}

const SEED_NOTES: SeedNote[] = [
  {
    key: 'seed-01',
    body: 'Selesai merapikan meja kerja dan memasang satu aturan baru: kalau sebuah ide tidak ditulis dalam dua menit, ide itu biasanya cuma jadi lalu-lalang di kepala. #menulis',
    ago: 38 * MINUTE,
    likes: 12,
  },
  {
    key: 'seed-02',
    body: 'Hal yang paling mengubah cara saya belajar adalah berhenti mengejar catatan yang rapi. Catatan yang jelek tapi sering dibaca jauh lebih berguna. #belajar',
    ago: 2 * HOUR + 20 * MINUTE,
    likes: 18,
  },
  {
    key: 'seed-03',
    body: 'Omarchy bikin saya ingin merawat komputer seperti merawat meja: sedikit barang, semuanya punya tempat, dan semuanya bisa dibongkar sendiri. #omarchy #linux',
    ago: 5 * HOUR + 40 * MINUTE,
    likes: 9,
  },
  {
    key: 'seed-04',
    body: 'Kopi pagi ini terlalu encer. Tetap diminum, karena masalahnya bukan kopi, tapi belum selesai menulis. #kopi',
    ago: 1 * DAY + 2 * HOUR,
    likes: 7,
  },
  {
    key: 'seed-11',
    body: 'Cek kurs referensi pagi ini lewat $IDR — nilai tukar rupiah terhadap dolar, euro, dan yen langsung muncul di bawah catatan. Praktis untuk mencatat belanja atau rencana perjalanan. #keuangan',
    ago: 3 * HOUR + 10 * MINUTE,
    likes: 6,
  },
  {
    key: 'seed-05',
    body: 'Catatan yang bagus bukan yang paling panjang. Ia yang membuat pikiran besok lebih ringan daripada pikiran hari ini.',
    ago: 2 * DAY + 4 * HOUR,
    likes: 23,
  },
  {
    key: 'seed-06',
    body: 'Kalau kamu sedang stuck: tulis ulang masalahnya dalam satu kalimat. Kalau belum bisa, berarti yang belum jelas adalah pertanyaannya, bukan jawabannya. #kerja',
    ago: 3 * DAY + 1 * HOUR,
    likes: 15,
  },
  {
    key: 'seed-07',
    body: 'Rencana akhir pekan: ekspor semua catatan, simpan dalam satu arsip, lalu buka lagi di laptop Arch. Data milik sendiri seharusnya semudah itu dipindahkan. #arsip',
    ago: 4 * DAY + 3 * HOUR,
    likes: 11,
  },
  {
    key: 'seed-08',
    body: 'Desain yang tenang bukan desain yang kosong. Ia desain yang tahu bagian mana yang tidak perlu berteriak. #desain',
    ago: 5 * DAY + 5 * HOUR,
    likes: 19,
  },
  {
    key: 'seed-09',
    parentKey: 'seed-02',
    body: 'Tambahan: baca ulang catatan lama tiap Minggu. Yang masih relevan dipertahankan, sisanya boleh dilepas.',
    ago: 70 * MINUTE,
    likes: 5,
  },
  {
    key: 'seed-10',
    parentKey: 'seed-06',
    body: 'Versi favorit saya: “Apa sebenarnya yang membuat saya ragu?” Pertanyaan itu sering langsung membuka jalan.',
    ago: 2 * DAY + 6 * HOUR,
    likes: 8,
  },
];

function signDraft(secret: string, draft: { kind: number; created_at: number; tags: string[][]; content: string }): NostrEvent {
  const pubkey = bytesToHex(schnorr.getPublicKey(secret));
  const id = computeEventId({ pubkey, ...draft });
  const sig = bytesToHex(schnorr.sign(id, secret));
  return { id, pubkey, ...draft, sig };
}

function hashtags(body: string): string[] {
  const tags: string[] = [];
  const seen = new Set<string>();
  for (const match of body.matchAll(/#[\p{L}\p{N}_]+/gu)) {
    const tag = match[0].slice(1).toLowerCase();
    if (tag.length < 2 || seen.has(tag)) continue;
    seen.add(tag);
    tags.push(tag);
  }
  return tags;
}

function eventStatements(db: D1Database, event: NostrEvent): D1PreparedStatement[] {
  const statements: D1PreparedStatement[] = [
    db
      .prepare(
        `INSERT OR IGNORE INTO nostr_events
         (id, pubkey, created_at, kind, tags, content, sig, d_tag, received_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        event.id,
        event.pubkey,
        event.created_at,
        event.kind,
        JSON.stringify(event.tags),
        event.content,
        event.sig,
        event.tags.find((tag) => tag[0] === 'd')?.[1] ?? '',
        Date.now(),
      ),
  ];
  const seen = new Set<string>();
  for (const tag of event.tags) {
    const [name, value] = tag;
    if (typeof name !== 'string' || typeof value !== 'string') continue;
    if (!/^[a-zA-Z]$/.test(name)) continue;
    const key = `${name}\u0000${value}`;
    if (seen.has(key)) continue;
    seen.add(key);
    statements.push(
      db
        .prepare('INSERT OR IGNORE INTO nostr_tags (event_id, name, value) VALUES (?, ?, ?)')
        .bind(event.id, name, value),
    );
  }
  return statements;
}

/** Bangun statement D1 berisi event Nostr contoh untuk basis data kosong. */
export function buildSeedStatements(db: D1Database, now: number, profile: SeedProfile): D1PreparedStatement[] {
  const statements: D1PreparedStatement[] = [];
  const events: NostrEvent[] = [];
  const nowSeconds = Math.floor(now / 1000);

  // Profil kind 0 milik penulis contoh.
  events.push(
    signDraft(SEED_SECRET, {
      kind: 0,
      created_at: nowSeconds,
      tags: [],
      content: JSON.stringify({
        name: profile.name,
        display_name: profile.name,
        about: profile.bio,
        handle: profile.handle,
        location: profile.location,
        focus: profile.focus,
      }),
    }),
  );

  const noteEvents = new Map<string, NostrEvent>();
  for (const note of SEED_NOTES) {
    const tags: string[][] = hashtags(note.body).map((tag) => ['t', tag]);
    if (note.parentKey) {
      const parent = noteEvents.get(note.parentKey);
      if (parent) {
        tags.push(['e', parent.id, '', 'root']);
        tags.push(['p', parent.pubkey]);
      }
    }
    const event = signDraft(SEED_SECRET, {
      kind: 1,
      created_at: nowSeconds - Math.floor(note.ago / 1000),
      tags,
      content: note.body,
    });
    noteEvents.set(note.key, event);
    events.push(event);

    for (let i = 0; i < note.likes; i += 1) {
      const likeSecret = bytesToHex(sha256(utf8.encode(`tigefa-notes-like:${note.key}:${i}`)));
      events.push(
        signDraft(likeSecret, {
          kind: 7,
          created_at: event.created_at + (i % 7) + 1,
          tags: [
            ['e', event.id],
            ['p', event.pubkey],
            ['k', '1'],
          ],
          content: '+',
        }),
      );
    }
  }

  for (const event of events) {
    statements.push(...eventStatements(db, event));
  }
  return statements;
}
