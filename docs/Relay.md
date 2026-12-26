# Relay dan NIP-05

Dokumen ini menjelaskan implementasi relay di `src/worker/index.ts` (dokumen NIP-11, NIP-05) dan `src/worker/relay.ts` / `src/worker/nostr.ts` (Durable Object dan validasi event), sesuai kode saat ini.

## Gambaran arsitektur

- Semua koneksi WebSocket diarahkan ke satu Durable Object: `env.NOSTR_RELAY.idFromName('main')`.
- Event **tidak** disimpan di storage Durable Object. Data event ada di D1 (`nostr_events`, `nostr_tags`); DO menyimpan state koneksi/subscription di WebSocket attachment memakai Cloudflare WebSocket hibernation API.
- Skema D1 dijalankan idempoten saat upgrade WebSocket (`ensureSchema`). Seed demo tidak dijalankan dari relay; seed hanya berjalan lewat `ensureDatabase` pada request API/Blossom (misalnya `/api/meta` atau `/api/health`) dan hanya jika `SEED_DEMO === "true"` serta belum ada event kind 1.
- Relay melayani baca publik dan tulis khusus admin:
  - `REQ`, `COUNT`, dan `CLOSE` boleh tanpa autentikasi.
  - Semua `EVENT` wajib melewati NIP-42 `AUTH` dan pubkey harus terdaftar di `APP_ADMIN_NPUBS`.
- Alias path: `/relay` (kanonik) dan `/nostr`. Semua subpath `/relay/...` dan `/nostr/...` diarahkan ke DO yang sama; gunakan `/relay` untuk klien. Subpath selain `/__stats` diperlakukan sebagai koneksi relay.

## NIP-11 dan HTTP relay

`GET`/`HEAD` pada `/relay` atau `/nostr` mengembalikan JSON NIP-11:

```json
{
  "name": "catatan relay",
  "description": "Relay Nostr pribadi untuk catatan Tigefa. Event disimpan di Cloudflare D1. Menulis event dan login hanya untuk pubkey admin lewat NIP-42 (AUTH). Mendukung NIP-01, NIP-09, NIP-10, NIP-11, NIP-25, NIP-40, NIP-42, NIP-45, NIP-50, NIP-51, dan NIP-70.",
  "pubkey": "<adminPubkeys[0] atau pubkey seed>",
  "supported_nips": [1, 9, 10, 11, 25, 40, 42, 45, 50, 51, 70],
  "software": "https://github.com/tigefa/nostr",
  "version": "1.0.0",
  "limitation": {
    "max_message_length": 262144,
    "max_subscriptions": 100,
    "max_filters": 10,
    "max_limit": 500,
    "default_limit": 500,
    "max_subid_length": 64,
    "max_event_tags": 2000,
    "max_content_length": 65536,
    "min_pow_difficulty": 0,
    "auth_required": false,
    "payment_required": false,
    "restricted_writes": true
  }
}
```

Catatan implementasi:

- `name` memakai `${APP_NAME} relay`; `pubkey` memakai pubkey admin pertama di `APP_ADMIN_NPUBS`, fallback ke pubkey seed jika daftar admin kosong/tidak valid.
- Deskripsi NIP-11 berbahasa Indonesia dan menyebut daftar NIP yang didukung. Field batas bernama `limitation` (tunggal, sesuai format NIP-11); tidak ada field `contact`.
- `auth_required: false` **tidak** berarti tulis terbuka; `restricted_writes: true` dan handler `EVENT` tetap menolak tanpa `AUTH`. Klien yang hanya melihat `auth_required` bisa salah menyimpulkan; ini status kode sekarang.
- `GET`/`HEAD` memakai header CORS terbuka (`Access-Control-Allow-Origin: *`, methods `GET, HEAD, OPTIONS`) dan header keamanan Worker. `OPTIONS` mengembalikan 204 hanya dengan header NIP-11 (tanpa wrapper header keamanan Worker).
- NIP-05 berada di endpoint terpisah, bukan di DO relay (lihat bagian bawah).

## Batas protokol

| Batas | Nilai | Penegakan |
| --- | --- | --- |
| Ukuran pesan teks WebSocket | 262.144 byte UTF-8 | Pesan lebih besar ditolak dengan `NOTICE` |
| Subscription aktif per koneksi | 100 | `CLOSED` dengan alasan rate-limited/terlalu banyak subscription |
| Filter per `REQ`/`COUNT` | 10 | `NOTICE` |
| Nilai per array filter (`ids`, `authors`, `kinds`, `#tag`) | 90 | `NOTICE` |
| Panjang `subid` | 1–64 karakter | `NOTICE` |
| `limit` | default 500, maksimum 500 per filter | Diambil `min(limit ?? 500, 500)` |
| Konten event | 65.536 byte | Ditolak `OK false` |
| Tag event | 2.000 tag (tiap tag array string) | Ditolak `OK false` |
| Pencarian NIP-50 | 256 karakter, maksimal 8 term | `NOTICE` untuk input tidak valid |
| Rentang waktu `AUTH` | `created_at` dalam ±600 detik | Ditolak |
| Batas ukuran event/filter lain | lihat `src/worker/nostr.ts` | Validasi saat parsing |

