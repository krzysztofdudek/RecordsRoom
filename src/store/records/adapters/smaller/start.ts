import { spawn, type ChildProcess, type StdioOptions } from 'node:child_process';
import { closeSync, fsyncSync, openSync, realpathSync, rmSync } from 'node:fs';
import { constants, freemem, setPriority } from 'node:os';
import { resolve } from 'node:path';
import type { Readable, Writable } from 'node:stream';
import { crc32, deflateSync } from 'node:zlib';
import type { Clock } from '../../../../both/time/offers.ts';
import type { Job, Said, Smaller } from '../../ports/smaller.ts';
import { folderIn, halfIn } from '../files/names.ts';
import { STAYS } from './codes.ts';

/** So much memory has to be free, more for a picture of many points, and one that takes longer is ended. */
const LEAST = 1_000_000_000;
/** The hardest picture measured took 34 bytes of memory for each point. */
const PER_POINT = 40;
const WITHIN = 120_000;
/** The side of the invented picture of the trial. */
const TRIAL = 64;

/** A small picture of noise: invented here, and enough of it that its smaller form is smaller. */
function invented() {
  const chunk = (name: string, data: Uint8Array) => {
    const all = Buffer.alloc(12 + data.length);
    all.writeUInt32BE(data.length);
    all.write(name, 4, 'latin1');
    all.set(data, 8);
    all.writeUInt32BE(crc32(all.subarray(4, 8 + data.length)), 8 + data.length);
    return all;
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(TRIAL);
  head.writeUInt32BE(TRIAL, 4);
  head.set([8, 2], 8);
  const rows = Buffer.alloc((3 * TRIAL + 1) * TRIAL);
  for (let at = 0, some = 1; at < rows.length; at++) {
    some = (some * 75 + 74) % 65_537;
    rows[at] = at % (3 * TRIAL + 1) ? some & 255 : 0;
  }
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(rows)), chunk('IEND', Buffer.alloc(0))]);
}

/** `archive` is the whole of it. `onEnd` is told when what was started has come to an end, and `path` is the program, from the root of the release. */
export function smallerIn(archive: string, clock: Clock, { free = freemem, node = process.execPath, path = 'src/store/programs/pictures.ts', onEnd = () => {} }: { free?: () => number; node?: string; path?: string; onEnd?: () => void } = {}): Smaller {
  // Node holds what it may read against the names with no link in them.
  const root = realpathSync(resolve(import.meta.dirname, '../../../../..'));
  const program = resolve(root, path);
  let said: Said = 'silent';
  type Run = { program?: ChildProcess; stop: () => void; half?: string };
  let run: Run | undefined;
  /** The new file of the one that was made, while nobody gave it its place. */
  let left: string | undefined;
  // Nothing may be left behind, whatever ends this program.
  const kill = () => { run?.program?.kill('SIGKILL'); };
  const end = (mine: Run, how: Said) => {
    if (run !== mine) return;
    run = undefined;
    process.off('exit', kill);
    mine.stop();
    if (how === 'made') left = mine.half;
    else if (mine.half !== undefined) rmSync(mine.half, { force: true });
    said = how;
    onEnd();
  };
  /** One run of the program, which may read the files of the release and nothing else. */
  const started = (mine: Run, args: string[], stdio: StdioOptions, then: () => void) => {
    const child = mine.program = spawn(node, ['--v8-pool-size=0', '--permission', `--allow-fs-read=${root}/*`, program, ...args], { stdio });
    const stop = clock.later(WITHIN, () => child.kill('SIGKILL'));
    mine.stop = stop;
    child.once('error', () => end(mine, 'silent'));
    // Not `exit`: what it wrote may still lie in a pipe then.
    child.once('close', (code) => {
      stop();
      if (run !== mine) return;
      if (code === 0) then();
      else end(mine, code === STAYS ? 'not' : 'silent');
    });
    if (child.pid !== undefined) setPriority(child.pid, constants.priority.PRIORITY_LOW);
    return child;
  };
  const opened = <T>(path: string, flags: string, work: (file: number) => T) => {
    const file = openSync(path, flags, 0o600);
    try {
      return work(file);
    } finally {
      closeSync(file);
    }
  };

  const ofJob = (mine: Run, { area, sum, width, height }: Job) => {
    const half = mine.half = halfIn(archive, area, sum);
    const back = () => {
      opened(half, 'r', fsyncSync);
      opened(folderIn(archive, area), 'r', fsyncSync);
      opened(half, 'r', (file) => started(mine, ['back', `${width}`, `${height}`], [file, 'ignore', 'ignore'], () => end(mine, 'made')));
    };
    opened(`${folderIn(archive, area)}/${sum}`, 'r', (from) => opened(half, 'w', (to) => started(mine, ['make'], [from, 'ignore', 'ignore', to], back)));
  };

  /** All through pipes, so that nothing of the trial is on the disk. */
  const ofTrial = (mine: Run) => {
    const made: Buffer[] = [];
    const first = started(mine, ['make'], ['pipe', 'ignore', 'ignore', 'pipe'], () => {
      const second = started(mine, ['back', `${TRIAL}`, `${TRIAL}`], ['pipe', 'ignore', 'ignore'], () => end(mine, 'made'));
      second.stdin?.on('error', () => { /* it has ended, and `close` tells */ }).end(Buffer.concat(made));
    });
    (first.stdio[3] as Readable).on('data', (part: Buffer) => made.push(part));
    (first.stdin as Writable).on('error', () => { /* as above */ }).end(invented());
  };

  return {
    start: (job) => {
      if (run || free() < Math.max(LEAST, job ? PER_POINT * job.width * job.height : 0)) return false;
      said = 'busy';
      process.once('exit', kill);
      const mine: Run = run = { stop: () => {} };
      if (job) ofJob(mine, job);
      else ofTrial(mine);
      return true;
    },
    ask: () => said,
    drop: () => {
      if (left !== undefined) rmSync(left, { force: true });
      left = undefined;
      const mine = run;
      if (!mine) return;
      mine.program?.kill('SIGKILL');
      end(mine, 'silent');
    },
  };
}
