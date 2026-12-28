import { createHash } from 'node:crypto';
import { constants, createReadStream, createWriteStream, linkSync, readdirSync, realpathSync, renameSync, rmSync, statSync } from 'node:fs';
import { copyFile } from 'node:fs/promises';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { Clock } from '../../../../both/time/offers.ts';
import { MODEL } from '../../domain/meaning.ts';

/** Named by the state of that place in which the file was looked at. */
const FROM = 'https://huggingface.co/gpustack/bge-m3-GGUF/resolve/2d48f1737679ad900d5c26c5aad5410e9c70fdca/bge-m3-FP16.gguf';
/** So long nothing may come, and then it is given up. */
const QUIET = 60_000;
const codeOf = (error: unknown) => (error as { code?: string }).code;

/** Brings the file of the model into this folder as `file`. Whatever has another checksum goes, and nothing is started with it. */
export function filesOf(folder: string, file: string, clock: Clock, needs = MODEL, from = FROM) {
  for (const name of readdirSync(folder)) if (name.endsWith('.half')) rmSync(`${folder}/${name}`);
  let fetching: AbortController | undefined;
  const counts = (sum: ReturnType<typeof createHash>, came = () => {}) => new Transform({ transform(part, _, next) { sum.update(part); came(); next(null, part); } });
  const taken = (half: string, sum: string) => {
    if (sum !== needs.sum) return 'another' as const;
    renameSync(half, file);
    return 'here' as const;
  };
  const summed = async (path: string) => {
    const sum = createHash('sha256');
    for await (const part of createReadStream(path, { highWaterMark: 1024 * 1024 })) sum.update(part as Uint8Array);
    return sum.digest('hex');
  };
  return {
    stop: () => fetching?.abort(),
    /** On one disk it takes no room, for both names lead to the same bytes. */
    take: async (path: string) => {
      const half = `${folder}/taken.half`;
      try {
        if (statSync(path).size !== needs.size) return 'another' as const;
        rmSync(half, { force: true });
        try {
          // A link to a symbolic link would be another symbolic link, which leads nowhere once that one goes.
          linkSync(realpathSync(path), half);
        } catch {
          // Another disk, or a file of somebody else.
          await copyFile(path, half, constants.COPYFILE_FICLONE);
        }
        const said = taken(half, await summed(half));
        if (said === 'here') fetching?.abort();
        return said;
      } catch (error) {
        // Somebody named it, so whatever else is wrong with it, it cannot be read.
        return codeOf(error) === 'ENOSPC' ? 'full' as const : 'none' as const;
      } finally {
        rmSync(half, { force: true });
      }
    },
    /** The request holds nothing but the name of the file. */
    fetches: async () => {
      const half = `${folder}/fetched.half`;
      const mine = fetching = new AbortController();
      let stop = () => {};
      const came = () => {
        stop();
        stop = clock.later(QUIET, () => mine.abort());
      };
      came();
      try {
        const answer = await fetch(from, { signal: mine.signal });
        if (!answer.ok || !answer.body) return 'away' as const;
        const sum = createHash('sha256');
        await pipeline(answer.body, counts(sum, came), createWriteStream(half, { mode: 0o600 }), { signal: mine.signal });
        return taken(half, sum.digest('hex'));
      } catch (error) {
        // Whatever broke on the way, the next hour tries again.
        return codeOf(error) === 'ENOSPC' ? 'full' as const : 'away' as const;
      } finally {
        stop();
        rmSync(half, { force: true });
        if (fetching === mine) fetching = undefined;
      }
    },
  };
}
