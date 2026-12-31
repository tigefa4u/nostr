# Lokalisasi (Indonesia/Inggris)

UI `catatan` mendukung dua bahasa: Indonesia (`id`, default) dan Inggris (`en`). Implementasi terpusat di `src/localization/` dengan registry pesan per domain di `src/localization/messages/`. Dokumen ini mengikuti kode saat ini.

## File utama

| File | Peran |
| --- | --- |
| `src/localization/types.ts` | Tipe `Language = 'id' \| 'en'` dan `Locale = 'id-ID' \| 'en-US'` |
| `src/localization/LocalizationContext.tsx` | Provider, hook `useLocalization`, penyimpanan preferensi, `t()`, pembaruan `lang` dan meta dokumen |
| `src/localization/registry.ts` | Registry yang menggabungkan seluruh katalog `id` dan `en` serta mengekspor `MESSAGES` dan `TranslationKey` |
| `src/localization/messages/*.ts` | Katalog per domain: `shell`, `dashboard`, `composer`, `notes`, `pages` (masing-masing mengekspor `id` dan `en`) |

## Perilaku runtime

- Bahasa awal selalu `id`; tidak ada deteksi otomatis dari bahasa browser.
- Preferensi disimpan di `localStorage` dengan key `catatan.language`. Saat inisialisasi, akses storage dibungkus `try/catch`; bila storage diblokir, bahasa kembali ke `id`. Kegagalan menyimpan preferensi diabaikan.
- Setiap perubahan bahasa di `LocalizationProvider`:
  - memperbarui `<html lang="id|en">`;
  - memperbarui meta `description`, `og:locale` (`id_ID`/`en_US`), `og:title`, dan `og:description`;
  - memicu re-render komponen yang memakai `useLocalization().t`, termasuk view yang mengatur `document.title` melalui `t()` (mis. beranda, jelajah, arsip, dasbor, profil, detail catatan).
- `createAppTheme(mode, language)` meneruskan locale MUI (`idID` untuk `id`, `enUS` untuk `en`) sehingga label komponen MUI mengikuti bahasa.
- Nama rute, key `localStorage`, dan format ID tetap berbahasa Indonesia dan **tidak** berubah saat bahasa diganti.

## API terjemahan

```ts
const { language, setLanguage, t } = useLocalization();
t('shell.language.tooltip', { current: 'Indonesia' });
```

- `t(key, vars?)` mengganti placeholder `{name}` dengan nilai `vars`. Variabel yang tidak diberikan dibiarkan apa adanya sebagai `{name}` (tidak melempar error).
- Kunci bertipe dari katalog `id`; katalog `en` dideklarasikan sebagai `Record<keyof typeof id, string>`, sehingga `npm run check` gagal bila ada kunci `en` yang hilang atau berlebih di file domain tersebut.
- Registry menggabungkan katalog dengan spread (`...idShell`, `...idDashboard`, dst.). Kunci harus ber-namespace (mis. `shell.*`, `dashboard.*`); kunci duplikat antar-file akan saling menimpa tanpa error runtime.

## Katalog pesan saat ini

| Domain | Kunci `id` | Kunci `en` | Cakupan |
| --- | ---: | ---: | --- |
| `shell` | 59 | 59 | Navigasi, tema, bahasa, akun, umpan umum, pencarian, bookmark |
| `dashboard` | 84 | 84 | Statistik, grafik, tabel, probe relay/Blossom |
| `composer` | 82 | 82 | Composer Markdown, unggah media, tag, pratinjau, kirim |
| `notes` | 77 | 77 | Kartu catatan, thread, balasan, suka, bookmark, menu, media, video |
| `pages` | 105 | 105 | Beranda, jelajah, arsip, detail, profil, halaman error |
| **Total** | **407** | **407** | Seluruh kunci UI cocok 1:1 |

Katalog memakai bentuk objek biasa; tidak ada helper plural CLDR otomatis. Bila perlu variasi tunggal/jamak, gunakan kunci terpisah atau pilih di pemanggil.

## Menambah atau mengubah teks

1. Tambahkan kunci baru dengan prefix domain di `src/localization/messages/<domain>.ts` **pada kedua** objek `id` dan `en`.
2. Gunakan placeholder `{nama}` dan kirim nilai lewat argumen kedua `t`.
3. Panggil `t('domain.key', ...)` di komponen; hindari menaruh string UI langsung di JSX.
4. Jalankan `npm run check` untuk memastikan kunci `en` sesuai tipe `id`, lalu `npm run build`.
5. Uji manual: buka aplikasi, ganti bahasa lewat menu terjemahan di header (`LanguageButton` di `src/App.tsx`), muat ulang halaman, dan pastikan `<html lang>`, judul tab yang diatur view, serta meta tetap sesuai.

## Format angka, tanggal, dan mata uang

`src/lib/format.ts` menyediakan helper sadar-locale:

- `formatNumber`, `compactNumber` (Intl `id-ID`/`en-US`), `relativeTime`, `relativeLabel`, `fullDate`, `shortDate`, `timeZoneLabel`.
- Zona waktu tampilan dikunci ke `Asia/Jakarta` (WIB), dengan label zona waktu yang dilokalkan.
- Format mata uang/kurs (`FxRates`) dan format tanggal di Composer memakai locale aktif; komponen grafik dasbor juga mengikuti locale dari context.

## Celah yang masih ada (status saat ini)

Paritas kunci hanya menjamin pesan UI yang sudah dipindahkan ke katalog. Teks berikut masih hardcoded Indonesia dan tidak berubah saat bahasa diganti ke Inggris:

- Default/error klien di `src/lib/api.ts` (`Permintaan gagal...`, error unggah gambar), `src/lib/nostrClient.tsx` (sekitar 12 pesan error login/tanda tangan/upload), `src/lib/nostrData.ts` (error baca/tulis relay), dan toast di `src/lib/useFeed.ts`.
- Error API Worker, pesan validasi, deskripsi NIP-11, serta teks server pada `/api/export` dan README/restore script arsip (format tanggal arsip juga dikunci ke `id-ID`).
- Nama profil/biografi seed dan atribut `alt` gambar bawaan tidak diterjemahkan.
- Label yang berasal dari data Nostr (nama penulis, isi catatan, tag) tentu tidak diterjemahkan.
- Bahasa tidak disinkronkan ke URL, tidak dideteksi dari browser, dan tidak dikirim ke server (request API/relay tidak membawa preferensi bahasa); error server karena itu selalu berbahasa Indonesia.

## Verifikasi

- `npm run check` memvalidasi tipe dan paritas kunci per file domain (bukan cakupan runtime).
- `npm run build` memastikan build produksi berhasil.
- Tidak ada test otomatis untuk lokalisasi; verifikasi perilaku dilakukan manual di browser dengan mengganti bahasa dan memeriksa penyimpanan `catatan.language`, atribut `<html lang>`, serta metadata dokumen.
