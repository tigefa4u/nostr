import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { parseFocusTopics } from '../src/lib/focus.ts';
import { parseKind0Content, safeHttpUrl } from '../src/shared/profile.ts';

function fixture(path: string): string {
  return readFileSync(new URL(`./fixtures/${path}`, import.meta.url), 'utf8');
}

test('parseKind0Content reads and sanitizes metadata fields', () => {
  const parsed = parseKind0Content(fixture('kind0/full.json'));
  assert.deepEqual(parsed, {
    name: 'Sugeng Tigefa',
    handle: 'sugeng-tigefa.id',
    bio: 'Learning DevOps.',
    location: 'Indonesia',
    focus: 'menulis, desain',
    nip05: 'sugeng@tigefa.my.id',
    picture: 'https://blossom.primal.net/avatar.jpg',
    banner: 'http://example.com/banner.jpg',
    website: undefined,
  });
});

test('parseKind0Content preserves NIP-05 handle characters and falls back when handle is unusable', () => {
  const invalid = parseKind0Content(fixture('kind0/invalid-handle.json'));
  assert.equal(invalid?.name, 'Tigefa Notes');
  assert.equal(invalid?.handle, 'tigefa');

  const separatorsOnly = parseKind0Content(JSON.stringify({ name: 'tigefa', handle: '___' }));
  assert.equal(separatorsOnly?.handle, 'tigefa');

  const displayOnly = parseKind0Content(JSON.stringify({ display_name: 'Sugeng_Tigefa' }));
  assert.equal(displayOnly?.handle, 'sugeng_tigefa');

  const minimal = parseKind0Content(fixture('kind0/minimal.json'));
  assert.equal(minimal?.handle, 'tigefa');
  assert.equal(minimal?.bio, undefined);
});

test('parseKind0Content keeps trimmed string focus metadata', () => {
  const parsed = parseKind0Content(JSON.stringify({ name: 'tigefa', focus: ' #Menulis, kerja ' }));
  assert.equal(parsed?.focus, '#Menulis, kerja');
});

test('parseKind0Content rejects malformed or non-object payloads', () => {
  assert.equal(parseKind0Content(fixture('kind0/malformed.txt')), null);
  assert.equal(parseKind0Content(fixture('kind0/array.json')), null);
  for (const payload of ['null', '"text"', '42', 'true']) {
    assert.equal(parseKind0Content(payload), null);
  }
});

test('safeHttpUrl accepts only http(s) URLs', () => {
  assert.equal(safeHttpUrl(' https://tigefa.my.id/notes '), 'https://tigefa.my.id/notes');
  assert.equal(safeHttpUrl('http://example.com/image.jpg'), 'http://example.com/image.jpg');
  assert.equal(safeHttpUrl('javascript:alert(1)'), undefined);
  assert.equal(safeHttpUrl('data:text/html,hi'), undefined);
  assert.equal(safeHttpUrl('//example.com'), undefined);
});

test('parseFocusTopics normalizes hashtags and trims whitespace after #', () => {
  assert.deepEqual(parseFocusTopics(fixture('focus.txt')), ['menulis', 'kerja', 'desain', 'riset']);
  assert.deepEqual(parseFocusTopics('## Seni'), ['seni']);
  assert.deepEqual(parseFocusTopics(' , ;\n'), []);
  assert.deepEqual(parseFocusTopics('#'), []);
  assert.deepEqual(parseFocusTopics(undefined), []);
});

test('parseFocusTopics caps topics at 12', () => {
  const topics = parseFocusTopics(Array.from({ length: 15 }, (_, index) => `# topik${index}`).join(', '));
  assert.equal(topics.length, 12);
  assert.equal(topics[0], 'topik0');
  assert.equal(topics[11], 'topik11');
});
