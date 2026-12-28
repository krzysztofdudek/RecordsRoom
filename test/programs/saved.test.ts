import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdirSync, mkdtempSync, renameSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { after } from 'node:test';
import { fileURLToPath } from 'node:url';
import { archiveIn, OLD, OWN, ownOf } from '../driver/home.ts';
import { openPair } from '../driver/joined.ts';
import { asks, started } from '../driver/program.ts';

const folder = mkdtempSync(join(tmpdir(), 'saved-'));
let pair: ReturnType<typeof openPair> | undefined;
after(async () => {
  await pair?.kill();
  rmSync(folder, { recursive: true, force: true });
});

test('the shipped programs go on with the files of an earlier release where they lie and in the new folder: what waited comes in, all is found, and a taker with an empty folder brings nothing twice', async () => {
  const saved = fileURLToPath(new URL('../saved-worlds/1', import.meta.url));
  cpSync(join(saved, 'home'), join(folder, 'home'), { recursive: true });
  cpSync(join(saved, 'archive'), join(folder, 'harbor', OLD, 'archive'), { recursive: true });
  const { held, packed, t3, looksAlone, brings, tidies, index, homes } = pair = openPair(folder);
  const before = ['threads/pilot/returns', 'runs/run-1', ...Array.from({ length: 12 }, (_, n) => `messages/m${n + 1}`)];
  assert.deepEqual([held().toSorted(), packed().toSorted()], [before.toSorted(), before.toSorted()]);
  // T3 has the last two no more, so they can only come from what the taker copied.
  t3(12);
  assert.ok(await looksAlone() > 0);
  await brings();
  const all = [...before, 'messages/m13', 'messages/m14'];
  assert.deepEqual(held().toSorted(), all.toSorted());
  const [harbor, kestrel] = homes;
  // First with the index of that release, then with the same in its new place, and last with one made anew, for which the packed week is read.
  for (const how of ['kept', 'brought over', 'made anew']) {
    if (how === 'brought over') for (const home of homes) {
      assert.equal(ownOf(home), join(home, OLD));
      mkdirSync(join(home, OWN, '..'), { recursive: true });
      renameSync(join(home, OLD), join(home, OWN));
    }
    if (how === 'made anew') for (const path of index()) rmSync(path);
    await tidies();
    assert.ok(index().every((path) => path.startsWith(join(harbor, how === 'kept' ? OLD : '.oma/records-room/cache'))) && index().length > 0);
    const reader = started('src/store/programs/reader.ts', harbor, { env: { AREA: 'Halden' } });
    try {
      for (const n of [1, 12, 13, 14]) {
        reader.say({ n, ask: asks('Halden', { words: [`${800_000 + n}`] }) });
        const { answer } = JSON.parse(await reader.next() ?? '{}') as { answer: { results: { id: { outside: string } }[] } };
        assert.deepEqual(answer.results.map(({ id }) => id.outside), [`messages/m${n}`], `the index is ${how}`);
      }
    } finally {
      await reader.kill();
    }
  }
  assert.equal(existsSync(join(archiveIn(harbor), 'areas')), true);
  rmSync(ownOf(kestrel), { recursive: true });
  await looksAlone();
  await brings();
  assert.deepEqual(held().toSorted(), all.toSorted());
});
