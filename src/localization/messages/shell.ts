// Keys owned by the app shell, navigation, theme, and language controls.
export const id = {
  'meta.title': 'catatan — Tigefa',
  'meta.description':
    'catatan — microblog pribadi Tigefa. Tulis pendek, simpan yang penting, ekspor kapan saja.',

  'shell.nav.home': 'Beranda',
  'shell.nav.explore': 'Jelajah',
  'shell.nav.saved': 'Disimpan',
  'shell.nav.dashboard': 'Dashboard',
  'shell.nav.profile': 'Profil',
  'shell.nav.archive': 'Arsip & ekspor',
  'shell.nav.mainAria': 'Navigasi utama',
  'shell.nav.bottomAria': 'Navigasi bawah',

  'shell.compose.short': 'Tulis',
  'shell.compose.action': 'Tulis catatan',
  'shell.compose.aria': 'Tulis catatan baru',

  'shell.footer': 'Dibuat dengan Material UI · data di D1 & R2 milikmu',
  'shell.dashboard.tooltip': 'Dashboard monitoring',
  'shell.dashboard.aria': 'Buka dashboard monitoring',
  'shell.archive.tooltip': 'Arsip & ekspor',
  'shell.archive.aria': 'Buka arsip dan ekspor',
  'shell.profile.aria': 'Buka profil',
  'shell.profile.namedAria': 'Profil {name}',

  'shell.theme.current.system': 'mengikuti sistem',
  'shell.theme.current.light': 'terang',
  'shell.theme.current.dark': 'gelap',
  'shell.theme.tooltip': 'Tema: {current}. Klik untuk mengganti.',
  'shell.theme.aria': 'Ganti tema terang atau gelap',

  'shell.language.aria': 'Ganti bahasa',
  'shell.language.tooltip': 'Bahasa: {current}. Klik untuk mengganti.',
  'shell.language.menuAria': 'Pilih bahasa',
  'shell.language.id': 'Bahasa Indonesia',
  'shell.language.en': 'English',

  'shell.aside.aria': 'Panel samping',
  'shell.search.placeholder': 'Cari di catatan',
  'shell.search.aria': 'Cari di catatan',
  'shell.nostr.title': 'Identitas Nostr',
  'shell.nostr.description':
    'Masuk dengan nsec atau ekstensi untuk menandatangani catatan dan menerbitkannya ke relay.',
  'shell.profile.focus': 'Fokus:',
  'shell.stats.notes.one': '{count} catatan',
  'shell.stats.notes.other': '{count} catatan',
  'shell.stats.notesUnit.one': 'catatan',
  'shell.stats.notesUnit.other': 'catatan',
  'shell.stats.likesUnit.one': 'suka',
  'shell.stats.likesUnit.other': 'suka',
  'shell.profile.view': 'Lihat profil',
  'shell.trending.title': 'Tagar hangat',

  'shell.archive.title': 'Bawa pulang catatanmu.',
  'shell.archive.description':
    'Ekspor semua catatan dan gambar dalam satu arsip, lalu lanjutkan di Omarchy.',
  'shell.archive.toast': 'Menyiapkan notes.zip dari catatan terkini…',
  'shell.archive.export': 'Ekspor .zip',
  'shell.archive.guide': 'Panduan',

  'shell.loading': 'Menyiapkan halaman…',
  'shell.notFound.title': 'Tidak ditemukan',
  'shell.notFound.documentTitle': 'Tidak ditemukan — catatan',
  'shell.notFound.heading': 'Halaman ini tidak ada di catatan.',
  'shell.notFound.description': 'Mungkin tautannya salah, atau catatannya sudah dipindahkan.',
  'shell.notFound.back': 'Kembali ke beranda',

  'shell.error.meta': 'Data aplikasi gagal dimuat.',
  'shell.error.title': 'Catatan belum bisa dibuka',
  'shell.error.server': 'Terjadi kesalahan saat menghubungi server.',
  'shell.error.retry': 'Coba lagi',
} as const;

export const en: Record<keyof typeof id, string> = {
  'meta.title': 'catatan — Tigefa',
  'meta.description':
    "catatan — Tigefa's personal microblog. Write short notes, keep what matters, export anytime.",

  'shell.nav.home': 'Home',
  'shell.nav.explore': 'Explore',
  'shell.nav.saved': 'Saved',
  'shell.nav.dashboard': 'Dashboard',
  'shell.nav.profile': 'Profile',
  'shell.nav.archive': 'Archive & export',
  'shell.nav.mainAria': 'Main navigation',
  'shell.nav.bottomAria': 'Bottom navigation',

  'shell.compose.short': 'Write',
  'shell.compose.action': 'Write a note',
  'shell.compose.aria': 'Write a new note',

  'shell.footer': 'Built with Material UI · your data lives in D1 & R2',
  'shell.dashboard.tooltip': 'Monitoring dashboard',
  'shell.dashboard.aria': 'Open monitoring dashboard',
  'shell.archive.tooltip': 'Archive & export',
  'shell.archive.aria': 'Open archive and export',
  'shell.profile.aria': 'Open profile',
  'shell.profile.namedAria': 'Profile {name}',

  'shell.theme.current.system': 'system',
  'shell.theme.current.light': 'light',
  'shell.theme.current.dark': 'dark',
  'shell.theme.tooltip': 'Theme: {current}. Click to switch.',
  'shell.theme.aria': 'Switch light or dark theme',

  'shell.language.aria': 'Change language',
  'shell.language.tooltip': 'Language: {current}. Click to switch.',
  'shell.language.menuAria': 'Choose language',
  'shell.language.id': 'Bahasa Indonesia',
  'shell.language.en': 'English',

  'shell.aside.aria': 'Side panel',
  'shell.search.placeholder': 'Search notes',
  'shell.search.aria': 'Search notes',
  'shell.nostr.title': 'Nostr identity',
  'shell.nostr.description':
    'Sign in with an nsec or browser extension to sign notes and publish them to the relay.',
  'shell.profile.focus': 'Focus:',
  'shell.stats.notes.one': '{count} note',
  'shell.stats.notes.other': '{count} notes',
  'shell.stats.notesUnit.one': 'note',
  'shell.stats.notesUnit.other': 'notes',
  'shell.stats.likesUnit.one': 'like',
  'shell.stats.likesUnit.other': 'likes',
  'shell.profile.view': 'View profile',
  'shell.trending.title': 'Trending tags',

  'shell.archive.title': 'Take your notes home.',
  'shell.archive.description':
    'Export every note and image as one archive, then carry on with Omarchy.',
  'shell.archive.toast': 'Preparing notes.zip from your latest notes…',
  'shell.archive.export': 'Export .zip',
  'shell.archive.guide': 'Guide',

  'shell.loading': 'Preparing the page…',
  'shell.notFound.title': 'Not found',
  'shell.notFound.documentTitle': 'Not found — catatan',
  'shell.notFound.heading': "This page isn't in catatan.",
  'shell.notFound.description': 'The link may be wrong, or the note has moved.',
  'shell.notFound.back': 'Back to home',

  'shell.error.meta': 'Failed to load app data.',
  'shell.error.title': "catatan couldn't open",
  'shell.error.server': 'Something went wrong while contacting the server.',
  'shell.error.retry': 'Try again',
};
