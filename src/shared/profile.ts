/** Parser metadata kind 0 (NIP-01) yang dipakai Worker dan klien. */

export interface Kind0Metadata {
  /** Nama tampilan: `display_name` diutamakan, lalu `name`. */
  name?: string;
  handle?: string;
  bio?: string;
  location?: string;
  focus?: string;
  nip05?: string;
  picture?: string;
  banner?: string;
  website?: string;
}

function cleanString(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed || undefined;
}

/** Hanya izinkan URL http(s) agar aman dipakai di href/src/background. */
export function safeHttpUrl(value: unknown): string | undefined {
  const raw = cleanString(value);
  if (!raw || !/^https?:\/\//i.test(raw)) return undefined;
  try {
    const url = new URL(raw);
    return url.protocol === 'http:' || url.protocol === 'https:' ? raw : undefined;
  } catch {
    return undefined;
  }
}

function parseFocus(value: unknown): string | undefined {
  if (typeof value === 'string') return cleanString(value);
  if (!Array.isArray(value)) return undefined;
  const topics = value
    .map((item) => cleanString(item))
    .filter((item): item is string => Boolean(item));
  return topics.length > 0 ? topics.join(', ') : undefined;
}

/** NIP-05 local part characters, dengan fallback bila hasilnya kosong. */
function normalizeHandle(value: unknown): string | undefined {
  const raw = cleanString(value);
  if (!raw) return undefined;
  const handle = raw.toLowerCase().replace(/[^a-z0-9_.-]+/g, '');
  return /[a-z0-9]/.test(handle) ? handle : undefined;
}

export function parseKind0Content(content: string): Kind0Metadata | null {
  let data: unknown;
  try {
    data = JSON.parse(content) as unknown;
  } catch {
    return null;
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
  const raw = data as Record<string, unknown>;
  const displayName = cleanString(raw.display_name);
  const rawName = cleanString(raw.name);
  const name = displayName || rawName;
  const handle = normalizeHandle(raw.handle) || normalizeHandle(rawName) || normalizeHandle(displayName);
  const focus = parseFocus(raw.focus);

  return {
    name,
    handle,
    bio: cleanString(raw.about),
    location: cleanString(raw.location),
    focus,
    nip05: cleanString(raw.nip05),
    picture: safeHttpUrl(raw.picture),
    banner: safeHttpUrl(raw.banner),
    website: safeHttpUrl(raw.website),
  };
}
