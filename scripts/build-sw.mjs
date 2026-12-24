// Writes dist/sw.js with the list of files to keep for offline use.
import { createHash } from 'node:crypto';
import { copyFile, readFile, readdir, writeFile } from 'node:fs/promises';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');

const entries = await readdir(dist, { recursive: true, withFileTypes: true });
const files = entries
  .filter((entry) => entry.isFile())
  .map((entry) => relative(dist, join(entry.parentPath, entry.name)).replaceAll('\\', '/'))
  .filter((file) => !['sw.js', 'licenses.txt', 'icons/social.png'].includes(file))
  .sort();

const template = await readFile(join(root, 'src', 'pwa', 'sw.js'), 'utf8');
const hash = createHash('sha256').update(template);
let bytes = 0;
for (const file of files) {
  const content = await readFile(join(dist, file));
  bytes += content.length;
  hash.update(file).update(content);
}

// index.html is stored under "./", which is the address people actually open.
const urls = files.map((file) => (file === 'index.html' ? './' : `./${file}`));
const output = template
  .replace("'__VERSION__'", JSON.stringify(hash.digest('hex').slice(0, 12)))
  .replace("['__FILES__']", JSON.stringify(urls));
if (output.includes("'__")) throw new Error('A placeholder in src/pwa/sw.js was not replaced.');
await writeFile(join(dist, 'sw.js'), output);
// Published alongside the app, as the licenses ask. It is not needed offline.
await copyFile(join(root, 'THIRD_PARTY_LICENSES.md'), join(dist, 'licenses.txt'));
console.log(
  `Service worker: ${files.length} files, ${(bytes / 1024).toFixed(0)} kB for offline use`,
);
