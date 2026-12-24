// Writes THIRD_PARTY_LICENSES.md for everything that ends up in the published app.
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const lock = JSON.parse(await readFile(join(root, 'package-lock.json'), 'utf8'));

// Development packages whose output or files are also published.
const alsoShipped = ['node_modules/tailwindcss'];

// Licenses for packages that name a license but do not include its text.
const notes = {};

const names = Object.entries(lock.packages)
  .filter(([path, info]) => path && ((!info.dev && !info.optional) || alsoShipped.includes(path)))
  .map(([path]) => path)
  .filter((path) => !/@types\/|csstype$/.test(path)) // Types are removed by the build.
  .sort();

const allowed = /^(MIT|ISC|Apache-2\.0|BSD-[23]-Clause|OFL-1\.1|0BSD|\(MIT OR .*\))$/;
const rows = [];
const texts = [];
for (const path of names) {
  const folder = join(root, path);
  const info = JSON.parse(await readFile(join(folder, 'package.json'), 'utf8'));
  const license = info.license ?? info.licenses?.map((l) => l.type).join(' or ') ?? 'not stated';
  if (!allowed.test(license)) console.warn(`Check by hand: ${info.name} (${license})`);
  const file = (await readdir(folder)).find((name) => /^(licen[cs]e|copying)/i.test(name));
  const text = file ? (await readFile(join(folder, file), 'utf8')).trim() : notes[info.name];
  if (!text) console.warn(`No license text: ${info.name} (${license})`);
  const url = `https://www.npmjs.com/package/${info.name}`;
  rows.push(`| [${info.name}](${url}) | ${info.version} | ${license} |`);
  texts.push(
    `## ${info.name}\n\n\`\`\`text\n${text ?? `Published under the ${license} license.`}\n\`\`\``,
  );
}

const output = `# Third-party licenses

Heliovyn's own code is under the [MIT License](LICENSE). The published app also contains the open-source
work listed here, with thanks to its authors. A few packages are listed because others depend on them,
even though browsers do not use them. This file is written by \`npm run licenses\`.


| Package | Version | License |
| --- | --- | --- |
${rows.join('\n')}

${texts.join('\n\n')}
`;
await writeFile(join(root, 'THIRD_PARTY_LICENSES.md'), output);
console.log(`Listed ${names.length} packages.`);
