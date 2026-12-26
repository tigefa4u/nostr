/**
 * Plugin remark kecil: ubah #tagar dan @mention di dalam teks Markdown
 * menjadi tautan internal, tanpa menyentuh kode, URL, atau tautan yang sudah ada.
 */
interface MdNode {
  type: string;
  value?: string;
  url?: string;
  children?: MdNode[];
}

const HASHTAG_OR_MENTION = /(#[\p{L}\p{N}_]+|@[a-zA-Z0-9_]{2,30})/gu;
const SKIP_PARENTS = new Set(['link', 'linkReference', 'code', 'inlineCode', 'definition', 'html', 'image']);

function transformChildren(parent: MdNode): void {
  if (!parent.children) return;
  const next: MdNode[] = [];

  for (const child of parent.children) {
    if (child.type === 'text' && typeof child.value === 'string' && !SKIP_PARENTS.has(parent.type)) {
      const parts = child.value.split(HASHTAG_OR_MENTION);
      if (parts.length === 1) {
        next.push(child);
        continue;
      }
      for (const part of parts) {
        if (!part) continue;
        if (part.startsWith('#') && part.length > 1) {
          const tag = part.slice(1).toLowerCase();
          next.push({
            type: 'link',
            url: `/jelajah?tag=${encodeURIComponent(tag)}`,
            children: [{ type: 'text', value: part }],
          });
        } else if (part.startsWith('@') && part.length > 1) {
          next.push({
            type: 'link',
            url: `/jelajah?q=${encodeURIComponent(part)}`,
            children: [{ type: 'text', value: part }],
          });
        } else {
          next.push({ type: 'text', value: part });
        }
      }
      continue;
    }

    if (!SKIP_PARENTS.has(child.type)) transformChildren(child);
    next.push(child);
  }

  parent.children = next;
}

export function remarkHashtags() {
  return (tree: MdNode): void => {
    transformChildren(tree);
  };
}
