// Lays a release into a new folder: this Node, the programs and the installer.
//   node install/pack.mjs <folder>
import { createHash } from 'node:crypto';
import { cpSync, existsSync, globSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const [, , asked] = process.argv;
/** @param {string} why @returns {never} */
const end = (why) => {
  console.error(why);
  return process.exit(1);
};
if (!asked) throw end('Say where: node install/pack.mjs <folder>');
const folder = resolve(asked);
if (existsSync(folder) && readdirSync(folder).length) end(`${folder} is not empty. Name a new folder.`);
// Such a Node starts only where the same libraries lie.
if (Object.entries(process.config.variables).some(([name, is]) => /^node_shared/.test(name) && is === true)) end('This Node needs libraries of this computer. Pack with one from nodejs.org.');

mkdirSync(folder, { recursive: true });
const { version, type } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
for (const [from, to] of [['src', 'src'], ['install/linux', 'linux'], ['install/macos', 'macos'], ['install/run.ts', 'run.ts'], ['install/install', 'install'], ['install/install.ts', 'install.ts'], ['LICENSE', 'LICENSE']]) cpSync(join(root, from), join(folder, to), { recursive: true });
cpSync(process.execPath, join(folder, 'node'), { dereference: true });
writeFileSync(join(folder, 'package.json'), `${JSON.stringify({ name: 'records-room', private: true, type })}\n`);

const sum = createHash('sha256');
for (const path of globSync('**', { cwd: folder }).sort()) if (statSync(join(folder, path)).isFile()) sum.update(`${path}\0`).update(createHash('sha256').update(readFileSync(join(folder, path))).digest());
writeFileSync(join(folder, 'release.json'), `${JSON.stringify({ version, sum: sum.digest('hex') })}\n`);
console.log(`Records Room ${version} lies in ${folder}. ${process.platform === 'darwin' ? `On a Mac: sh '${folder}/install'` : `On the computer that keeps the archive: sh '${folder}/install' --store`}`);
