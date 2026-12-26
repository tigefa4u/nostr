/**
 * Ambil metadata Open Graph dari URL publik untuk pratinjau tautan di catatan.
 *
 * Semua fetch dilakukan dari Worker dengan penjagaan SSRF: hanya http/https,
 * host lokal/IP privat ditolak, setiap redirect divalidasi ulang, ukuran body
 * dibatasi, dan waktu fetch dibatasi. DNS rebinding tidak dapat dideteksi
 * karena Workers fetch tidak membuka hasil resolusi DNS sebelum koneksi.
 */
import type { LinkPreview } from '../shared/types';

const MAX_URL_LENGTH = 2048;
// YouTube menaruh meta Open Graph setelah blok skrip besar (~830 KB), jadi
// batas dinaikkan; pembacaan berhenti lebih awal begitu </head> ditemukan.
const MAX_HTML_BYTES = 1_500_000;
const MAX_REDIRECTS = 4;
const FETCH_TIMEOUT_MS = 6000;

export class LinkPreviewError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'LinkPreviewError';
    this.status = status;
    this.code = code;
  }
}

function privateV4(host: string): boolean {
  const match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (!match) return false;
  const octets = match.slice(1).map(Number);
  if (octets.some((octet) => octet > 255)) return true;
  const [a, b, c] = octets;
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    a >= 224 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 192 && b === 0 && (c === 0 || c === 2)) ||
    (a === 198 && (b === 18 || b === 19)) ||
    (a === 198 && b === 51 && c === 100) ||
    (a === 203 && b === 0 && c === 113)
  );
}

function privateV6(host: string): boolean {
  if (host === '::' || host === '::1') return true;
  if (host.startsWith('::ffff:') || host.startsWith('0:0:0:0:0:ffff:')) return true;
  const segments = host.split(':');
  const first = segments[0] ? Number.parseInt(segments[0], 16) : 0;
  const second = segments[1] ? Number.parseInt(segments[1], 16) : 0;
  if (!Number.isFinite(first) || !Number.isFinite(second)) return true;
  if (first === 0) return true; // ::/8: unspecified, loopback, mapped, IPv4-compatible
  if ((first & 0xfe00) === 0xfc00) return true; // fc00::/7 unique local
  if ((first & 0xffc0) === 0xfe80) return true; // fe80::/10 link-local
  if ((first & 0xff00) === 0xff00) return true; // ff00::/8 multicast
  if (first === 0x0064 && second === 0xff9b) return true; // 64:ff9b::/96 NAT64
  if (first === 0x2001 && second === 0x0db8) return true; // documentation
  return false;
}

/** True bila hostname menunjuk ke loopback, jaringan privat, atau nama internal. */
export function isPrivateHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '');
  if (!host) return true;
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.arpa') ||
    host.endsWith('.lan') ||
    host.endsWith('.test') ||
    host.endsWith('.invalid') ||
    host.endsWith('.example')
  ) {
    return true;
  }
  if (host.includes(':')) return privateV6(host);
  if (privateV4(host)) return true;
  // Nama satu label tanpa titik biasanya hostname internal.
  if (!host.includes('.')) return true;
  return false;
}

function parsePublicUrl(input: string, base?: URL): URL {
  const value = input.trim();
  if (!value || value.length > MAX_URL_LENGTH) {
    throw new LinkPreviewError(400, 'invalid_url', 'URL tidak valid.');
  }
  let parsed: URL;
  try {
    parsed = base ? new URL(value, base) : new URL(value);
  } catch {
    throw new LinkPreviewError(400, 'invalid_url', 'URL tidak valid.');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new LinkPreviewError(400, 'invalid_url', 'Hanya URL http/https yang didukung.');
  }
  if (parsed.username || parsed.password) {
    throw new LinkPreviewError(400, 'invalid_url', 'URL dengan kredensial tidak didukung.');
  }
  if (parsed.port && parsed.port !== '80' && parsed.port !== '443') {
    throw new LinkPreviewError(400, 'invalid_url', 'Hanya port standar HTTP/HTTPS yang didukung.');
  }
  if (!parsed.hostname || isPrivateHost(parsed.hostname)) {
    throw new LinkPreviewError(422, 'blocked_url', 'URL mengarah ke host lokal atau jaringan privat.');
  }
  parsed.hash = '';
  return parsed;
}

