import type { SourceT3 } from '../../../../src/taker/sources/ports/source-t3.ts';
import { attachedAs, isPlain, whyNot } from '../../../../src/taker/sources/domain/named.ts';

/** What stands at a path. `to`: it is a link. `is`: it is no file at all. `isOthers`: another person has it. `names`: it stands under so many. `size`: it is as long as this, whatever is read of it. */
export type Lying = { bytes?: Uint8Array; size?: number; changed: string; to?: string; is?: 'folder' | 'pipe'; isOthers?: boolean; names?: number };
/** Lena's disk, as far as a row of T3 may name something on it. `settings` are T3's own. */
export type Beside = { at: Map<string, Lying>; settings: string };
export const RESULTS = '/home/alice/.claude/projects';
export const ATTACHED = '/home/alice/.t3/userdata/attachments';

/** Which file it is, as the disk numbers them. */
const numbers = new WeakMap<Lying, number>();
let newest = 0;
function stampOf(one: Lying) {
  if (!numbers.has(one)) numbers.set(one, ++newest);
  return `${numbers.get(one)} ${one.changed}`;
}

/** Follows each link on the way, as the disk does, and at the end too. */
function realOf({ at }: Beside, path: string): string | undefined {
  let real = '';
  for (const [n, name] of path.split('/').slice(1).entries()) {
    if (n > 40) return undefined;
    real = `${real}/${name}`;
    const to = at.get(real)?.to;
    if (to !== undefined) real = realOf({ at, settings: '' }, to) ?? '';
  }
  return real;
}

export const filesOf = (beside: Beside): Pick<SourceT3, 'file' | 'deletes'> => ({
  file: async (named, from, most) => {
    const found = named.is === 'attached' ? attachedAs([...beside.at.keys()].filter((path) => path.startsWith(`${ATTACHED}/`)).map((path) => path.slice(ATTACHED.length + 1)), named) : isPlain(named.path) ? { name: '' } : 'elsewhere';
    if (typeof found === 'string') return found;
    const path = named.is === 'attached' ? `${ATTACHED}/${found.name}` : named.path;
    const folder = realOf(beside, path.slice(0, path.lastIndexOf('/')))!;
    const own = beside.at.get(`${folder}/${path.slice(path.lastIndexOf('/') + 1)}`);
    const real = realOf(beside, path)!;
    const { bytes = new Uint8Array(), changed, isOthers = false, names = 1, size = bytes.length, to, is } = own ?? { changed: '' };
    if (!own || to !== undefined && !beside.at.has(real)) return 'gone';
    return whyNot(named, { isFile: !is && to === undefined, isOwn: !isOthers, names, changed: Date.parse(changed), size, real }, { results: RESULTS, attached: ATTACHED })
      ?? { path: real, stamp: stampOf(own), size, bytes: bytes.subarray(from, from + most) };
  },
  deletes: async () => (JSON.parse(beside.settings) as { deleteOldToolCalls?: unknown }).deleteOldToolCalls === true,
});
