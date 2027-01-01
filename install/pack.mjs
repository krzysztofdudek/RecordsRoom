// Lays a release into a new folder: this Node, the programs, the package that makes pictures smaller, the installer, and on Linux `llama-server`, which is fetched unless its archive is named.
//   node install/pack.mjs <folder> [<archive of llama-server>]
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import fs, { chmodSync, cpSync, existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { layLlama } from './llama.mjs';
import { layWebp } from './webp.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const [, , asked, llama] = process.argv;
/** @param {string} why @returns {never} */
const end = (why) => {
  console.error(why);
  return process.exit(1);
};
const { version, type, engines } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
// An older one cannot even read the sources, so they are loaded after this.
const least = Number(/\d+/.exec(engines.node)?.[0]);
if (Number(process.versions.node.split('.')[0]) < least) end(`This is Node ${process.versions.node}. Pack with Node ${least} or later from nodejs.org.`);
if (!asked) throw end('Say where: node install/pack.mjs <folder>');
const folder = resolve(asked);
if (existsSync(folder) && readdirSync(folder).length) end(`${folder} is not empty. Name a new folder.`);
// Such a Node starts only where the same libraries lie.
if (Object.entries(process.config.variables).some(([name, is]) => /^node_shared/.test(name) && is === true)) end('This Node needs libraries of this computer. Pack with one from nodejs.org.');

const { MODEL } = await import('../src/store/search/offers.ts');
const { FORM: index } = await import('../src/store/search/adapters/index/files.ts');
const { FORM: meaning } = await import('../src/store/search/adapters/vectors/files.ts');
const { FORM: files } = await import('../src/store/records/adapters/files/folder.ts');
const { FORM: records } = await import('../src/store/records/adapters/records/file.ts');

/** The commit whose files are packed, or why there is none. */
function committed() {
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith('GIT_')));
  const git = (/** @type {string[]} */ ...args) => {
    const { status, stdout } = spawnSync('git', ['-C', root, ...args], { env, encoding: 'utf8' });
    return status === 0 ? stdout.trim() : undefined;
  };
  const top = git('rev-parse', '--show-toplevel');
  // A copy without Git may lie inside somebody's repository.
  if (top === undefined || realpathSync(top) !== realpathSync(root)) return { noCommit: 'packed from a folder without Git' };
  if (git('status', '--porcelain', '--untracked-files=all', '--', 'src', 'install', 'LICENSE', 'package.json', 'package-lock.json') !== '') return { noCommit: 'packed with changes that are not committed' };
  const [id, time] = git('log', '-1', '--format=%H %ct')?.split(' ') ?? [];
  return id ? { commit: { id, time: Number(time) } } : { noCommit: 'packed from a folder without a commit' };
}

mkdirSync(folder, { recursive: true });
for (const [from, to] of [['src', 'src'], ['install/linux', 'linux'], ['install/macos', 'macos'], ['install/run.ts', 'run.ts'], ['install/places.ts', 'places.ts'], ['install/releases.ts', 'releases.ts'], ['install/install', 'install'], ['install/install.ts', 'install.ts'], ['LICENSE', 'LICENSE']]) cpSync(join(root, from), join(folder, to), { recursive: true });
cpSync(process.execPath, join(folder, 'node'), { dereference: true });
if ((statSync(join(folder, 'node')).mode & 0o005) !== 0o005) {
  chmodSync(join(folder, 'node'), 0o755);
  console.log(`Other accounts of this computer cannot run ${process.execPath}. The copy that was packed they can.`);
}
const noPictures = layWebp(root, folder);
if (noPictures) end(noPictures);
const not = process.platform === 'linux' ? await layLlama(join(folder, 'llama'), llama) : undefined;
if (not) end(`Nothing was packed for the search by meaning, for ${not}. Take ${folder} away, and pack once more.`);
writeFileSync(join(folder, 'package.json'), `${JSON.stringify({ name: 'records-room', private: true, type })}\n`);

const sum = createHash('sha256');
for (const path of fs.globSync('**', { cwd: folder }).sort()) if (statSync(join(folder, path)).isFile()) sum.update(`${path}\0`).update(createHash('sha256').update(readFileSync(join(folder, path))).digest());
const from = committed();
writeFileSync(join(folder, 'release.json'), `${JSON.stringify({ version, sum: sum.digest('hex'), model: MODEL, forms: { records, index, meaning, files }, ...from })}\n`);
if (!from.commit) console.log(`A build without a commit counts as older than a build of ${version} that has one.`);
console.log(`Records Room ${version}, ${from.commit ? `commit ${from.commit.id.slice(0, 7)}` : from.noCommit}, lies in ${folder}. ${process.platform === 'darwin' ? `On a Mac: sh '${folder}/install'` : `On the computer that keeps the archive: sh '${folder}/install' --store`}`);
