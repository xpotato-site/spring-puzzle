import * as fs from 'node:fs/promises';
import { basename, dirname, join, resolve } from 'node:path';

export const assets = Object.freeze(['index.html', 'style.css', 'spring.svg', 'physics.mjs', 'game.mjs']);
const source = import.meta.dirname;
export const output = resolve(source, '../../dist/oscillation-puzzle');

async function directoryExists(path, disk) {
  try {
    if (!(await disk.lstat(path)).isDirectory()) throw new Error('通常のディレクトリが必要です: ' + basename(path));
    return true;
  } catch (error) {
    if (error.code === 'ENOENT') return false;
    throw error;
  }
}

// Inspect the whole manifest before changing any file. Never remove unknown output.
export async function build(checkOnly, disk = fs) {
  await directoryExists(dirname(output), disk);
  const exists = await directoryExists(output, disk);
  const entries = exists ? await disk.readdir(output, { withFileTypes: true }) : [];
  for (const entry of entries) {
    if (!assets.includes(entry.name) || !entry.isFile()) throw new Error('配布対象外です: ' + entry.name);
  }
  const missingOrChanged = [];
  for (const name of assets) {
    const path = join(source, name);
    if (!(await disk.lstat(path)).isFile()) throw new Error('通常の入力ファイルが必要です: ' + name);
    const present = entries.some(entry => entry.name === name);
    if (!present || !(await disk.readFile(path)).equals(await disk.readFile(join(output, name)))) {
      missingOrChanged.push(name);
    }
  }
  if (checkOnly) {
    if (missingOrChanged.length) throw new Error('配布版に未反映: ' + missingOrChanged.join(', '));
    return;
  }
  if (!exists) await disk.mkdir(output, { recursive: true });
  for (const name of missingOrChanged) await disk.copyFile(join(source, name), join(output, name));
}

if (import.meta.main) {
  try {
    const args = process.argv.slice(2);
    if (args.length && !(args.length === 1 && args[0] === '--check')) {
      throw new Error('使い方: node src/oscillation-puzzle/build.mjs [--check]');
    }
    await build(args.length === 1);
    console.log(args.length ? '配布版の5ファイルはソースと一致しています。' : '配布版を準備しました。');
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