/** Validasi URL dan kembalikan bentuk kanonik untuk cache. */
export function normalizePreviewUrl(raw: string): string {
  return parsePublicUrl(raw).toString();
}

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  ndash: '–',
  mdash: '—',
  hellip: '…',
  lsquo: '‘',
  rsquo: '’',
  ldquo: '“',
  rdquo: '”',
  laquo: '«',
  raquo: '»',
  middot: '·',
  bull: '•',
  copy: '©',
  reg: '®',
  trade: '™',
  deg: '°',
  plusmn: '±',
  times: '×',
  divide: '÷',
  euro: '€',
  pound: '£',
  yen: '¥',
  cent: '¢',
  sect: '§',
  para: '¶',
};

function decodeEntities(value: string): string {
  return value.replace(/&(#x[0-9a-f]+|#\d+|[a-z][a-z0-9]+);/gi, (match, entity: string) => {
    if (entity[0] === '#') {
      const hexadecimal = entity[1] === 'x' || entity[1] === 'X';
      const codePoint = Number.parseInt(entity.slice(hexadecimal ? 2 : 1), hexadecimal ? 16 : 10);
      if (
        !Number.isFinite(codePoint) ||
        codePoint <= 0 ||
        codePoint > 0x10ffff ||
        (codePoint >= 0xd800 && codePoint <= 0xdfff)
      ) {
        return match;
      }
      return String.fromCodePoint(codePoint);
    }
    return NAMED_ENTITIES[entity.toLowerCase()] ?? match;
  });
}

