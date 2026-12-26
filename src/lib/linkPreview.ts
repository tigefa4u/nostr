/**
 * Ekstrak URL eksternal pertama dari isi catatan untuk pratinjau Open Graph.
 * Mengabaikan blok kode, kode inline, dan gambar Markdown/HTML; hanya tautan
 * http/https (termasuk bentuk `www.` dan domain telanjang) yang layak diambil.
 */
const FENCED_CODE_RE = /```[\s\S]*?```|~~~[\s\S]*?~~~/g;
const INLINE_CODE_RE = /`[^`\n]*`/g;
const MARKDOWN_IMAGE_RE = /!\[[^\]]*\]\([^)]*\)/g;
const HTML_IMAGE_RE = /<img\b[^>]*>/gi;
const IMAGE_EXTENSION_RE = /\.(?:png|jpe?g|gif|webp|avif|svg)$/i;

const COMMON_TLDS =
  'com|org|net|edu|gov|io|dev|app|ai|co|id|sg|my|jp|me|tv|be|ly|to|gg|xyz|info|site|online|blog|tech|cloud|page|wiki|link|media|design';

const URL_RE = new RegExp(
  String.raw`(?:\bhttps?:\/\/|\bwww\.)[^\s<>"']+|` +
    String.raw`\b(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}\/[^\s<>"']+|` +
    String.raw`\b(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:${COMMON_TLDS})\b`,
  'gi',
);

function countChar(value: string, char: string): number {
  let count = 0;
  for (const item of value) {
    if (item === char) count += 1;
  }
  return count;
}

/** Buang tanda baca penutup kalimat/kurung Markdown di ujung URL. */
function trimTrailing(value: string): string {
  let current = value;
  for (;;) {
    const trimmed = current.replace(/[.,;:!?*_~]+$/, '');
    const last = trimmed.at(-1);
    if (
      (last === ')' && countChar(trimmed, ')') > countChar(trimmed, '(')) ||
      (last === ']' && countChar(trimmed, ']') > countChar(trimmed, '[')) ||
      (last === '}' && countChar(trimmed, '}') > countChar(trimmed, '{'))
    ) {
      current = trimmed.slice(0, -1);
      continue;
    }
    return trimmed;
  }
}

function toPreviewUrl(candidate: string, ownOrigin?: string): string | null {
  const withScheme = /^https?:\/\//i.test(candidate) ? candidate : `https://${candidate}`;
  let parsed: URL;
  try {
    parsed = new URL(withScheme);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
  if (!parsed.hostname.includes('.') && !parsed.hostname.includes(':')) return null;
  if (ownOrigin && parsed.origin === ownOrigin) return null;
  const path = parsed.pathname.toLowerCase();
  if (path.startsWith('/api/') || path.startsWith('/media/') || path.startsWith('/blossom/')) return null;
  if (IMAGE_EXTENSION_RE.test(path)) return null;
  parsed.hash = '';
  return parsed.toString();
}

/** Ambil URL pratinjau pertama dari body catatan, atau null bila tidak ada. */
export function extractLinkPreviewUrl(body: string, ownOrigin?: string): string | null {
  if (!body) return null;

  const cleaned = body
    .replace(FENCED_CODE_RE, ' ')
    .replace(INLINE_CODE_RE, ' ')
    .replace(MARKDOWN_IMAGE_RE, ' ')
    .replace(HTML_IMAGE_RE, ' ');

  let origin: string | undefined;
  if (ownOrigin) {
    try {
      origin = new URL(ownOrigin).origin;
    } catch {
      origin = undefined;
    }
  }

  for (const match of cleaned.matchAll(URL_RE)) {
    const index = match.index ?? 0;
    const before = index > 0 ? cleaned[index - 1] : '';
    // Lewati domain yang merupakan bagian dari email atau nama host lain.
    if (before && /[@\w.-]/.test(before)) continue;
    const candidate = trimTrailing(match[0]);
    if (!candidate) continue;
    const url = toPreviewUrl(candidate, origin);
    if (url) return url;
  }

  return null;
}
