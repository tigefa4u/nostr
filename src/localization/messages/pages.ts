// Keys owned by page views (profile, explore, saved, archive), FX cards, and the brand link.
export const id = {
  'pages.common.loadingMore': 'Memuat…',
  'pages.common.loadMore': 'Muat lebih banyak',

  'pages.profile.documentTitle': '{name} (@{handle}) — catatan',
  'pages.profile.title': 'Profil',
  'pages.profile.tabsAria': 'Bagian profil',
  'pages.profile.tab.notes': 'Catatan',
  'pages.profile.tab.media': 'Media',
  'pages.profile.tab.replies': 'Balasan',
  'pages.profile.identityAria': 'Identitas profil',
  'pages.profile.share': 'Salin tautan profil',
  'pages.profile.shareCopied': 'Tautan profil disalin.',
  'pages.profile.shareBlocked': 'Browser tidak mengizinkan penyalinan tautan.',
  'pages.profile.stat.notes': 'Catatan',
  'pages.profile.stat.replies': 'Balasan',
  'pages.profile.stat.likes': 'Suka',
  'pages.profile.focus': 'Fokus:',
  'pages.profile.empty.media.title': 'Belum ada gambar',
  'pages.profile.empty.media.description':
    'Lampirkan gambar pada catatan atau balasan, nanti semuanya terkumpul di sini.',
  'pages.profile.empty.replies.title': 'Belum ada balasan',
  'pages.profile.empty.replies.description': 'Balasan yang pernah ditulis akan muncul di tab ini.',
  'pages.profile.empty.notes.title': 'Belum ada catatan',
  'pages.profile.empty.notes.description': 'Catatan yang diterbitkan akan tampil di sini.',
  'pages.profile.empty.action': 'Tulis di beranda',
  'pages.profile.sectionAria': 'Bagian {tab} dari profil {name}',
  'pages.profile.end': 'Sampai di sini dulu.',

  'pages.explore.documentTitle': 'Jelajah — catatan',
  'pages.explore.documentTitle.query': '“{q}” — catatan',
  'pages.explore.documentTitle.tag': '#{tag} — catatan',
  'pages.explore.title': 'Jelajah',
  'pages.explore.subtitle.tag': 'Catatan yang memakai tagar ini',
  'pages.explore.subtitle.search': 'Hasil pencarian di seluruh catatan dan balasan',
  'pages.explore.subtitle.default': 'Temukan catatan lewat kata kunci atau tagar',
  'pages.explore.clear': 'Hapus',
  'pages.explore.tabsAria': 'Jenis hasil jelajah',
  'pages.explore.tab.top': 'Teratas',
  'pages.explore.tab.latest': 'Terbaru',
  'pages.explore.tab.media': 'Media',
  'pages.explore.tab.replies': 'Balasan',
  'pages.explore.search.placeholder': 'Cari kata, atau ketik #tagar…',
  'pages.explore.search.aria': 'Cari catatan',
  'pages.explore.search.clear': 'Bersihkan pencarian',
  'pages.explore.trending': 'Tagar yang sering dipakai',
  'pages.explore.empty.title': 'Tidak ada yang cocok',
  'pages.explore.empty.filtered':
    'Coba kata kunci yang lebih pendek, tagar lain, atau lihat tab yang berbeda.',
  'pages.explore.empty.default': 'Belum ada catatan untuk dijelajahi. Mulai dari beranda.',
  'pages.explore.empty.clear': 'Hapus pencarian',
  'pages.explore.empty.home': 'Ke beranda',
  'pages.explore.resultsAria': 'Hasil jelajah',
  'pages.explore.end': 'Akhir dari hasil ini.',

  'pages.saved.documentTitle': 'Disimpan — catatan',
  'pages.saved.title': 'Disimpan',
  'pages.saved.subtitle': 'Catatan yang kamu simpan di perangkat ini',
  'pages.saved.empty.title': 'Belum ada catatan tersimpan',
  'pages.saved.empty.description':
    'Masuk Nostr lalu tekan ikon pita di sebuah catatan. Simpanan tersimpan sebagai daftar NIP-51 milik pubkey-mu.',
  'pages.saved.empty.action': 'Kembali ke beranda',
  'pages.saved.listAria': 'Catatan tersimpan',
  'pages.saved.end': 'Itu semua simpananmu.',

  'pages.archive.documentTitle': 'Arsip — catatan',
  'pages.archive.title': 'Arsip',
  'pages.archive.subtitle': 'Bawa catatan dan kode ke perangkatmu sendiri',
  'pages.archive.lead': 'Data yang bisa kamu pegang sendiri adalah catatan yang benar-benar milikmu.',
  'pages.archive.intro':
    'Ada dua arsip: satu berisi catatan terkini beserta gambarnya, satu lagi berisi proyek lengkap untuk dilanjutkan di Omarchy.',
  'pages.archive.export.heading': 'Ekspor catatan terkini',
  'pages.archive.export.meta':
    '{notes} catatan · {replies} balasan · dibuat langsung dari relay Nostr',
  'pages.archive.export.body.before': 'Menghasilkan',
  'pages.archive.export.body.after':
    'yang selalu sesuai isi basis data saat tombol ditekan.',
  'pages.archive.export.toast': 'Menyiapkan notes.zip dari catatan terkini…',
  'pages.archive.export.button': 'Unduh catatan terkini (notes.zip)',
  'pages.archive.export.item.raw':
    'notes.json — semua event Nostr mentah (kind 0, 1, 7) beserta tanda tangannya',
  'pages.archive.export.item.markdown': 'notes.md — arsip yang nyaman dibaca atau dicetak',
  'pages.archive.export.item.sql':
    'notes.sql — perintah untuk memulihkan event ke tabel Nostr di D1',
  'pages.archive.export.item.media': 'media/ — gambar asli',
  'pages.archive.export.item.readme':
    'README.md + restore-media.sh — panduan Omarchy dan skrip unggah media',
  'pages.archive.source.heading': 'Proyek lengkap untuk Omarchy',
  'pages.archive.source.meta': 'Kode sumber + panduan lokal · tetap bernama notes.zip',
  'pages.archive.source.item.stack':
    'Seluruh kode sumber: React + Material UI, Worker, skema D1, dan konfigurasi Wrangler',
  'pages.archive.source.item.lockfile':
    'package.json + package-lock.json untuk pemasangan yang reprodusibel',
  'pages.archive.source.item.guide': 'LOCAL_OMARCHY.md berisi langkah lengkap dari nol sampai deploy',
  'pages.archive.source.item.seed':
    'Data contoh otomatis muncul saat pertama kali dijalankan secara lokal',
  'pages.archive.source.button': 'Unduh proyek untuk Omarchy',
  'pages.archive.source.note':
    'Catatan: arsip proyek adalah salinan kode saat build terakhir. Untuk data terbaru, gunakan ekspor di atas.',
  'pages.archive.guide.heading': 'Melanjutkan di Omarchy',
  'pages.archive.guide.step1': '1. Ekstrak dan pasang',
  'pages.archive.guide.step2': '2. Jalankan secara lokal',
  'pages.archive.guide.step2.comment': '# buka http://localhost:8787',
  'pages.archive.guide.step2.note':
    'Wrangler menyediakan D1 dan R2 mode lokal. Data contoh muncul otomatis saat basis data masih kosong.',
  'pages.archive.guide.step3': '3. Pulihkan catatan lama (opsional)',
  'pages.archive.guide.step3.comment':
    '# jalankan dari folder hasil ekstrak notes.zip (ekspor catatan)',
  'pages.archive.guide.step3.before': 'Untuk Cloudflare, ganti',
  'pages.archive.guide.step3.between': 'menjadi',
  'pages.archive.guide.step3.after': 'dan sesuaikan nama bucket di',
  'pages.archive.customDomain.label': 'Domain kustom:',
  'pages.archive.customDomain.before':
    'Saat deploy ke Cloudflare, domain ini dipasang lewat route',
  'pages.archive.customDomain.after':
    'sehingga zona tigefa.top perlu berada di akun Cloudflare yang sama.',

  'pages.fx.aria': 'Kurs referensi {base}',
  'pages.fx.label': 'Kurs referensi',
  'pages.fx.updated': 'per {date}',
  'pages.fx.stale': ' · data tersimpan',
  'pages.fx.loadingAria': 'Memuat kurs {base}',
  'pages.fx.loading': 'Memuat nilai tukar ${base}…',
  'pages.fx.error': 'Kurs ${base} belum bisa dimuat. {message}',
  'pages.fx.retry': 'Coba lagi',
  'pages.fx.defaultError': 'Kurs gagal dimuat.',
  'pages.fx.source':
    'Sumber: Frankfurter, kurs referensi bank sentral (ECB) · nilai indikatif, bukan kurs transaksi.',

  'pages.brand.homeAria': 'catatan — kembali ke beranda',
} as const;

