/** Tipe yang dipakai bersama oleh Worker dan antarmuka React. */

export const MAX_NOTE_LENGTH = 4000;
export const MAX_IMAGES = 4;
export const MAX_MEDIA_BYTES = 10 * 1024 * 1024;

export interface NoteImage {
  id: string;
  url: string;
  mime: string;
  size: number;
  width?: number | null;
  height?: number | null;
}

/** Lampiran video (MP4) dikenali dari MIME imeta atau ekstensi URL lama. */
export function isVideoMedia(media: Pick<NoteImage, 'mime' | 'url'>): boolean {
  if (media.mime.toLowerCase().startsWith('video/')) return true;
  return /\.mp4(?:$|[?#])/i.test(media.url);
}

/** Metadata Open Graph yang diambil server untuk tautan di dalam catatan. */
export interface LinkPreview {
  url: string;
  title: string;
  description: string;
  image: string | null;
  siteName: string | null;
}

export interface Note {
  id: string;
  body: string;
  parentId: string | null;
  /** Id event akar utas (NIP-10), bila ada. */
  rootId: string | null;
  createdAt: number;
  updatedAt: number;
  likeCount: number;
  replyCount: number;
  bookmarkCount: number;
  liked: boolean;
  bookmarked: boolean;
  images: NoteImage[];
  author: {
    name: string;
    handle: string;
    pubkey: string;
    picture?: string;
  };
}

export interface FeedResponse {
  notes: Note[];
  nextOffset: number | null;
}

export interface ThreadResponse {
  note: Note;
  ancestors: Note[];
  replies: Note[];
}

export interface TrendingTag {
  tag: string;
  count: number;
}

export interface MetaResponse {
  profile: {
    name: string;
    handle: string;
    bio: string;
    location: string;
    /** Topik fokus (dipisah koma) untuk feed Fokus di linimasa. */
    focus: string;
    pubkey: string;
    nip05?: string;
    picture?: string;
    banner?: string;
    website?: string;
  };
  stats: {
    notes: number;
    replies: number;
    likes: number;
  };
  trending: TrendingTag[];
  /** Pubkey hex admin relay yang boleh masuk dan menulis event. */
  adminPubkeys: string[];
  /** Alamat relay dan media server yang diumumkan untuk aplikasi ini. */
  discovery: {
    relay: string;
    blossom: string;
  };
  archive: {
    sourceZip: string;
    exportUrl: string;
  };
}

export interface ToggleResponse {
  active: boolean;
  count: number;
}

export interface ApiError {
  error: string;
  message: string;
}

/** Respons kurs referensi dari proxy Worker (sumber: Frankfurter). */
export interface RatesResponse {
  base: string;
  /** Tanggal publikasi kurs (YYYY-MM-DD) dari bank sentral. */
  date: string;
  /** Nilai 1 unit `base` dalam mata uang kutipan. */
  rates: Record<string, number>;
  fetchedAt: number;
  source: 'frankfurter';
  /** True bila layanan sumber gagal dan yang ditampilkan adalah cache lama. */
  stale?: boolean;
}

export interface DashboardDailyPoint {
  /** Tanggal WIB (YYYY-MM-DD). */
  date: string;
  notes: number;
  replies: number;
  likes: number;
  events: number;
  media: number;
}

export interface DashboardMediaItem {
  key: string;
  url: string;
  size: number;
  mime: string;
  uploadedAt: number;
}

export interface DashboardRecentEvent {
  id: string;
  pubkey: string;
  kind: number;
  createdAt: number;
  preview: string;
}

export interface DashboardResponse {
  generatedAt: number;
  stats: {
    notes: number;
    replies: number;
    likes: number;
    events: number;
    authors: number;
  };
  daily: DashboardDailyPoint[];
  kinds: Array<{ kind: number; count: number }>;
  trending: TrendingTag[];
  relay: {
    url: string;
    name: string;
    version: string;
    description: string;
    supportedNips: number[];
    authRequired: boolean;
    restrictedWrites: boolean;
    connectedClients: number;
    activeSubscriptions: number;
    lastEventAt: number | null;
  };
  blossom: {
    url: string;
    name: string;
    storage: 'r2' | 'd1';
    restricted: boolean;
    blobs: number;
    bytes: number;
    /** True bila penghitungan objek R2 mencapai batas halaman. */
    truncated: boolean;
    recent: DashboardMediaItem[];
    lastUploadAt: number | null;
    storageError?: string;
  };
  recentEvents: DashboardRecentEvent[];
}

export interface ExportNote {
  id: string;
  parentId: string | null;
  body: string;
  createdAt: string;
  updatedAt: string;
  likeCount: number;
  replyCount: number;
  bookmarkCount: number;
  images: Array<{
    id: string;
    file: string;
    mime: string;
    size: number;
  }>;
}
