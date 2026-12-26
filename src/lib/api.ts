import type {
  DashboardResponse,
  FeedResponse,
  LinkPreview,
  MetaResponse,
  NoteImage,
  RatesResponse,
  ThreadResponse,
  ToggleResponse,
} from '../shared/types';
import { fetchFeedNostr, fetchGlobalProfileNostr, fetchThreadNostr, toggleNostr } from './nostrData';

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !(init.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(path, { ...init, headers });
  if (!response.ok) {
    let message = 'Permintaan gagal. Coba lagi.';
    try {
      const data = (await response.json()) as { message?: string };
      if (data.message) message = data.message;
    } catch {
      // Biarkan pesan bawaan jika respons bukan JSON.
    }
    throw new ApiError(response.status, message);
  }
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

export interface FeedQuery {
  view?: 'home' | 'saved' | 'media' | 'replies';
  sort?: 'latest' | 'popular';
  q?: string;
  tag?: string;
  /** Topik fokus (dipisah koma); catatan cocok bila menyebut salah satunya. */
  focus?: string;
  authors?: string[];
  limit?: number;
  offset?: number;
}

/* Semua data catatan berasal dari relay Nostr lewat WebSocket. */
export function fetchFeed(query: FeedQuery = {}, signal?: AbortSignal): Promise<FeedResponse> {
  return fetchFeedNostr(query, signal);
}

export function fetchThread(id: string, signal?: AbortSignal): Promise<ThreadResponse> {
  return fetchThreadNostr(id, signal);
}

export function toggleNote(id: string, action: 'like' | 'bookmark'): Promise<ToggleResponse> {
  return toggleNostr(id, action);
}

/** Unggah gambar ke Blossom; hasilnya dipakai di tag imeta event Nostr. */
export async function uploadBlob(file: File, sha256Hex: string, authorization: string): Promise<NoteImage> {
  const response = await fetch('/blossom/upload', {
    method: 'PUT',
    headers: {
      Authorization: authorization,
      'Content-Type': file.type || 'application/octet-stream',
      'X-SHA-256': sha256Hex,
    },
    body: file,
  });
  if (!response.ok) {
    let message = 'Gambar gagal diunggah ke media server.';
    try {
      const data = (await response.json()) as { message?: string };
      if (data.message) message = data.message;
    } catch {
      // Biarkan pesan bawaan jika respons bukan JSON.
    }
    throw new ApiError(response.status, message);
  }
  const data = (await response.json()) as { url: string; sha256: string; size: number; type: string };
  return { id: data.sha256, url: data.url, mime: data.type, size: data.size };
}

export function fetchMeta(signal?: AbortSignal): Promise<MetaResponse> {
  return request<MetaResponse>('/api/meta', { signal });
}

/** Metadata kind 0 terbaru dari relay publik; null bila tidak ada/relay gagal. */
export function fetchGlobalProfile(pubkey: string, signal?: AbortSignal): Promise<Partial<MetaResponse['profile']> | null> {
  return fetchGlobalProfileNostr(pubkey, signal);
}

export function fetchDashboard(signal?: AbortSignal): Promise<DashboardResponse> {
  return request<DashboardResponse>('/api/dashboard', { signal });
}

export function fetchRates(base: string, signal?: AbortSignal): Promise<RatesResponse> {
  return request<RatesResponse>(`/api/rates?base=${encodeURIComponent(base)}`, { signal });
}

/** Ambil metadata Open Graph suatu URL lewat proxy Worker (aman dari SSRF). */
export function fetchLinkPreview(url: string, signal?: AbortSignal): Promise<LinkPreview> {
  return request<LinkPreview>(`/api/preview?url=${encodeURIComponent(url)}`, { signal });
}
