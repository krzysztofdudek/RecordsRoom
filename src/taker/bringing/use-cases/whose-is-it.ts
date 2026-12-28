import { mayBring, whose, type Cards } from '../../../both/areas/offers.ts';
import { tellsOf } from '../../../both/conversations/offers.ts';
import type { Copy } from '../domain/copy.ts';
import type { Waiting } from '../ports/waiting.ts';
import { giveUp, type Shelf } from './make-room.ts';
import { linesOf } from './read-lines.ts';

/** The cards of this moment. `stand`: they were the same at two looks in a row, a minute apart, and nothing else stood so since. `namesOf` gives the names of a folder on this computer. */
export type Seen = { cards: Cards; stand: boolean; namesOf(folder: string): Promise<string[]> };

/**
 * Whose a conversation is: the area that the store named, else the one that its folder tells. Else why it goes nowhere.
 * `nobody`: no card has this computer bring it. `not yet`: the cards have not stood for a minute. A card that somebody
 * replaces is gone for a moment, and by the others alone what is its own would be another area's. `moved`: it holds what was
 * said while a thread went from one project to another, and these are not of the same area.
 */
export async function areaFor(seen: Seen, here: string, shelf: Shelf, { conversation, source, between }: Pick<Copy, 'conversation' | 'source' | 'between'>): Promise<{ area: string } | 'nobody' | 'unsure' | 'no folder' | 'not yet' | 'moved'> {
  if (between) {
    const [from, to] = [await areaFor(seen, here, shelf, { conversation: between.from, source }), await areaFor(seen, here, shelf, { conversation: between.to, source })];
    if (from === 'not yet' || to === 'not yet') return 'not yet';
    return typeof from !== 'string' && typeof to !== 'string' && from.area === to.area ? to : 'moved';
  }
  const { cards, stand, namesOf } = seen;
  const { folder, area } = shelf.conversations.get(conversation) ?? {};
  const may = (one: string) => mayBring(cards.cards, here, one, source);
  if (area !== undefined && may(area)) return { area };
  if (!stand) return 'not yet';
  if (area !== undefined) return 'nobody';
  const said = whose(cards, here, folder === undefined ? undefined : await namesOf(folder));
  if (typeof said !== 'string') return may(said.area) ? said : 'nobody';
  return folder === undefined ? 'no folder' : said;
}

/**
 * Finds the folder in which each conversation of Claude Code began: the first one that a line of it names. An agent that it sent out may
 * stand elsewhere, and goes with its conversation, so its own folder counts only when there is no file of the conversation.
 * `looked` is how far each copy was looked through while the taker runs.
 */
export async function findFolders(waiting: Waiting, shelf: Shelf, looked: Map<number, number>) {
  const { copies, conversations } = shelf;
  const known = new Set([...copies.values()].map(({ place }) => place));
  const find = async (copy: Copy) => {
    for await (const lines of linesOf(waiting, copy, Math.max(copy.kept, looked.get(copy.number) ?? 0))) {
      if (lines === 'damaged') {
        await giveUp(waiting, shelf, copy);
        return undefined;
      }
      for (const { text = '', next } of lines) {
        const { folder } = tellsOf(copy.source, text);
        if (folder !== undefined) return folder;
        looked.set(copy.number, next);
      }
    }
    return undefined;
  };
  for (const copy of [...copies.values()]) {
    const { conversation, place, damaged, source } = copy;
    if (source !== 'claude-code' || damaged || conversations.get(conversation)?.folder !== undefined || place !== conversation && known.has(conversation)) continue;
    const folder = await find(copy);
    if (folder === undefined) continue;
    const about = { ...conversations.get(conversation), folder };
    if (await waiting.knows(conversation, about) === 'full') return;
    conversations.set(conversation, about);
  }
}
