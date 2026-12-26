/** Utilitas token mata uang seperti `$IDR`, `$USD`, `$EUR` di dalam catatan. */

/** Urutan kutipan yang ditampilkan pada kartu kurs (base yang sama dilewati). */
export const CURRENCY_PREFERENCE = [
  'USD',
  'IDR',
  'EUR',
  'SGD',
  'JPY',
  'MYR',
  'GBP',
  'AUD',
  'CNY',
  'KRW',
  'INR',
  'THB',
  'CAD',
  'CHF',
  'HKD',
  'VND',
  'PHP',
  'SAR',
  'AED',
  'NZD',
];

/** Batas kartu kurs per catatan agar linimasa tidak penuh oleh widget. */
export const MAX_FX_CARDS = 3;

const TOKEN_PATTERN = /(?<![A-Za-z0-9$])\$([A-Z]{3})(?![A-Za-z0-9])/g;

export interface CurrencyTokenMatch {
  index: number;
  length: number;
  code: string;
}

/** Cari token `$XXX` (tiga huruf besar) di sebuah potongan teks biasa. */
export function findCurrencyTokens(text: string): CurrencyTokenMatch[] {
  const matches: CurrencyTokenMatch[] = [];
  TOKEN_PATTERN.lastIndex = 0;
  let match: RegExpExecArray | null = TOKEN_PATTERN.exec(text);
  while (match !== null) {
    matches.push({ index: match.index, length: match[0].length, code: match[1] });
    match = TOKEN_PATTERN.exec(text);
  }
  return matches;
}

/** Buang blok kode berpagar dan kode inline agar `$IDR` di dalam kode tidak memicu kurs. */
function stripMarkdownCode(markdown: string): string {
  const lines = markdown.split('\n');
  let fenceChar = '';
  let fenceLength = 0;
  const kept: string[] = [];

  for (const line of lines) {
    const fence = line.match(/^ {0,3}(`{3,}|~{3,})/);
    if (fence) {
      if (!fenceChar) {
        fenceChar = fence[1][0];
        fenceLength = fence[1].length;
        kept.push('');
        continue;
      }
      const closing = new RegExp(`^ {0,3}${fenceChar === '`' ? '`' : '~'}{${fenceLength},}\\s*$`);
      if (fence[1][0] === fenceChar && closing.test(line)) {
        fenceChar = '';
        fenceLength = 0;
        kept.push('');
        continue;
      }
    }
    kept.push(fenceChar ? '' : line);
  }

  return kept.join('\n').replace(/`+[^`\n]*`+/g, ' ');
}

/** Daftar unik mata uang dasar yang disebut lewat token `$XXX` di catatan. */
export function extractCurrencyBases(markdown: string): string[] {
  const seen = new Set<string>();
  const bases: string[] = [];
  for (const token of findCurrencyTokens(stripMarkdownCode(markdown))) {
    if (!seen.has(token.code)) {
      seen.add(token.code);
      bases.push(token.code);
    }
  }
  return bases;
}
