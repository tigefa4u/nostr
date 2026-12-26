import type { Locale } from '../localization/types';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const compactUnits: Record<Locale, { justNow: string; minute: string; hour: string; day: string }> = {
  'id-ID': { justNow: 'baru saja', minute: 'mnt', hour: 'j', day: 'h' },
  'en-US': { justNow: 'just now', minute: 'min', hour: 'h', day: 'd' },
};

const fullDateFormats: Record<Locale, Intl.DateTimeFormat> = {
  'id-ID': new Intl.DateTimeFormat('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'Asia/Jakarta',
  }),
  'en-US': new Intl.DateTimeFormat('en-US', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'Asia/Jakarta',
  }),
};

const shortDateFormats: Record<Locale, Intl.DateTimeFormat> = {
  'id-ID': new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short' }),
  'en-US': new Intl.DateTimeFormat('en-US', { day: 'numeric', month: 'short' }),
};

const shortYearDateFormats: Record<Locale, Intl.DateTimeFormat> = {
  'id-ID': new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }),
  'en-US': new Intl.DateTimeFormat('en-US', { day: 'numeric', month: 'short', year: 'numeric' }),
};

const compactNumberFormats: Record<Locale, Intl.NumberFormat> = {
  'id-ID': new Intl.NumberFormat('id-ID', { notation: 'compact', maximumFractionDigits: 1 }),
  'en-US': new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }),
};

const numberFormats: Record<Locale, Intl.NumberFormat> = {
  'id-ID': new Intl.NumberFormat('id-ID'),
  'en-US': new Intl.NumberFormat('en-US'),
};

const relativeLabelFormats: Record<Locale, Intl.RelativeTimeFormat> = {
  'id-ID': new Intl.RelativeTimeFormat('id-ID', { numeric: 'auto' }),
  'en-US': new Intl.RelativeTimeFormat('en-US', { numeric: 'auto' }),
};

const timeZoneLabelFormats: Record<Locale, Intl.DateTimeFormat> = {
  'id-ID': new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', timeZoneName: 'short' }),
  'en-US': new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Jakarta', timeZoneName: 'short' }),
};

export function timeZoneLabel(locale: Locale = 'id-ID'): string {
  const part = timeZoneLabelFormats[locale]
    .formatToParts(Date.now())
    .find((candidate) => candidate.type === 'timeZoneName');
  return part?.value ?? 'WIB';
}

/** Waktu relatif ringkas ala linimasa: "12 mnt", "3 j", "2 h", lalu tanggal. */
export function relativeTime(timestamp: number, locale: Locale = 'id-ID'): string {
  const diff = Date.now() - timestamp;
  const units = compactUnits[locale];
  if (diff < MINUTE) return units.justNow;
  if (diff < HOUR) return `${Math.floor(diff / MINUTE)} ${units.minute}`;
  if (diff < DAY) return `${Math.floor(diff / HOUR)} ${units.hour}`;
  if (diff < 7 * DAY) return `${Math.floor(diff / DAY)} ${units.day}`;
  return shortDateFormats[locale].format(timestamp);
}

export function fullDate(timestamp: number, locale: Locale = 'id-ID'): string {
  return fullDateFormats[locale].format(timestamp);
}

export function shortDate(timestamp: number, locale: Locale = 'id-ID'): string {
  return shortYearDateFormats[locale].format(timestamp);
}

export function compactNumber(value: number, locale: Locale = 'id-ID'): string {
  return compactNumberFormats[locale].format(value);
}

export function formatNumber(value: number, locale: Locale = 'id-ID'): string {
  return numberFormats[locale].format(value);
}

export function relativeLabel(timestamp: number, locale: Locale = 'id-ID'): string {
  const diff = Date.now() - timestamp;
  const rtf = relativeLabelFormats[locale];
  if (diff < MINUTE) return rtf.format(0, 'second');
  if (diff < HOUR) return rtf.format(-Math.floor(diff / MINUTE), 'minute');
  if (diff < DAY) return rtf.format(-Math.floor(diff / HOUR), 'hour');
  return rtf.format(-Math.floor(diff / DAY), 'day');
}

export type BodyToken =
  | { type: 'text'; value: string }
  | { type: 'tag'; value: string; tag: string }
  | { type: 'mention'; value: string; handle: string }
  | { type: 'link'; value: string; href: string };

const TOKEN_RE = /(https?:\/\/[^\s<]+|#[\p{L}\p{N}_]+|@[a-zA-Z0-9_]{2,30})/gu;

/** Pisahkan teks menjadi tagar, mention, dan tautan agar bisa dirender aman. */
export function tokenizeBody(body: string): BodyToken[] {
  const tokens: BodyToken[] = [];
  let lastIndex = 0;
  for (const match of body.matchAll(TOKEN_RE)) {
    const value = match[0];
    const index = match.index ?? 0;
    if (index > lastIndex) tokens.push({ type: 'text', value: body.slice(lastIndex, index) });
    if (value.startsWith('#')) {
      tokens.push({ type: 'tag', value, tag: value.slice(1).toLowerCase() });
    } else if (value.startsWith('@')) {
      tokens.push({ type: 'mention', value, handle: value.slice(1) });
    } else {
      tokens.push({ type: 'link', value, href: value });
    }
    lastIndex = index + value.length;
  }
  if (lastIndex < body.length) tokens.push({ type: 'text', value: body.slice(lastIndex) });
  return tokens;
}
