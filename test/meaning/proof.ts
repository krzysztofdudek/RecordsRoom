// The known numbers of src/store/search/domain/proof.ts, by a release's `llama-server` and the real model, and how alike an Ollama's are to those that stand there.
//   node test/meaning/proof.ts <llama-server> <file of the model>       prints them, to put them there when the model is another one
//   node test/meaning/proof.ts <address of an Ollama> <name of the model there>
// It sends nothing but the invented texts of that file.
import { mkdtempSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { modelIn } from '../../src/store/search/adapters/meaning-model/server.ts';
import { likeness } from '../../src/store/search/domain/meaning.ts';
import { PROOF, proves } from '../../src/store/search/domain/proof.ts';

const clock = { now: () => new Date().toISOString(), later: (ms: number, run: () => void) => { const one = setTimeout(run, ms); return () => clearTimeout(one); } };
const [, , by = '', model = ''] = process.argv;
const isThere = by.startsWith('http');
// Beside the model, for on another disk it would have to be copied.
const folder = mkdtempSync(join(isThere ? '/tmp' : dirname(resolve(model)), 'proof-'));
const its = modelIn({ folder, program: resolve(by), clock });
const texts = PROOF.map(({ text }) => text);
try {
  const began = performance.now();
  if (isThere) {
    const there = { address: by, model };
    console.log(await its.digestAt(there));
    const said = await its.numbersAt(there, texts);
    if (said === 'away') throw new Error('it does not answer');
    console.log(PROOF.map(({ text, numbers }, at) => `${likeness(numbers, said.all[at]!).toFixed(6)}  ${text.length} letters`).join('\n'));
    console.log(proves(said.all), `${(performance.now() - began).toFixed(0)} ms, ${said.loading.toFixed(0)} of them before it began`);
  } else {
    if (await its.bring(resolve(model)) !== 'here') throw new Error('that is not the file of this release');
    for (const text of texts) {
      const said = await its.numbersOf([text], 'counting');
      if (said === 'away') throw new Error('it does not answer');
      const numbers = said[0]!;
      const most = Math.max(...numbers.map(Math.abs));
      console.log(`  '${Buffer.from(Int8Array.from(numbers, (one) => Math.round(one / most * 127)).buffer).toString('base64')}',`);
    }
    console.error(`${(performance.now() - began).toFixed(0)} ms`);
  }
} finally {
  its.end();
  rmSync(folder, { recursive: true });
}
