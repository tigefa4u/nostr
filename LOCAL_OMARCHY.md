# Menjalankan `catatan` di Omarchy (Arch Linux)

Panduan ini menjelaskan cara menjalankan proyek `tigefa-notes` / `catatan` dari nol di Omarchy, mencoba versi lokal, lalu men-deploy-nya ke Cloudflare. Proyek ini adalah SPA React 19 + MUI 7 + Vite 7 yang dilayani Cloudflare Worker, dengan D1 sebagai penyimpanan event Nostr dan Durable Object sebagai koordinator relay.

## 1. Prasyarat

- Node.js 22 LTS atau lebih baru dan `npm`
- Git (opsional, untuk mengambil proyek dari repositori)
- Akun Cloudflare dan zona domain (hanya untuk deploy produksi)

Di Omarchy/Arch, paket dasar bisa dipasang dengan:

```bash
sudo pacman -S nodejs npm git
```

Proyek menyediakan `mise.toml`; bila memakai `mise`:

```bash
mise install
```

Pastikan versi yang terpasang cukup baru:

```bash
node --version
npm --version
```

## 2. Siapkan dan pasang proyek

Ekstrak arsip proyek ke folder kerja. Uraian file berada di akar arsip, jadi ekstrak di dalam folder tujuan:

```bash
mkdir -p ~/Projects/tigefa-notes
cd ~/Projects/tigefa-notes
unzip ~/Downloads/notes-project.zip
npm ci
```

Jika `npm ci` gagal karena lockfile tidak cocok dengan versi platform, jalankan `npm install` sebagai fallback.

## 3. Jalankan secara lokal

```bash
npm run dev
```

Perintah itu membangun aplikasi (termasuk membuat ulang arsip proyek) lalu menjalankan `wrangler dev` dengan konfigurasi utama `wrangler.jsonc`:

- D1 lokal (`DB`) dipakai untuk event Nostr, cache, rate limit, dan cadangan media.
- Tidak ada binding R2 di konfigurasi utama, jadi unggahan Blossom disimpan ke tabel D1 `media_blobs`.
- `SEED_DEMO=true`, sehingga catatan contoh dibuat saat basis data kosong.

Buka URL yang dicetak Wrangler (biasanya <http://localhost:8787>). Panggil `/api/meta` atau buka halaman utama untuk memicu pembuatan skema dan seed. Relay WebSocket lokal ada di `ws://localhost:8787/relay` dan alias `/nostr`.

Perintah lain yang berguna:

| Perintah | Fungsi |
| --- | --- |
| `npm test` | Unit test parser metadata kind 0 dan topik fokus |
| `npm run check` | Pemeriksaan tipe TypeScript (`tsc --noEmit`) |
| `npm run build` | Membangun arsip proyek lalu aplikasi Vite ke `dist/` |
| `npm run archive` | Membuat `public/notes.zip` saja |

Arsip proyek (`public/notes.zip`) dibuat dari kode sumber saat build. `node_modules`, `dist`, `.wrangler`, `.git`, `uploads`, dan file lingkungan/rahasia tidak dimasukkan.

## 4. Konfigurasi aplikasi

Semua variabel ada di `wrangler.jsonc`:

| Variabel | Keterangan |
| --- | --- |
| `APP_NAME` | Nama aplikasi (judul, NIP-11, deskriptor Blossom) |
| `APP_AUTHOR_NAME`, `APP_AUTHOR_HANDLE`, `APP_AUTHOR_BIO`, `APP_AUTHOR_LOCATION`, `APP_AUTHOR_FOCUS` | Fallback profil penulis dan topik fokus lokal |
| `APP_ADMIN_NPUBS` | Pubkey yang boleh menulis event, dipisah koma/spasi (npub atau hex 64 karakter) |
| `SEED_DEMO` | Isi data demo saat tabel event kosong; `false` di blok produksi |

Default admin adalah npub di `wrangler.jsonc`. Untuk memakai kunci sendiri, ganti `APP_ADMIN_NPUBS` dengan npub/hex pubkey Anda. Jangan menambahkan pubkey seed demo ke daftar admin.

Skema D1 dibuat otomatis dan idempoten saat request API/Blossom atau koneksi relay pertama; tidak ada file migrasi terpisah. Seed hanya berjalan lewat request API/Blossom (misalnya `/api/health` atau `/api/meta`), bukan lewat koneksi relay saja.

## 5. Siapkan resource Cloudflare

Masuk ke akun Cloudflare yang memiliki domain tujuan:

```bash
npx wrangler login
npx wrangler whoami
```

Jika memakai akun/domain sendiri, sesuaikan `wrangler.jsonc`:

1. Buat database D1 dan ganti `database_id` di blok utama serta `env.production`:

   ```bash
   npx wrangler d1 create tigefa-notes
   ```

2. Buat bucket R2 untuk produksi dan samakan `bucket_name`:

   ```bash
   npx wrangler r2 bucket create tigefa-notes-media
   ```

3. Atur `routes` di blok `env.production`. Bawaan proyek memakai custom domain `tigefa.top`; jika zona tersebut tidak ada di akun yang sama, hapus blok `routes` lalu pasang custom domain lewat dashboard Cloudflare.

4. Sesuaikan `APP_*` dan `APP_ADMIN_NPUBS` bila perlu. Produksi memakai `SEED_DEMO=false`.

## 6. Deploy produksi

Jalankan pemeriksaan lalu deploy eksplisit ke environment produksi:

```bash
npm test
npm run check
npx wrangler deploy --env production
```

Gunakan `--env production` agar binding R2 (`MEDIA`), domain kustom, dan `SEED_DEMO=false` ikut terpakai. `npm run deploy` memanggil `wrangler deploy` tanpa `--env production`, sehingga tidak memakai blok produksi tersebut.

Setelah deploy, verifikasi:

```bash
curl https://tigefa.top/api/health
curl https://tigefa.top/.well-known/nostr.json
```

## 7. Memulihkan arsip catatan

Arsip `notes.zip` yang diunduh dari halaman **Arsip** di aplikasi berisi `data/notes.json`, `data/notes.md`, `data/notes.sql`, folder `media/`, dan skrip `restore-media.sh`. Ekstrak arsip tersebut, lalu jalankan dari foldernya:

```bash
# Database D1 lokal
npx wrangler d1 execute tigefa-notes --local --file=data/notes.sql
bash restore-media.sh --local

# Database D1 produksi dan bucket R2 produksi
npx wrangler d1 execute tigefa-notes --remote --file=data/notes.sql
bash restore-media.sh --remote
```

Event di arsip adalah event Nostr NIP-01 bertanda tangan biasa; event tersebut bisa diimpor ke relay Nostr lain selama tanda tangan dan relasinya valid.

## 8. Biasakan sebelum mengubah kode

```bash
npm test
npm run check
npm run build
```

Build menjalankan `scripts/make-archive.mjs`, membangun SPA ke `dist/`, dan menyertakan `public/notes.zip` sebagai aset statis. Setelah perubahan kode, jalankan minimal test dan pemeriksaan tipe sebelum deploy.

Dokumentasi lain ada di folder `docs/`: `Relay.md` (protokol relay dan NIP-05), `Blossom.md` (media), dan `Localization.md` (bahasa Indonesia/Inggris).
