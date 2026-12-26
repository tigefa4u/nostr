import { findCurrencyTokens } from './currency';

/**
 * Plugin remark: tandai `$IDR` (atau kode tiga huruf lain) sebagai tautan
 * semu `#kurs-XXX` agar renderer bisa menampilkannya sebagai chip khusus.
 * Kode, tautan, dan HTML tidak disentuh.
 */
interface MdNode {
  type: string;
  value?: string;
  url?: string;
  children?: MdNode[];
}

const SKIP_PARENTS = new Set(['link', 'linkReference', 'code', 'inlineCode', 'definition', 'html', 'image']);

function transformChildren(parent: MdNode): void {
  if (!parent.children) return;
  const next: MdNode[] = [];

  for (const child of parent.children) {
    if (child.type === 'text' && typeof child.value === 'string' && !SKIP_PARENTS.has(parent.type)) {
      const text = child.value;
      const matches = findCurrencyTokens(text);
      if (matches.length === 0) {
        next.push(child);
        continue;
      }
      let cursor = 0;
      for (const match of matches) {
        if (match.index > cursor) next.push({ type: 'text', value: text.slice(cursor, match.index) });
        next.push({
          type: 'link',
          url: `#kurs-${match.code}`,
          children: [{ type: 'text', value: text.slice(match.index, match.index + match.length) }],
        });
        cursor = match.index + match.length;
      }
      if (cursor < text.length) next.push({ type: 'text', value: text.slice(cursor) });
      continue;
    }

    if (!SKIP_PARENTS.has(child.type)) transformChildren(child);
    next.push(child);
  }

  parent.children = next;
}

export function remarkCurrency() {
  return (tree: MdNode): void => {
    transformChildren(tree);
  };
}
