import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { unzipSync } from 'fflate';

test('make-archive packages source and excludes local artifacts', () => {
  const root = fileURLToPath(new URL('..', import.meta.url));
  const directory = mkdtempSync(join(tmpdir(), 'catatan-archive-'));
  try {
    const output = join(directory, 'notes.zip');
    execFileSync(process.execPath, ['scripts/make-archive.mjs', '--out', output], { cwd: root });

    const entries = unzipSync(new Uint8Array(readFileSync(output)));
    const names = Object.keys(entries);
    for (const required of [
      'LOCAL_OMARCHY.md',
      'package.json',
      'package-lock.json',
      'scripts/make-archive.mjs',
      'src/worker/index.ts',
    ]) {
      assert.ok(names.includes(required), `archive is missing ${required}`);
    }
    for (const name of names) {
      assert.ok(!name.startsWith('node_modules/'), `unexpected dependency file ${name}`);
      assert.ok(!name.startsWith('.git/'), `unexpected git metadata ${name}`);
      assert.ok(!name.startsWith('dist/'), `unexpected build output ${name}`);
      assert.ok(!name.startsWith('.wrangler/'), `unexpected Wrangler state ${name}`);
      assert.ok(!name.startsWith('uploads/'), `unexpected upload ${name}`);
      assert.notEqual(name, 'public/notes.zip');
    }
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
