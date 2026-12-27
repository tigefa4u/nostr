#!/usr/bin/env node
/**
 * Bangun arsip kode sumber proyek (public/notes.zip) untuk tombol
 * "Unduh proyek untuk Omarchy" di halaman arsip.
 *
 * Arsip berisi salinan Kode saat perintah dijalankan, tanpa artefak build,
 * dependensi, state lokal Wrangler, atau file rahasia/lingkungan.
 */
import { lstatSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { zipSync } from 'fflate';

export const PROJECT_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DEFAULT_OUTPUT = join(PROJECT_ROOT, 'public', 'notes.zip');

const EXCLUDED_DIRS = new Set([
  '.git',
  '.wrangler',
  '.agents',
  '.omp',
  '.freebuff',
  'node_modules',
  'dist',
  'uploads',
]);

const EXCLUDED_FILES = new Set(['skills-lock.json', 'notes.zip']);
const EXCLUDED_FILE_PATTERNS = [/^\.env(?:\..*)?$/, /^\.dev\.vars(?:\..*)?$/, /\.log$/, /^\.DS_Store$/];

function isExcluded(relativePath, outputPath, directory) {
  const normalized = relativePath.split(sep).join('/');
  const parts = normalized.split('/');
  if (parts.some((part) => EXCLUDED_DIRS.has(part))) return true;
  if (directory) return false;
  if (resolve(PROJECT_ROOT, normalized) === outputPath) return true;
  const name = parts[parts.length - 1];
  if (EXCLUDED_FILES.has(normalized) || EXCLUDED_FILES.has(name)) return true;
  return EXCLUDED_FILE_PATTERNS.some((pattern) => pattern.test(name));
}

function collectFiles(root, outputPath) {
  const files = new Map();

  const walk = (directory) => {
    const entries = readdirSync(directory, { withFileTypes: true }).sort((a, b) =>
      a.name.localeCompare(b.name),
    );
    for (const entry of entries) {
      const fullPath = join(directory, entry.name);
      const relativePath = relative(root, fullPath);
      if (entry.isSymbolicLink()) continue;
      if (isExcluded(relativePath, outputPath, entry.isDirectory())) continue;
      if (entry.isDirectory()) {
        walk(fullPath);
        continue;
      }
      if (!entry.isFile() || !lstatSync(fullPath).isFile()) continue;
      files.set(relativePath.split(sep).join('/'), new Uint8Array(readFileSync(fullPath)));
    }
  };

  walk(root);
  return files;
}

/** Tulis arsip kode sumber ke `outputPath` dan kembalikan ringkasannya. */
export function buildProjectArchive(outputPath = DEFAULT_OUTPUT) {
  const resolvedOutput = resolve(outputPath);
  const files = collectFiles(PROJECT_ROOT, resolvedOutput);
  const archive = zipSync(Object.fromEntries(files), { level: 6 });
  mkdirSync(dirname(resolvedOutput), { recursive: true });
  writeFileSync(resolvedOutput, archive);
  return { outputPath: resolvedOutput, files: files.size, bytes: archive.byteLength };
}

function parseOutput(args) {
  for (let index = 0; index < args.length; index += 1) {
    if (args[index] === '--out') {
      const value = args[index + 1];
      if (!value) throw new Error('Nilai --out wajib diisi.');
      return resolve(value);
    }
    if (args[index] === '--help' || args[index] === '-h') {
      console.log('Pemakaian: npm run archive -- [--out <path>]');
      process.exit(0);
    }
  }
  return DEFAULT_OUTPUT;
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  try {
    const result = buildProjectArchive(parseOutput(process.argv.slice(2)));
    console.log(
      `Arsip proyek: ${relative(PROJECT_ROOT, result.outputPath) || result.outputPath} (${result.files} file, ${result.bytes} byte).`,
    );
  } catch (error) {
    console.error('Gagal membuat arsip proyek:', error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
}
