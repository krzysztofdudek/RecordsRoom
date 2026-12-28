import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { after } from 'node:test';
import { fileURLToPath } from 'node:url';
import { openPair } from '../driver/joined.ts';
import { asks, started } from '../driver/program.ts';

const folder = mkdtempSync(join(tmpdir(), 'saved-'));
let pair: ReturnType<typeof openPair> | undefined;
after(async () => {
  await pair?.kill();
  rmSync(folder, { recursive: true, force: true });
});

test('the shipped programs go on with the files of an earlier release: what waited comes in, all is found, and a taker with an empty folder brings nothing twice', async () => {
  cpSync(fileURLToPath(new URL('../saved-worlds/1', import.meta.url)), folder, { recursive: true });
  const { held, packed, t3, looksAlone, brings, tidies, areas, own } = pair = openPair(folder);
  const before = ['threads/pilot/returns', 'runs/run-1', ...Array.from({ length: 12 }, (_, n) => `messages/m${n + 1}`)];
  assert.deepEqual([held().toSorted(), packed().toSorted()], [before.toSorted(), before.toSorted()]);
  // T3 has the last two no more, so they can only come from what the taker copied.
  t3(12);
  assert.ok(await looksAlone() > 0);
  await brings();
  const all = [...before, 'messages/m13', 'messages/m14'];
  assert.deepEqual(held().toSorted(), all.toSorted());
  // First with the index of that release, then with one made anew, for which the packed week is read.
  for (const index of ['kept', 'made anew']) {
    if (index === 'made anew') for (const name of readdirSync(areas()[0]!)) if (name.startsWith('index.')) rmSync(join(areas()[0]!, name));
    await tidies();
    const reader = started('src/store/programs/reader.ts', areas()[0]!, { env: { AREA: 'Halden' } });
    try {
      for (const n of [1, 12, 13, 14]) {
        reader.say({ n, ask: asks('Halden', { words: [`${800_000 + n}`] }) });
        const { answer } = JSON.parse(await reader.next() ?? '{}') as { answer: { results: { id: { outside: string } }[] } };
        assert.deepEqual(answer.results.map(({ id }) => id.outside), [`messages/m${n}`], `the index is ${index}`);
      }
    } finally {
      await reader.kill();
    }
  }
  rmSync(own, { recursive: true });
  await looksAlone();
  await brings();
  assert.deepEqual(held().toSorted(), all.toSorted());
});
