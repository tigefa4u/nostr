/**
 * Plugin remark untuk referensi Nostr NIP-19/NIP-21/NIP-27 di dalam teks:
 * `nostr:` URI dan kode bech32 telanjang menjadi tautan internal (catatan)
 * atau tautan `nostr:` (profil). Kode tidak menyentuh blok kode atau tautan.
 */
import { decodeNip19 } from './nip19';

interface MdNode {
  type: string;
  value?: string;
  url?: string;
  children?: MdNode[];
}

const NOSTR_MENTION = /(?<![a-z0-9])(?:nostr:)?(?:npub|note|nprofile|nevent|naddr)1[qpzry9x8gf2tvdw0s3jn54khce6mua7l]+(?![a-z0-9])/gi;
const SKIP_PARENTS = new Set(['link', 'linkReference', 'code', 'inlineCode', 'definition', 'html', 'image']);

function linkFor(raw: string): { url: string; label: string } | null {
  const withScheme = /^nostr:/i.test(raw);
  const code = withScheme ? raw.slice('nostr:'.length) : raw;
  const entity = decodeNip19(code);
  if (!entity) return null;
  const short = `${code.slice(0, 12)}…${code.slice(-4)}`;
  if (entity.type === 'note' || entity.type === 'nevent') {
    return { url: `/catatan/${entity.id}`, label: withScheme ? `catatan ${short}` : raw };
  }
  if (entity.type === 'npub' || entity.type === 'nprofile' || entity.type === 'naddr') {
    return { url: `nostr:${code}`, label: withScheme ? `@${short}` : raw };
  }
  return null;
}

function transformText(value: string): MdNode[] | null {
  const nodes: MdNode[] = [];
  let cursor = 0;
  let changed = false;
  for (const match of value.matchAll(NOSTR_MENTION)) {
    const raw = match[0];
    const index = match.index ?? 0;
    const link = linkFor(raw);
    if (!link) continue;
    if (index > cursor) nodes.push({ type: 'text', value: value.slice(cursor, index) });
    nodes.push({
      type: 'link',
      url: link.url,
      children: [{ type: 'text', value: link.label }],
    });
    cursor = index + raw.length;
    changed = true;
  }
  if (!changed) return null;
  if (cursor < value.length) nodes.push({ type: 'text', value: value.slice(cursor) });
  return nodes;
}

function transformChildren(parent: MdNode): void {
  if (!parent.children) return;
  const next: MdNode[] = [];
  for (const child of parent.children) {
    if (child.type === 'text' && typeof child.value === 'string' && !SKIP_PARENTS.has(parent.type)) {
      const replaced = transformText(child.value);
      if (replaced) {
        next.push(...replaced);
        continue;
      }
    } else if (!SKIP_PARENTS.has(child.type)) {
      transformChildren(child);
    }
    next.push(child);
  }
  parent.children = next;
}

export function remarkNostr() {
  return (tree: MdNode): void => {
    transformChildren(tree);
  };
}
