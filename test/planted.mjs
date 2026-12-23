// Plants one fault at a time in a copy of the project and says whether test/run.mjs went red for it.
//   node test/planted.mjs [<part of what a fault says>]
// The faults of the law are planted by .lawcheck/faults/run.mjs.
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FAULTS } from './planted-faults.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const place = mkdtempSync(join(tmpdir(), 'planted-'));
process.on('exit', () => rmSync(place, { recursive: true, force: true }));
for (const path of ['src', 'sim', 'test', 'install', 'package.json', 'tsconfig.json'].filter((one) => existsSync(join(root, one)))) cpSync(join(root, path), join(place, path), { recursive: true });
symlinkSync(join(root, 'node_modules'), join(place, 'node_modules'));

const run = (env) => spawnSync(process.execPath, ['test/run.mjs'], { cwd: place, encoding: 'utf8', env: { ...process.env, ...env } });
const calm = run();
if (calm.status !== 0) { console.log(`red before anything was planted\n${calm.stdout}${calm.stderr}`); process.exit(1); }

const faults = FAULTS.filter(({ what }) => what.includes(process.argv[2] ?? ''));
let caught = 0;
for (const { what, at, add, swap, env, by } of faults) {
  const path = at && join(place, at);
  const before = path && existsSync(path) ? readFileSync(path, 'utf8') : undefined;
  if (swap && before?.split(swap[0]).length !== 2) { console.log(`LOST   ${what}: "${swap[0]}" does not stand once in ${at}`); continue; }
  if (path) {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, swap ? before.replace(swap[0], () => swap[1]) : `${before ?? ''}${add}\n`);
  }
  const { status, stdout } = run(env);
  if (path) { if (before === undefined) rmSync(path); else writeFileSync(path, before); }
  const right = status !== 0 && stdout.includes(by);
  caught += right;
  console.log(right ? `ok     ${what}` : `MISSED ${what}\n${stdout}`);
}
console.log(`${caught} of ${faults.length} planted faults caught`);
process.exitCode = faults.length && caught === faults.length ? 0 : 1;