function cleanText(raw: string | undefined, maxLength: number): string {
  if (!raw) return '';
  return decodeEntities(raw.replace(/<[^>]*>/g, ' '))
    .replace(/[\u0000-\u001f\u007f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength)
    .trim();
}

function parseMetaAttributes(tag: string): Map<string, string> {
  const attrs = new Map<string, string>();
  const inner = tag.replace(/^<meta\b/i, '').replace(/\/?>$/, '');
  const attrRe = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*(?:=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  for (const match of inner.matchAll(attrRe)) {
    const name = match[1].toLowerCase();
    if (attrs.has(name)) continue;
    attrs.set(name, match[2] ?? match[3] ?? match[4] ?? '');
  }
  return attrs;
}

function resolveImageUrl(raw: string, pageUrl: URL): string | null {
  const value = decodeEntities(raw).replace(/[\u0000-\u001f\u007f]+/g, ' ').trim();
  if (!value) return null;
  try {
    const image = new URL(value, pageUrl);
    if (image.protocol !== 'https:' && !(pageUrl.protocol === 'http:' && image.protocol === 'http:')) {
      return null;
    }
    if (image.username || image.password) return null;
    if (image.port && image.port !== '80' && image.port !== '443') return null;
    if (isPrivateHost(image.hostname)) return null;
    return image.toString();
  } catch {
    return null;
  }
}

interface RawMetadata {
  title: string;
  description: string;
  image: string | null;
  siteName: string | null;
}

function extractMetadata(html: string, pageUrl: URL): RawMetadata {
  const meta = new Map<string, string>();
  for (const match of html.matchAll(/<meta\b(?:[^>"']|"[^"]*"|'[^']*')*>/gi)) {
    const attrs = parseMetaAttributes(match[0]);
    const key = (attrs.get('property') || attrs.get('name') || attrs.get('itemprop') || '').trim().toLowerCase();
    const content = attrs.get('content');
    if (!key || content === undefined || !content.trim() || meta.has(key)) continue;
    meta.set(key, content);
  }

  const rawTitle = /<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1] ?? '';
  const title = cleanText(meta.get('og:title') || meta.get('twitter:title') || rawTitle, 200);
  const description = cleanText(
    meta.get('og:description') || meta.get('twitter:description') || meta.get('description'),
    360,
  );
  const siteName = cleanText(meta.get('og:site_name'), 80) || null;

  let image: string | null = null;
  for (const key of ['og:image:secure_url', 'og:image', 'og:image:url', 'twitter:image', 'twitter:image:src']) {
    const candidate = meta.get(key);
    if (!candidate) continue;
    image = resolveImageUrl(candidate, pageUrl);
    if (image) break;
  }

  return { title, description, image, siteName };
}

async function discardBody(response: Response): Promise<void> {
  try {
    await response.body?.cancel();
  } catch {
    // Abaikan kegagalan membatalkan body.
  }
}

function containsHeadClose(bytes: Uint8Array): boolean {
  const needle = '</head';
  outer: for (let i = 0; i <= bytes.length - needle.length; i += 1) {
    for (let j = 0; j < needle.length; j += 1) {
      let byte = bytes[i + j];
      if (byte >= 65 && byte <= 90) byte += 32;
      if (byte !== needle.charCodeAt(j)) continue outer;
    }
    return true;
  }
  return false;
}

async function readCappedHtml(response: Response, maxBytes: number): Promise<string> {
  if (!response.body) return '';
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  let carry = new Uint8Array(0);
  let headClosed = false;
  try {
    while (total < maxBytes && !headClosed) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value || value.byteLength === 0) continue;
      const remaining = maxBytes - total;
      const chunk = value.byteLength > remaining ? value.subarray(0, remaining) : value;
      chunks.push(chunk);
      total += chunk.byteLength;

      // Cek penutup head pada gabungan ekor chunk sebelumnya + chunk ini.
      const check = new Uint8Array(carry.length + chunk.byteLength);
      check.set(carry, 0);
      check.set(chunk, carry.length);
      headClosed = containsHeadClose(check);
      carry = check.slice(Math.max(0, check.length - 6));

      if (chunk.byteLength < value.byteLength) break;
    }
  } finally {
    try {
      await reader.cancel();
    } catch {
      // Stream mungkin sudah selesai.
    }
  }

  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder('utf-8').decode(bytes);
}

const FETCH_HEADERS: Record<string, string> = {
  Accept: 'text/html, application/xhtml+xml;q=0.9, */*;q=0.1',
  'Accept-Language': 'id, en;q=0.8',
  'User-Agent': 'catatan-link-preview/1.0',
};

/** Ambil dan ekstrak metadata Open Graph; error dikembalikan sebagai LinkPreviewError. */
export async function fetchLinkPreview(rawUrl: string): Promise<LinkPreview> {
  let current = parsePublicUrl(rawUrl);

  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    try {
      const response = await fetch(current.toString(), {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: FETCH_HEADERS,
      });

      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get('location');
        await discardBody(response);
        if (!location) {
          throw new LinkPreviewError(422, 'bad_redirect', 'Pengalihan halaman tidak valid.');
        }
        if (hop === MAX_REDIRECTS) {
          throw new LinkPreviewError(422, 'too_many_redirects', 'Terlalu banyak pengalihan halaman.');
        }
        current = parsePublicUrl(location, current);
        continue;
      }

      if (!response.ok) {
        await discardBody(response);
        throw new LinkPreviewError(422, 'upstream_error', `Halaman mengembalikan HTTP ${response.status}.`);
      }

      const contentType = (response.headers.get('content-type') || '').toLowerCase();
      if (!/^(?:text\/html|application\/xhtml\+xml)(?:\s*;|$)/.test(contentType)) {
        await discardBody(response);
        throw new LinkPreviewError(422, 'not_html', 'Tautan bukan halaman HTML.');
      }

      const html = await readCappedHtml(response, MAX_HTML_BYTES);
      const metadata = extractMetadata(html, current);
      if (!metadata.title && !metadata.description && !metadata.image) {
        throw new LinkPreviewError(422, 'no_metadata', 'Halaman tidak memiliki metadata yang bisa ditampilkan.');
      }

      return {
        url: current.toString(),
        title: metadata.title || metadata.siteName || current.hostname,
        description: metadata.description,
        image: metadata.image,
        siteName: metadata.siteName,
      };
    } catch (error) {
      if (error instanceof LinkPreviewError) throw error;
      if (controller.signal.aborted) {
        throw new LinkPreviewError(422, 'timeout', 'Waktu mengambil halaman habis.');
      }
      throw new LinkPreviewError(422, 'fetch_failed', 'Halaman tidak dapat dihubungi.');
    } finally {
      clearTimeout(timer);
    }
  }

  throw new LinkPreviewError(422, 'too_many_redirects', 'Terlalu banyak pengalihan halaman.');
}