Filter yang didukung: `ids`, `authors`, `kinds`, `since`, `until`, `limit`, `search`, dan filter tag satu huruf `#a`–`#z`/`#A`–`#Z`. Key filter yang tidak dikenal ditolak, bukan diabaikan. Pencarian `search` memecah query menjadi kata (maksimal 8, mengabaikan prefix bergaya `ext:`), lalu mencocokkan **semua** term terhadap konten memakai `LIKE` (AND, case-insensitive sesuai perilaku SQLite).

## Alur koneksi dan pesan

1. Klien membuka WebSocket ke `wss://<host>/relay`.
2. DO membuat pasangan WebSocket dan langsung mengirim challenge acak 16 byte dalam format hex:
   ```json
   ["AUTH", "<challenge-hex>"]
   ```
3. Klien mengirim `["AUTH", <event kind 22242>]` bila ingin menulis.
4. Klien mengirim `["REQ", <subid>, <filter>, ...]` untuk berlangganan; relay mengirim `["EVENT", <subid>, <event>]` lalu `["EOSE", <subid>]`.
5. `CLOSE` menghapus subscription; `COUNT` mengembalikan `["COUNT", <subid>, {"count": n}]`.
6. Setiap event yang diterima lewat `EVENT` dan lolos validasi/auth disimpan (kecuali ephemeral) lalu dibroadcast ke semua socket yang subscription-nya cocok.

Pesan tidak valid atau tipe tak dikenal dibalas `NOTICE`. Error query/subscription dibalas `CLOSED` dengan `subid` dan alasan. Event yang ditolak dibalas `OK` dengan `accepted: false` dan alasan; event duplikat dibalas `OK true` dengan pesan duplikat.

### AUTH (NIP-42)

- Event harus kind `22242`; signature dan id diverifikasi.
- Tag `challenge` harus sama dengan challenge koneksi.
- Tag `relay` harus cocok dengan URL relay koneksi: host dan path dibandingkan setelah menormalkan skema (`ws`/`wss`/`http`/`https`) dan trailing slash.
- `created_at` harus dalam ±600 detik dari waktu server.
- Pubkey harus ada di allowlist admin.
- Event AUTH tidak pernah disimpan atau dibroadcast. Setelah sukses, pubkey terautentikasi disimpan di attachment koneksi dan dibalas `OK true`.
- `EVENT` sebelum AUTH ditolak dengan alasan `auth-required`. Pubkey event harus sama dengan pubkey terautentikasi dan pubkey tersebut harus admin (`restricted`).

Allowlist dibaca dari `APP_ADMIN_NPUBS` di `src/worker/admins.ts` (dipisah whitespace atau koma; menerima `npub` atau hex 64 karakter, duplikat diabaikan). Jika hasil parsing kosong, kode fallback ke `DEFAULT_ADMIN_NPUBS` (npub admin default yang sama dengan `wrangler.jsonc`).

## Semantik event

Validasi dasar mencakup bentuk event, hash id kanonik, signature Schnorr BIP-340, `kind` dalam rentang yang diizinkan, `created_at` integer, konten ≤ 65.536 byte, dan tag berupa array string ≤ 2.000.

Aturan tambahan:

- **Ephemeral (kind 20000–29999):** divalidasi dan dibroadcast ke subscription yang cocok, tetapi tidak disimpan.
- **Replaceable / addressable:** event baru menggantikan event lama sesuai aturan Nostr; tie-break memakai id. Event yang lebih lama dari versi tersimpan ditolak sebagai duplikat/usang.
- **Deletion NIP-09 (kind 5):** hanya untuk pubkey yang sama; tag `e` dan `a` dipakai untuk menandai target. Event target dengan `created_at <= created_at deletion` dihapus (beserta tag terindeksnya), event kind 5 tidak ikut dihapus oleh deletion, dan event deletion tetap disimpan/dibroadcast.
- **Expiration NIP-40:** event dengan tag `expiration` yang sudah lewat ditolak saat ditulis dan dikecualikan dari query maupun broadcast. Tag `expiration` diindeks di `nostr_tags`.
- **Protected event NIP-70:** event dengan tag `["-"]` hanya diterima setelah AUTH (yang memang wajib untuk semua tulisan). Repost kind 6 yang menyisipkan event protected ditolak.
- **AUTH kind 22242** tidak pernah disimpan.
- **NIP-10 / NIP-25 / NIP-51:** tidak ada validasi semantik khusus di server. Tag `e`, `p`, `a`, `q`, `t`, `d` dan sejenisnya disimpan/diindeks secara generik; kind 7 (reaction), kind 5 (unlike), dan kind 10003 (bookmark) diperlakukan lewat aturan umum replaceable/addressable. Aplikasi klien yang menentukan konvensi tag dan daftar bookmark.
- **NIP-50:** pencarian hanya memakai `content`; tidak ada ranking atau ekstensi `ext:`.

Semua tag satu huruf serta tag `expiration` diindeks ke tabel `nostr_tags`; query `#tag` memakai tabel ini. Query event menyaring event kedaluwarsa lalu mengurutkan `created_at DESC, id ASC`, mengembalikan `EVENT` per event, lalu `EOSE`.

