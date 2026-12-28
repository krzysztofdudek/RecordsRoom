// `llama-server` of llama.cpp, which counts for the search by meaning. A release for Linux brings it, for only there an archive is kept.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const BUILD = 'b13523';
/** @type {Record<string, string>} */
const SUMS = {
  x64: '5f9addb8b9a310cffb33c0f6037d88a04e8be1cb11a530728758de58128c161c',
  arm64: '79fca63369bfaec55db4f002fc07b811032d579730fb1b305d4037a9eee8c04e',
};
/** What the program needs of all that lies there, under the names by which it looks for it. */
const NEEDED = /^(llama-server|LICENSE|libllama-server-impl\.so|lib(llama|llama-common|mtmd|ggml|ggml-base)\.so\.\d+|libggml-cpu-.+\.so)$/;

/** Puts it into this folder with its licence, out of the file that `given` names, or else out of the one that is fetched. Says why not, or nothing.
 * @param {string} folder @param {string} [given] */
export async function layLlama(folder, given) {
  const wanted = SUMS[process.arch];
  if (!wanted) return `there is no llama-server for ${process.arch}`;
  const from = `https://github.com/ggml-org/llama.cpp/releases/download/${BUILD}/llama-${BUILD}-bin-ubuntu-${process.arch}.tar.gz`;
  const bytes = given === undefined ? await fetch(from).then(async (answer) => answer.ok ? Buffer.from(await answer.arrayBuffer()) : undefined) : readFileSync(given);
  if (!bytes) return `${from} does not answer`;
  if (createHash('sha256').update(bytes).digest('hex') !== wanted) return `${given ?? from} is not the file that this release needs`;
  const half = mkdtempSync(join(tmpdir(), 'llama-'));
  try {
    writeFileSync(join(half, 'all.tar.gz'), bytes);
    execFileSync('tar', ['-xzf', join(half, 'all.tar.gz'), '-C', half]);
    const all = join(half, `llama-${BUILD}`);
    mkdirSync(folder, { recursive: true });
    for (const name of readdirSync(all)) if (NEEDED.test(name)) copyFileSync(join(all, name), join(folder, name));
  } finally {
    rmSync(half, { recursive: true });
  }
  return undefined;
}
