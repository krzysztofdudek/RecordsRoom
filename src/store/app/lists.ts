import { signOf } from '../../both/areas/offers.ts';
import type { Ordered } from '../../both/answers/offers.ts';
import type { ListsLine } from '../../both/line/offers.ts';
import { olderFloorFrom } from '../../both/room/offers.ts';
import type { Clock } from '../../both/time/offers.ts';
import { compareLists, comparedLines, isSame, notWritten, writeLists, writtenLines, type OlderLists } from '../older/offers.ts';
import type { ReadingAnew } from '../records/offers.ts';

/** What stays free beside the lists, by what the person wrote for an older archive. Beside one that is no number nothing more of that comes in, and the lists still may be written. */
export const floorBy = (text: string | undefined) => Number.isFinite(olderFloorFrom(text)) ? olderFloorFrom(text) : olderFloorFrom(undefined);

/** `floor`: so many bytes stay free on the disk with the lists. */
type Ports = { clock: Clock; reading: ReadingAnew; lists(folder: string): OlderLists; floor: number };

/** Writes the lists of what an older archive handed over. Whether somebody may ask for them, and for what is kept apart, the writer has said before. */
export const makeLists = ({ clock, reading, lists, floor }: Ports) => async ({ folder, areas, zone, ...what }: ListsLine): Promise<Ordered> => {
  const written = await writeLists({ clock, reading, lists: lists(folder) }, new Map(areas.map((name) => [signOf(name), name])), what);
  return typeof written === 'string' ? { ordered: 'lists', isWhole: false, lines: [notWritten(written, floor)] } : { ordered: 'lists', isWhole: !written.unread, lines: writtenLines(written, zone) };
};

/** Compares the lists in one folder with those of the older archive in another. `code` is 0 when nothing is wrong, 1 when something differs or cannot be read, 2 when nothing was compared, and 3 when nothing is wrong but what is kept apart was left out. */
export function compares({ lists, floor }: Pick<Ports, 'lists' | 'floor'>, ours: string, theirs: string) {
  const compared = compareLists(lists(ours), lists(theirs));
  return { code: compared.not || compared.isShort ? 2 : !isSame(compared) ? 1 : compared.isWhole ? 0 : 3, lines: comparedLines(compared, floor) };
}