`COUNT` menyatukan filter dalam satu query hitung (tanpa duplikasi karena satu baris per event). Error query dibalas `CLOSED`.

## Subscription dan broadcast

- Subscription disimpan per koneksi (maksimal 100) dan dipulihkan dari attachment saat hibernation.
- `REQ` dengan `subid` yang sama mengganti subscription lama.
- Broadcast dilakukan setelah event tersimpan: setiap socket yang punya subscription cocok menerima `["EVENT", subid, event]`. Ephemeral juga dibroadcast tanpa disimpan. Event kedaluwarsa tidak dibroadcast.
- Tidak ada pengiriman event ke relay eksternal. Klien hanya membaca event kind 0 metadata dari daftar relay publik NIP-05 (lihat bagian bawah); relay DO tidak melakukan koneksi keluar.

## Statistik relay

`readRelayRuntimeStats` di Worker memanggil endpoint internal DO `/__stats` lewat stub, lalu dipakai `/api/dashboard`. Endpoint ini tidak diekspos sebagai rute HTTP publik. Nilai yang dilaporkan adalah jumlah koneksi aktif dan total subscription aktif di attachment.

## NIP-05

`GET`/`HEAD` `/.well-known/nostr.json` (baik dengan maupun tanpa `?name=<handle>`) selalu mengembalikan payload yang sama dengan `https://tigefa.dev/.well-known/nostr.json`:

```json
{
  "names": {
    "sugeng": "<adminPubkeys[0]>",
    "tigefa": "<adminPubkeys[0]>",
    "_": "<adminPubkeys[0]>"
  },
  "relays": {
    "<adminPubkeys[0]>": [ "wss://relay.primal.net", "wss://gitnostr.com", "wss://relay.ngit.dev", "wss://index.ngit.dev", "wss://relay.ditto.pub" ]
  }
}
```

- `names` memakai pubkey admin pertama (`APP_ADMIN_NPUBS`, fallback ke pubkey seed jika daftar admin kosong/tidak valid). Nama `sugeng`, `APP_AUTHOR_HANDLE` (default `tigefa`), dan `_` dipetakan ke pubkey yang sama.
- Query `name` tidak memfilter respons; semua nama dikembalikan seperti di `tigefa.dev`. `relays` memakai daftar relay publik yang sama dengan `tigefa.dev`, bukan relay aplikasi ini.
- CORS `*` (methods `GET, HEAD, OPTIONS`, allow-headers `*`) dan `Cache-Control: public, max-age=0, must-revalidate`; `OPTIONS` 204. Rute ini tidak memakai wrapper header keamanan Worker.

## Discovery dan metadata dari klien

Saat login, `src/lib/nostrClient.tsx` menandatangani dan mengirim event daftar berikut **hanya ke relay aplikasi** (bukan ke relay eksternal):

- kind `10002` dengan tag `r` untuk relay aplikasi;
- kind `10003` (bookmark) dikelola saat pengguna menyimpan catatan;
- kind `10063` dengan tag `server` untuk host Blossom aplikasi.

Event daftar ini mengikuti aturan replaceable relay. Tidak ada klien NIP-65 untuk relay eksternal, jadi daftar tersebut tidak dipakai untuk membaca event kind 1 dari relay lain.

Klien membaca event kind 0 untuk profil utama (`/api/meta`) dan metadata penulis catatan dari daftar relay publik NIP-05 di atas lewat WebSocket `REQ` (`src/shared/relays.ts`, `src/lib/nostrData.ts`). Event dari relay publik diverifikasi hash dan tanda tangan Schnorr-nya, dipilih yang terbaru, lalu di-cache per pubkey selama 5 menit. Metadata global (nama tampilan, handle, bio, lokasi, fokus, NIP-05, gambar profil, banner, situs web) diutamakan untuk tampilan; relay lokal dan fallback `/api/meta`/env tetap menjadi cadangan bila relay publik tidak tersedia. Tidak ada event selain kind 0 yang dibaca dari relay publik.

## Batasan relay saat ini

- Hanya satu penulis/admin yang dapat menulis; tidak ada multi-pengguna, moderasi, atau allowlist baca.
- Tidak ada federasi tulis keluar/masuk, NIP-65 outbound, NIP-46 remote signer, atau mining PoW. Relay DO tidak membuka koneksi ke relay lain; satu-satunya akses keluar adalah pembacaan kind 0 oleh klien dari daftar NIP-05.
- Tidak ada rate limit per koneksi untuk event tertulis selain pemeriksaan auth/validasi; batas subscription dan ukuran pesan adalah penjaga utama.
- `auth_required` di NIP-11 tetap `false` meskipun semua tulisan wajib AUTH.
- Tidak ada test suite otomatis; verifikasi protokol dilakukan manual/curl/WebSocket.
- Profil kind 0 tidak memiliki API/UI edit; metadata kind 0 dibaca dari relay publik (fallback D1/env), NIP-05 dan NIP-11 memakai pubkey admin, sedangkan event demo tetap memakai pubkey seed.
