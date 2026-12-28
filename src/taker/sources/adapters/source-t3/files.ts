import { constants, type BigIntStats } from 'node:fs';
import { lstat, open, readdir, readFile, readlink, realpath } from 'node:fs/promises';
import { userInfo } from 'node:os';
import { join } from 'node:path';
import { macAsks } from '../../../../both/areas/offers.ts';
import type { T3File } from '../../../../both/conversations/offers.ts';
import { fieldsOf, fromJson } from '../../../../both/json.ts';
import { attachedAs, isPlain, whyNot } from '../../domain/named.ts';
import type { SourceT3 } from '../../ports/source-t3.ts';

const NOWHERE = ['ENOENT', 'ENOTDIR', 'ELOOP', 'ENAMETOOLONG'];
/** What this gives, `gone` when nothing is there, or `elsewhere` when the disk does not let this account have it. */
async function tried<T>(does: () => Promise<T>) {
  try {
    return await does();
  } catch (error) {
    const { code } = error as NodeJS.ErrnoException;
    if (!code) throw error;
    return NOWHERE.includes(code) ? 'gone' : 'elsewhere';
  }
}

const stampOf = ({ dev, ino, size, ctimeNs }: BigIntStats) => [dev, ino, size, ctimeNs].join(' ');
/** Opens what lies at a path without any link, and holds nobody up when that is a pipe by now. Whether it is still at that path, only macOS sees to here. */
const openAt = async (real: string, isMac: boolean) => isMac
  // O_NOFOLLOW_ANY, for which Node has no name: no link may stand anywhere on the way. Linux passes over this number.
  ? open(real, constants.O_RDONLY | constants.O_NONBLOCK | 0x20000000)
  : open(real, constants.O_RDONLY | constants.O_NONBLOCK | constants.O_NOFOLLOW);

/** The files that T3's rows name. `folder` is the one of its database. */
export function filesBeside(folder: string, results: string, isMac = process.platform === 'darwin'): Pick<SourceT3, 'file' | 'deletes'> {
  const { uid } = userInfo();
  const attachments = join(folder, 'attachments');
  let room = Buffer.alloc(0);
  const pathOf = async (named: T3File) => {
    if (named.is !== 'attached') return isPlain(named.path) ? { path: named.path } : 'elsewhere';
    const found = attachedAs(await readdir(attachments), named);
    return typeof found === 'string' ? found : { path: join(attachments, found.name) };
  };
  const rootOf = async (path: string) => {
    const real = await tried(() => realpath(path));
    // No path begins with it.
    return real === 'gone' || real === 'elsewhere' ? '\0' : real;
  };
  return {
    file: async (named, from, most) => tried(async () => {
      const found = await pathOf(named);
      if (typeof found === 'string') return found;
      const { path } = found;
      if (isMac && macAsks(path)) return 'elsewhere';
      const facts = await lstat(path, { bigint: true });
      const real = await realpath(path);
      if (isMac && macAsks(real)) return 'elsewhere';
      const [newest] = [facts.mtimeMs, facts.ctimeMs].toSorted((a, b) => Number(b - a));
      const size = Number(facts.size);
      const why = whyNot(named, { isFile: facts.isFile(), isOwn: Number(facts.uid) === uid, names: Number(facts.nlink), changed: Number(newest), size, real }, { results: await rootOf(results), attached: await rootOf(attachments) });
      if (why) return why;
      const file = await openAt(real, isMac);
      try {
        const opened = await file.stat({ bigint: true });
        if (!opened.isFile()) return 'elsewhere';
        // A folder on the way may have become a link since it was looked at, and then this is not the file whose path was judged.
        if (!isMac && await readlink(`/proc/self/fd/${file.fd}`) !== real) return 'gone';
        const stamp = stampOf(opened);
        if (stamp !== stampOf(facts)) return 'gone';
        if (room.length < most) room = Buffer.alloc(most);
        const { bytesRead } = most ? await file.read(room, 0, most, from) : { bytesRead: 0 };
        return { path: real, stamp, size, bytes: room.subarray(0, bytesRead) };
      } finally {
        await file.close();
      }
    }),
    deletes: async () => {
      const said = await tried(() => readFile(join(folder, 'settings.json'), 'utf8'));
      return fieldsOf(fromJson(said)).deleteOldToolCalls === true;
    },
  };
}
