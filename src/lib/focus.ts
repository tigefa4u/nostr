/** Utilitas topik fokus dari metadata profil (kind 0). */

const MAX_TOPICS = 12;

export function parseFocusTopics(focus: string | undefined): string[] {
  if (!focus) return [];
  const seen = new Set<string>();
  const topics: string[] = [];
  for (const raw of focus.split(/[,;\n]+/)) {
    const topic = raw.trim().replace(/^#+\s*/, '').toLowerCase();
    if (!topic || seen.has(topic)) continue;
    seen.add(topic);
    topics.push(topic);
    if (topics.length >= MAX_TOPICS) break;
  }
  return topics;
}

function tagValues(tags: string[][], name: string): string[] {
  const values: string[] = [];
  for (const tag of tags) {
    if (tag[0] === name && typeof tag[1] === 'string') values.push(tag[1].toLowerCase());
  }
  return values;
}

/** Catatan cocok dengan fokus bila menyebut salah satu topik di isi atau tagar. */
export function noteMatchesFocus(content: string, tags: string[][], topics: string[]): boolean {
  if (topics.length === 0) return true;
  const haystack = content.toLowerCase();
  const hashtags = tagValues(tags, 't');
  return topics.some(
    (topic) => haystack.includes(topic) || hashtags.some((tag) => tag === topic || tag.includes(topic)),
  );
}
