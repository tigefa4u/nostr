# Blossom

Implementasi server Blossom ada di `src/worker/index.ts` (`handleBlossom*`, `sniffMedia`, `collectBlossomStats`) dengan klien di `src/lib/nostrClient.tsx` (`signBlossomUpload`) dan `src/components/Composer.tsx`. Dokumen ini mencerminkan perilaku kode saat ini.

## Ringkasan endpoint

| Method | Path | Fungsi |
| --- | --- | --- |
| `OPTIONS` | `/blossom*` | Preflight CORS, status 204 |
| `GET`, `HEAD` | `/blossom` | Deskriptor server Blossom |
| `PUT` | `/blossom/upload` | Unggah blob (BUD-02) setelah auth BUD-11 |
| `GET`, `HEAD` | `/blossom/<sha256>[.<ext>]` | Baca blob; mendukung satu rentang byte (`Range`) |
| `DELETE` | `/blossom/<sha256>` | Hapus blob (BUD-12) setelah auth BUD-11 |

Method lain dibalas `405` dengan header `Allow` sesuai rute. Ekstensi `.jpg|.png|.webp|.gif|.avif|.mp4` pada URL baca opsional dan tidak mengubah format; lookup selalu berdasarkan hash. Path dengan hash/ekstensi tidak valid dianggap 404.

Deskriptor `GET /blossom`:

```json
{
  "name": "catatan blossom",
  "upload": "https://<host>/blossom/upload",
  "media": "https://<host>/blossom/<sha256>",
  "restricted": true
}
```

`name` memakai `${APP_NAME} blossom`. `upload` dan `media` adalah URL absolut berbasis origin request; `<sha256>` adalah placeholder literal dari server, bukan hash sungguhan. `restricted: true` menandakan unggah/hapus butuh otorisasi.

## Autentikasi BUD-11

Unggah dan hapus memakai header:

```http
Authorization: Nostr <base64-atau-base64url(event-kind-24242)>
```

Server menerima base64 standar maupun base64url. Event wajib:

- kind `24242`, signature Schnorr valid, bentuk event valid sesuai helper Nostr;
- memiliki tag `expiration` berupa integer Unix detik yang **lebih besar dari sekarang**;
- `created_at <= now + 300` (tidak ada batas bawah umur);
- tag `t` memuat aksi yang diminta: `upload` untuk `PUT`, `delete` untuk `DELETE`;
- bila ada tag `server`, host-nya (lowercase, termasuk port bila ada) harus sama dengan host request;
- tag `x` memuat SHA-256 blob yang diminta (dibandingkan case-insensitive);
- pubkey event harus ada di allowlist admin `APP_ADMIN_NPUBS`.

Hasil penolakan:

- Header hilang/format salah/event tidak valid atau expired → `401`.
- Aksi salah, server salah, hash salah, atau pubkey bukan admin → `403`.

Klien (`signBlossomUpload`) membuat event kind 24242 dengan tag `t upload`, `x <sha256>`, `server <host>`, `expiration now+600`, lalu mengirim `Authorization: Nostr <base64url(event)>`.

## Unggah (`PUT /blossom/upload`)

Urutan pemeriksaan saat ini:

1. **Rate limit** sebelum auth: maksimal **60 unggahan per 10 menit per IP**, key berupa 8 byte pertama SHA-256 dari `CF-Connecting-IP` (fallback `local-preview` untuk dev). Melebihi batas → `429` dengan body `{error, message}`, `Retry-After`, dan header CORS Blossom; respons ini tidak memiliki `X-Reason`.
2. Header `Content-Length` yang melebihi **10 MB** langsung ditolak `413`.
3. Body dibaca hingga melewati 10 MB → `413`; body kosong → `400`.
4. SHA-256 dihitung dari byte aktual.
5. Auth BUD-11 diperiksa untuk aksi `upload` terhadap hash tersebut (`401`/`403`).
6. Bila header `X-SHA-256` dikirim dan tidak cocok dengan hash aktual → `400`.
7. Format dideteksi dari magic bytes: JPEG, PNG, WebP, GIF, AVIF, atau MP4 (major brand ISO BMFF video; M4A audio dan SVG ditolak). Format lain → `415`.
8. Blob disimpan ke key **`blossom/<sha256>`** (tanpa ekstensi) beserta metadata tipe MIME.

Respons sukses (`200` bila blob sudah ada, `201` bila baru):

```json
{
  "url": "https://<host>/blossom/<sha256>.<ext>",
  "sha256": "<sha256>",
  "size": 12345,
  "type": "image/jpeg",
  "uploaded": 1760000000
}
```

Header respons: `Location: /blossom/<sha256>.<ext>` dan `X-SHA-256: <sha256>`. `url` adalah URL absolut; `uploaded` adalah waktu server saat respons dibuat, termasuk untuk blob yang sudah ada. Kegagalan penyimpanan → `500` (`upload_failed` atau error storage). Error mengikuti pola `{ "error": "...", "message": "..." }`; `X-Reason` dipasang oleh `blossomError`, sedangkan respons rate-limit memakai wrapper header Blossom tanpa `X-Reason`.

## Baca blob (`GET`/`HEAD /blossom/<sha256>[.<ext>]`)

