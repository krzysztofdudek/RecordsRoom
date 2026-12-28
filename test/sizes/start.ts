// The writer's start when it has to make the register and the places anew, over 1.2 million invented things in 60 weeks that
// came in mixed: its seconds and its memory, which has to stay below 500 MB.
//   node test/sizes/start.ts
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { placesIn } from '../../src/store/records/adapters/places/file.ts';
import { aboutOf, make, sealOf } from '../../src/store/records/adapters/records/file.ts';
import { recordsIn } from '../../src/store/records/adapters/records/weeks.ts';
import { registersIn } from '../../src/store/records/adapters/register/file.ts';
import { textSum } from '../../src/store/records/domain/piece.ts';
import { catchUp } from '../../src/store/records/offers.ts';

const THINGS = 1_200_000;
const WEEKS = 60;
const MOST_MB = 500;
const AREA = 'a1a1a1a1a1a1';
const CAME = '2026-12-15T08:30:00.000Z';

/** Written straight into the files, for taking each in alone would last many times as long. */
function fill(folder: string) {
  const records = recordsIn(folder);
  records.close();
  const where = join(folder, 'areas', AREA, 'records');
  mkdirSync(where, { recursive: true });
  for (let week = 0; week < WEEKS; week++) {
    const monday = new Date(Date.parse('2026-12-14') - week * 7 * 24 * 60 * 60_000).toISOString().slice(0, 10);
    make(join(where, `${monday}.1.sqlite`), (file) => {
      const put = file.prepare('insert into pieces values (?, ?, ?, ?, ?, ?, null, null)');
      file.exec('begin');
      for (let number = week + 1; number <= THINGS; number += WEEKS) {
        const text = `After the audit, ${number}.`;
        const line = Buffer.from(text);
        const about = aboutOf({ source: 'claude-code', place: `returns ${number % 5000}`, id: `${number}`, version: '1', computer: 'kestrel', came: CAME, sum: textSum(text), holds: { parts: [{ is: 'words', id: `${number}` }] }, text });
        put.run(number, sealOf(number, about, line), about, CAME, line.length, line);
      }
      file.exec('commit');
    });
  }
}

const [, , given] = process.argv;
if (given) {
  const [records, register, places] = [recordsIn(given), registersIn(given), placesIn(given)];
  const began = performance.now();
  await catchUp({ records, register, places, chance: { bytes: randomBytes }, here: 'harbor' });
  const peak = process.resourceUsage().maxRSS / 1024;
  const complete = Math.max(...Object.values(await register.files(AREA))) === THINGS;
  console.log(`${THINGS} things in ${WEEKS} weeks: ${((performance.now() - began) / 1000).toFixed(1)} s, peak memory ${peak.toFixed(0)} MB${complete ? '' : ', NOT COMPLETE'}`);
  process.exit(complete && peak < MOST_MB ? 0 : 1);
}
const folder = mkdtempSync(join(tmpdir(), 'start-'));
try {
  fill(folder);
  // The files came past the writer, so its state has to hear how far their numbers go.
  const state = new DatabaseSync(join(folder, 'state.sqlite'));
  state.exec(`insert into numbers values (${THINGS})`);
  state.close();
  process.exitCode = spawnSync(process.execPath, ['--no-warnings', import.meta.filename, folder], { stdio: 'inherit' }).status!;
} finally {
  rmSync(folder, { recursive: true, force: true });
}