export const en: Record<keyof typeof id, string> = {
  'pages.common.loadingMore': 'Loading…',
  'pages.common.loadMore': 'Load more',

  'pages.profile.documentTitle': '{name} (@{handle}) — catatan',
  'pages.profile.title': 'Profile',
  'pages.profile.tabsAria': 'Profile sections',
  'pages.profile.tab.notes': 'Notes',
  'pages.profile.tab.media': 'Media',
  'pages.profile.tab.replies': 'Replies',
  'pages.profile.identityAria': 'Profile identity',
  'pages.profile.share': 'Copy profile link',
  'pages.profile.shareCopied': 'Profile link copied.',
  'pages.profile.shareBlocked': 'The browser blocked copying the link.',
  'pages.profile.stat.notes': 'Notes',
  'pages.profile.stat.replies': 'Replies',
  'pages.profile.stat.likes': 'Likes',
  'pages.profile.focus': 'Focus:',
  'pages.profile.empty.media.title': 'No images yet',
  'pages.profile.empty.media.description':
    'Attach images to notes or replies and they will all gather here.',
  'pages.profile.empty.replies.title': 'No replies yet',
  'pages.profile.empty.replies.description': 'Replies you write will show up in this tab.',
  'pages.profile.empty.notes.title': 'No notes yet',
  'pages.profile.empty.notes.description': 'Published notes will appear here.',
  'pages.profile.empty.action': 'Write on home',
  'pages.profile.sectionAria': '{tab} section of {name}’s profile',
  'pages.profile.end': 'That’s all for now.',

  'pages.explore.documentTitle': 'Explore — catatan',
  'pages.explore.documentTitle.query': '“{q}” — catatan',
  'pages.explore.documentTitle.tag': '#{tag} — catatan',
  'pages.explore.title': 'Explore',
  'pages.explore.subtitle.tag': 'Notes using this hashtag',
  'pages.explore.subtitle.search': 'Search results across notes and replies',
  'pages.explore.subtitle.default': 'Find notes by keyword or hashtag',
  'pages.explore.clear': 'Clear',
  'pages.explore.tabsAria': 'Explore result types',
  'pages.explore.tab.top': 'Top',
  'pages.explore.tab.latest': 'Latest',
  'pages.explore.tab.media': 'Media',
  'pages.explore.tab.replies': 'Replies',
  'pages.explore.search.placeholder': 'Search words, or type #hashtag…',
  'pages.explore.search.aria': 'Search notes',
  'pages.explore.search.clear': 'Clear search',
  'pages.explore.trending': 'Frequently used hashtags',
  'pages.explore.empty.title': 'Nothing matches',
  'pages.explore.empty.filtered':
    'Try a shorter keyword, another hashtag, or a different tab.',
  'pages.explore.empty.default': 'No notes to explore yet. Start from home.',
  'pages.explore.empty.clear': 'Clear search',
  'pages.explore.empty.home': 'Go home',
  'pages.explore.resultsAria': 'Explore results',
  'pages.explore.end': 'End of these results.',

  'pages.saved.documentTitle': 'Saved — catatan',
  'pages.saved.title': 'Saved',
  'pages.saved.subtitle': 'Notes you saved on this device',
  'pages.saved.empty.title': 'No saved notes yet',
  'pages.saved.empty.description':
    'Sign in to Nostr, then press the ribbon icon on a note. Saves are stored as a NIP-51 list owned by your pubkey.',
  'pages.saved.empty.action': 'Back to home',
  'pages.saved.listAria': 'Saved notes',
  'pages.saved.end': 'That’s everything you saved.',

  'pages.archive.documentTitle': 'Archive — catatan',
  'pages.archive.title': 'Archive',
  'pages.archive.subtitle': 'Bring your notes and code to your own device',
  'pages.archive.lead':
    'Data you can hold yourself is data that truly belongs to you.',
  'pages.archive.intro':
    'There are two archives: one with your latest notes and their images, and one with the full project to carry on with in Omarchy.',
  'pages.archive.export.heading': 'Export latest notes',
  'pages.archive.export.meta':
    '{notes} notes · {replies} replies · built straight from the Nostr relay',
  'pages.archive.export.body.before': 'Produces',
  'pages.archive.export.body.after':
    'that always matches the database contents when you press the button.',
  'pages.archive.export.toast': 'Preparing notes.zip from your latest notes…',
  'pages.archive.export.button': 'Download latest notes (notes.zip)',
  'pages.archive.export.item.raw':
    'notes.json — every raw Nostr event (kinds 0, 1, 7) with its signature',
  'pages.archive.export.item.markdown': 'notes.md — an archive that is pleasant to read or print',
  'pages.archive.export.item.sql':
    'notes.sql — statements to restore events into the D1 Nostr tables',
  'pages.archive.export.item.media': 'media/ — original images',
  'pages.archive.export.item.readme':
    'README.md + restore-media.sh — Omarchy guide and media upload script',
  'pages.archive.source.heading': 'Full project for Omarchy',
  'pages.archive.source.meta': 'Source code + local guide · still named notes.zip',
  'pages.archive.source.item.stack':
    'The whole source: React + Material UI, the Worker, the D1 schema, and Wrangler config',
  'pages.archive.source.item.lockfile':
    'package.json + package-lock.json for reproducible installs',
  'pages.archive.source.item.guide': 'LOCAL_OMARCHY.md with every step from scratch to deploy',
  'pages.archive.source.item.seed':
    'Sample data appears automatically on the first local run',
  'pages.archive.source.button': 'Download the project for Omarchy',
  'pages.archive.source.note':
    'Note: the project archive is a copy of the code at the last build. For fresh data, use the export above.',
  'pages.archive.guide.heading': 'Continuing on Omarchy',
  'pages.archive.guide.step1': '1. Extract and install',
  'pages.archive.guide.step2': '2. Run locally',
  'pages.archive.guide.step2.comment': '# open http://localhost:8787',
  'pages.archive.guide.step2.note':
    'Wrangler provides local D1 and R2. Sample data appears automatically while the database is still empty.',
  'pages.archive.guide.step3': '3. Restore old notes (optional)',
  'pages.archive.guide.step3.comment':
    '# run from the extracted notes.zip folder (the notes export)',
  'pages.archive.guide.step3.before': 'For Cloudflare, replace',
  'pages.archive.guide.step3.between': 'with',
  'pages.archive.guide.step3.after': 'and adjust the bucket name in',
  'pages.archive.customDomain.label': 'Custom domain:',
  'pages.archive.customDomain.before':
    'When deploying to Cloudflare, this domain is attached through the route',
  'pages.archive.customDomain.after':
    'so the tigefa.top zone needs to be on the same Cloudflare account.',

  'pages.fx.aria': 'Reference rates {base}',
  'pages.fx.label': 'Reference rates',
  'pages.fx.updated': 'as of {date}',
  'pages.fx.stale': ' · cached data',
  'pages.fx.loadingAria': 'Loading {base} rates',
  'pages.fx.loading': 'Loading ${base} exchange rates…',
  'pages.fx.error': 'Could not load ${base} rates. {message}',
  'pages.fx.retry': 'Try again',
  'pages.fx.defaultError': 'Failed to load rates.',
  'pages.fx.source':
    'Source: Frankfurter, central bank (ECB) reference rates · indicative values, not transaction rates.',

  'pages.brand.homeAria': 'catatan — back to home',
};