- Penyimpanan dibaca dari R2 binding `MEDIA` bila ada, jika tidak dari D1 `media_blobs` (base64).
- Di R2, respons blob dialirkan langsung (`object.body`) dan permintaan `Range` memakai range GET R2, sehingga pemutaran video MP4 tidak mengunduh seluruh blob berulang kali.
- `Content-Type` ditentukan dari metadata blob/sniffing, dilengkapi `X-Content-Type-Options: nosniff`.
- Header cache: `Cache-Control: public, max-age=31536000, immutable`, `Accept-Ranges: bytes`.
- `ETag`: `httpEtag` R2 bila ada; fallback `"<sha256>"` untuk D1.
- `Range` mendukung **satu** rentang: `bytes=start-end`, `bytes=start-`, atau suffix `bytes=-n`. Respons `206` dengan `Content-Range`, `Content-Length`, dan byte sesuai rentang. Rentang tidak valid → `416` dengan `Content-Range: bytes */<total>`. Tanpa `Range` → `200` dengan seluruh blob.
- `HEAD` mengembalikan header yang sama tanpa body.
- Blob yang tidak ada → `404`.

## Hapus (`DELETE /blossom/<sha256>`)

- Wajib auth BUD-11 aksi `delete` untuk hash target.
- Tidak terkena rate limit unggah.
- Blob berhasil dihapus → `204` tanpa body; blob tidak ditemukan → `404`.
- Penghapusan blob tidak mengubah event Nostr yang mereferensikannya; tag `imeta` di catatan tetap menunjuk URL lama.
- UI saat ini belum memanggil endpoint `DELETE`.

## CORS

Semua respons Blossom memakai:

- `Access-Control-Allow-Origin: *`
- `Access-Control-Allow-Methods: GET, HEAD, PUT, DELETE, OPTIONS`
- `Access-Control-Allow-Headers: Authorization, Content-Type, Accept, X-SHA-256`
- `Access-Control-Expose-Headers: Location, X-Reason, X-SHA-256, Content-Range, Accept-Ranges`
- `Access-Control-Max-Age: 86400`

## Penyimpanan dan statistik

- **Produksi:** R2 binding `MEDIA`, bucket `tigefa-notes-media`, key `blossom/<sha256>`.
- **Preview/lokal:** tidak ada binding R2 di blok utama `wrangler.jsonc`; blob disimpan ke D1 tabel `media_blobs` sebagai base64 dengan `mime` dan `created_at`. Batas body 10 MB tetap berlaku, tetapi baris D1 dibatasi 2 MB sehingga media besar di preview lokal bisa gagal disimpan; produksi memakai R2.
- **Rute media lama:** `/media/*` masih melayani key lama `notes/<id>/<id>.<ext>` dari R2/D1. Key ini terpisah dari key Blossom.
- **Statistik dasbor:** `collectBlossomStats` melaporkan jumlah blob dan perkiraan ukuran (R2: daftar prefix `blossom/`, 1.000 objek per halaman, maksimal 10 halaman lalu `truncated: true`; D1: hitung baris dan perkiraan `panjang(base64) * 3 / 4`), 5 media terbaru, dan tren harian berdasarkan zona waktu WIB. Error storage dilaporkan terpisah sebagai `storageError`.
- **Probe dasbor:** `DashboardView` melakukan `GET /blossom` dengan batas waktu 5 detik dan menganggap online bila HTTP 2xx; nama server dipakai sebagai pesan bila ada.

## Integrasi dengan catatan

- Composer menerima media lewat paste, drag/drop, atau pemilih file; maksimal **4 lampiran per catatan**, masing-masing **10 MB**, tipe `image/jpeg`, `image/png`, `image/webp`, `image/gif`, `image/avif`, dan `video/mp4` (termasuk file `.mp4`). File yang melebihi kuota ruang diabaikan sambil menampilkan pesan; tipe tidak didukung dan ukuran > 10 MB ditolak dengan pesan composer, sedangkan file kosong diabaikan tanpa pesan.
- Sebelum unggah, klien menghitung SHA-256 (Web Crypto), menandatangani event Blossom, lalu `PUT /blossom/upload`. Respons `url`, `type`, dan `size` dipakai untuk menyusun tag NIP-92 `imeta` pada event kind 1 (`url`, `m`, `x`, `size`, ditambah `alt`/`dim` bila tersedia dari file). Composer menampilkan pratinjau `video` untuk lampiran MP4.
- Catatan menampilkan lampiran `imeta` gambar sebagai grid/lightbox dan MP4 sebagai pemutar video tertanam (`src/components/VideoPlayer.tsx`) dengan kontrol kustom putar/jeda, seek, bisukan, layar penuh, watermark catatan, dan aksen cobalt/gold; URL absolut dari server tetap ditampilkan. Lightbox juga memutar video memakai pemutar yang sama.
- Ekspor arsip (`/api/export`) memasukkan media dari tag `imeta` yang URL-nya relatif maupun absolut dengan path `/blossom/...` atau `/media/...`, selama blob-nya ada di storage. Ekspor juga menyalin indeks tag `expiration` ke `data/notes.sql`.

## Batasan Blossom saat ini

- Tidak ada endpoint daftar media, mirror, atau pencarian; statistik dasbor hanya untuk operasional.
- Tidak ada UI hapus media; tidak ada pembersihan otomatis blob yatim setelah catatan dihapus/diedit.
- Hanya lima format raster dan MP4 yang diizinkan (tanpa SVG/HEIC/PDF/video non-MP4); tidak ada transformasi/resize.
- Tidak ada autentikasi baca; semua blob dapat diakses publik lewat hash.
- Rate limit hanya untuk unggah, berbasis IP, sebelum auth.
- Belum ada test suite otomatis untuk jalur Blossom.
