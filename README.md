# catatan (tigefa-notes)

[![pre-commit.ci status](https://results.pre-commit.ci/badge/github/tigefa4u/nostr/main.svg)](https://results.pre-commit.ci/latest/github/tigefa4u/nostr/main)
[![License: MITNC-1.1](https://img.shields.io/badge/License-MITNC--1.1-red.svg)](https://github.com/the-shop/mitnc/blob/v1.1/LICENSE)

Microblog Nostr satu pemilik: React 19 + MUI 7 + Vite untuk UI, Cloudflare Worker sebagai server, D1 sebagai penyimpanan event, Durable Object untuk relay WebSocket, dan R2 (produksi) atau D1 (preview) untuk media Blossom. Frontend dilayani sebagai static assets SPA dari Worker yang sama.

## Status saat ini

- **Baca publik:** feed, thread, pencarian, dan bookmark dibaca langsung dari relay Nostr same-origin (`/relay`, alias `/nostr`) lewat WebSocket `REQ`; tidak ada REST feed. Metadata kind 0 untuk profil utama dan penulis catatan juga diambil dari relay publik pada daftar NIP-05 (`relay.primal.net`, `gitnostr.com`, `relay.ngit.dev`, `index.ngit.dev`, `relay.ditto.pub`) lalu digabung dengan fallback relay lokal/env.
- **Tulis khusus admin:** login dengan nsec (disimpan di `localStorage`) atau ekstensi NIP-07, lalu event ditandatangani dan dikirim lewat NIP-42 `AUTH`. Pubkey harus terdaftar di `APP_ADMIN_NPUBS`.
- **Data awal:** D1 diinisialisasi otomatis; jika tabel event kosong dan `SEED_DEMO=true`, Worker mengisi profil dan catatan demo bertanda tangan dari seed key deterministik. `SEED_DEMO` aktif di konfigurasi lokal/preview dan `false` di produksi. Profil publik `/api/meta`, NIP-05, dan NIP-11 memakai pubkey admin; seed author hanya dipakai untuk event demo (lihat `docs/Relay.md`).
- **Konten:** catatan Markdown GFM, unggah media Blossom (maks. 4 lampiran per catatan, 10 MB per media; JPEG/PNG/WebP/GIF/AVIF/MP4) dengan pemutar MP4 tertanam berbranding catatan di catatan, pratinjau tautan, konversi mata uang `$IDR` (kurs Frankfurter), balasan/thread, suka, bookmark NIP-51, fokus topik lokal, arsip ZIP event+media, arsip kode sumber (`notes.zip`) untuk Omarchy, dasbor status, tema terang/gelap/sistem, dan bahasa UI Indonesia/Inggris.
- **Media:** rute Blossom `/blossom/*` dengan autentikasi BUD-11; rute lama `/media/*` masih dilayani untuk kompatibilitas.
- **UI bilingual, bukan seluruh stack:** pesan UI punya paritas kunci `id`/`en` (407 kunci per bahasa), tetapi sebagian error klien, error/API Worker, NIP-11, dan teks ekspor masih berbahasa Indonesia.
- **Test terbatas:** `npm test` menjalankan unit test parser metadata kind 0/topik fokus serta smoke test generator arsip kode sumber; verifikasi statis memakai `npm run check` dan build memakai `npm run build`.

## Fitur dan rute UI

| Rute | Isi |
| --- | --- |
| `/`, `/beranda` | Beranda dengan tab terbaru, populer, fokus topik, dan composer |
| `/jelajah` | Eksplorasi dengan tab pencarian dan tag |
| `/disimpan` | Bookmark pengguna (kind 10003) |
| `/arsip` | Ekspor arsip ZIP |
| `/catatan/<id>` | Detail catatan, balasan, suka, bookmark |
| `/tigefa`, `/profil` | Profil penulis dan daftar catatannya |
| `/dashboard` | Statistik relay, Blossom, dan probe kesehatan |

## Endpoint Worker

| Path | Perilaku |
| --- | --- |
| `/relay`, `/nostr` | WebSocket relay (upgrade) atau dokumen NIP-11 JSON (`GET`/`HEAD`/`OPTIONS`) |
| `/blossom`, `/blossom/upload`, `/blossom/<sha256>[.<ext>]` | Deskriptor, unggah (`PUT`), baca (`GET`/`HEAD`), hapus (`DELETE`) media Blossom |
| `/.well-known/nostr.json` | NIP-05 `sugeng`/`tigefa`/`_` → pubkey admin, payload sama seperti `tigefa.dev` |
| `/api/health` | Health check; memicu inisialisasi/seed D1 |
| `/api/meta` | Profil aplikasi, status admin, statistik ringkas, info relay/media, fokus |
| `/api/dashboard` | Statistik operasional dan probe untuk dasbor |
| `/api/rates?base=IDR` | Kurs mata uang (Frankfurter, di-cache di D1) |
| `/api/preview?url=...` | Metadata Open Graph dengan proteksi SSRF |
| `/api/export` | Arsip ZIP event, media, dan skrip restore |
| `/media/*` | Rute media lama (key `notes/<id>/<id>.<ext>`) |
| selain itu | Fallback SPA ke `dist/` |

Detail protokol: [docs/Relay.md](docs/Relay.md) dan [docs/Blossom.md](docs/Blossom.md).

## Menjalankan lokal

Prasyarat: Node.js + npm (Wrangler terpasang sebagai dependency proyek). Tidak perlu akun Cloudflare untuk mode lokal.

```bash
npm install
npm run dev
```

`npm run dev` menjalankan `npm run build` (arsip kode sumber + `vite build`) lalu `wrangler dev` dengan konfigurasi utama (`wrangler.jsonc`): D1 lokal dan **tanpa binding R2**, sehingga unggahan Blossom disimpan ke tabel D1 `media_blobs`. Buka URL yang dicetak Wrangler; panggil `/api/meta` atau buka aplikasi sekali untuk memicu pembuatan skema dan seed demo.

Script lain:

| Perintah | Fungsi |
| --- | --- |
| `npm test` | Unit test parser metadata kind 0, topik fokus, dan arsip kode sumber (`node --test`) |
| `npm run check` | TypeScript `tsc --noEmit` |
| `npm run build` | Buat ulang `public/notes.zip` lalu build Vite ke `dist/` |
| `npm run preview` | `vite preview` untuk hasil build |
| `npm run deploy` | `npm run build && wrangler deploy` (tanpa `--env production`) |
| `npm run archive` | Membuat `public/notes.zip` (arsip kode sumber); juga dijalankan otomatis oleh `npm run build` |

## Konfigurasi

Variabel di `wrangler.jsonc`:

| Variabel | Default | Catatan |
| --- | --- | --- |
| `APP_NAME` | `catatan` | Nama aplikasi, dipakai di judul/NIP-11/deskriptor Blossom |
| `APP_AUTHOR_NAME` | `Tigefa` | Nama profil fallback |
| `APP_AUTHOR_HANDLE` | `tigefa` | Handle NIP-05 (dicocokkan lowercase persis) |
| `APP_AUTHOR_BIO` | teks Indonesia | Bio profil fallback kind 0 |
| `APP_AUTHOR_LOCATION` | `Indonesia` | Lokasi profil fallback |
| `APP_AUTHOR_FOCUS` | `menulis, kerja, desain` | Topik fokus dipisah koma; dipakai filter lokal tab Fokus |
| `APP_ADMIN_NPUBS` | satu npub admin | Daftar npub/hex dipisah whitespace atau koma; fallback ke default jika kosong/tidak valid |

Binding:

- `DB` — D1 `tigefa-notes` (skema dibuat otomatis; tidak ada file migrasi).
- `NOSTR_RELAY` — Durable Object `NostrRelay`, satu instance logis `main`.
- `MEDIA` — hanya di blok `env.production`, bucket R2 `tigefa-notes-media`; di luar itu media jatuh ke D1.
- `ASSETS` — static assets `dist/` dengan fallback SPA dan `run_worker_first: true`.

Blok `env.production` menambahkan R2 dan Custom Domain `tigefa.top` dengan variabel yang sama, kecuali `SEED_DEMO=false`. Karena `npm run deploy` tidak meneruskan `--env production`, deploy yang memakai R2/domain harus menjalankan `npx wrangler deploy --env production` (atau mengubah script).

## Identitas admin dan seed

Default admin dari `wrangler.jsonc`:

```text
npub1mazv30wv7ps559ldtcucjghjxfu8wmma2xfy22dl4y5zcaxehe8qjpgyh3
```

Hex pubkey admin tersebut adalah `df44c8bdccf0614a17ed5e398922f23278776f7d51924529bfa9282c74d9be4e`. NIP-05, fallback profil `/api/meta`, dan NIP-11 `/relay` memakai pubkey admin pertama dari `APP_ADMIN_NPUBS`. `/.well-known/nostr.json` di `tigefa.top` mengikuti `tigefa.dev`: nama `sugeng`, `tigefa`, dan `_` dipetakan ke pubkey admin dengan daftar relay publik yang sama.

Data demo (catatan, balasan, reaksi, dan kind 0 pendukung tampilan feed) tetap ditandatangani seed key deterministik (SHA-256 dari string seed di kode), dengan pubkey:

```text
npub1h9uejw344sdtf2thpmpa3hs3rnxpdl8v9tjqvd78hwhqhk8nr6js75p2w7
```

Seed ini hanya untuk data demo lokal/preview (`SEED_DEMO=true`); produksi memakai `SEED_DEMO=false` dan tidak mengisi ulang seed saat event kosong. Pubkey seed tidak boleh dimasukkan ke `APP_ADMIN_NPUBS`. Profil `/api/meta` membaca event kind 0 milik pubkey admin (`display_name`, `name`, `about`, `picture`, `banner`, `website`, `nip05`) dan mempertahankan fallback `APP_AUTHOR_*` untuk field yang tidak tersedia. Klien juga mengambil kind 0 terbaru dari relay publik NIP-05 untuk profil dan metadata penulis catatan; selama belum ada, nilainya berasal dari variabel `APP_AUTHOR_*`.

## Batasan yang diketahui saat ini

- Cakupan test otomatis masih terbatas pada parser metadata kind 0/topik fokus dan smoke test arsip kode sumber.
- Hanya satu admin/penulis; belum ada UI ubah profil, hapus catatan, atau hapus media Blossom (endpoint `DELETE /blossom/<sha256>` sudah ada).
- Relay tidak melakukan federasi keluar/masuk, tidak mengiklankan NIP-65, dan tidak mendukung autentikasi baca. Semua `REQ` publik. Klien hanya membaca event kind 0 metadata dari relay publik pada daftar NIP-05; catatan dan interaksi tetap memakai relay same-origin.
- Error klien tertentu, respons API/NIP-11, dan ekspor masih berbahasa Indonesia meskipun UI sudah id/en.
- Preview lokal/deploy default tidak punya R2; blob disimpan base64 di D1.

## Dokumentasi

- [Relay & NIP-05](docs/Relay.md) — protokol WebSocket, autentikasi, batas, dan semantik event.
- [Blossom](docs/Blossom.md) — unggah/baca/hapus media, autentikasi BUD-11, penyimpanan, dan statistik.
- [Lokalisasi](docs/Localization.md) — arsitektur id/en, format angka/tanggal, dan celah terjemahan.

## Lisensi

Dirilis di bawah [MIT + No Capture License (MITNC-1.1)](LICENSE). Hak cipta 2026 Sugeng Tigefa.
