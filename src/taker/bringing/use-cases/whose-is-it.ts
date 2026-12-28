import { mayBring, whose, type Cards, type Found } from '../../../both/areas/offers.ts';
import { tellsOf } from '../../../both/conversations/offers.ts';
import type { Copy } from '../domain/copy.ts';
import type { Waiting } from '../ports/waiting.ts';
import { giveUp, type Shelf } from './make-room.ts';
import { linesOf } from './read-lines.ts';

/** The cards of this moment. `stand`: they were the same at two looks in a row, a minute apart, and nothing else stood so since. `namesOf` gives the names of a folder on this computer, and `repositoryOf` what Git says of the last of them. */
export type Seen = { cards: Cards; stand: boolean; namesOf(folder: string): Promise<string[]>; repositoryOf(folder: string): Promise<Found> };
/** Whether the store lets this computer bring a thing of this kind into this area. */
export type IsTaken = (area: string, source: string) => boolean;

/** Whose a thing of this kind is that was said in this folder. `not here`: its card does not have this computer bring it. */
async function byFolder({ cards, namesOf, repositoryOf }: Seen, here: string, source: string, folder: string | undefined) {
  const names = folder === undefined ? undefined : await namesOf(folder);
  const said = whose(cards, here, names, names && await repositoryOf(names.at(-1)!));
  return typeof said === 'string' || mayBring(cards.cards, here, said.area, source) ? said : 'not here';
}

/**
 * Whose a conversation is: the area that the store named, else the one that its folder tells. Else why it goes nowhere.
 * `nobody`: no card names it. `two cards`: more than one does. `not here`: its card does not have this computer bring it.
 * `not yet`: the cards have not stood for a minute. A card that somebody replaces is gone for a moment, and by the others
 * alone what is its own would be another area's. `moved`: nobody can tell in which project it was said, and these are not
 * all of the same area.
 */
export async function areaFor(seen: Seen, here: string, shelf: Shelf, { conversation, source, between }: Pick<Copy, 'conversation' | 'source' | 'between'>): Promise<{ area: string } | 'nobody' | 'two cards' | 'not here' | 'unsure' | 'no folder' | 'not yet' | 'moved'> {
  const { cards, stand } = seen;
  if (between) {
    const [from, to] = [await areaFor(seen, here, shelf, { conversation: between.from, source }), await areaFor(seen, here, shelf, { conversation: between.to, source })];
    if (from === 'not yet' || to === 'not yet') return 'not yet';
    if (typeof from === 'string' || typeof to === 'string' || from.area !== to.area) return 'moved';
    for (const folder of between.among ?? []) {
      const one = await byFolder(seen, here, source, folder || undefined);
      if (typeof one === 'string' || one.area !== to.area) return stand ? 'moved' : 'not yet';
    }
    return to;
  }
  const { folder, area } = shelf.conversations.get(conversation) ?? {};
  if (area !== undefined && mayBring(cards.cards, here, area, source)) return { area };
  if (!stand) return 'not yet';
  if (area !== undefined) return 'not here';
  const said = await byFolder(seen, here, source, folder);
  return typeof said === 'string' && folder === undefined ? 'no folder' : said;
}

/**
 * The areas between which the words of this copy may have been said, the one in which the thread goes on first. The store takes
 * them in one of these when it has them already. None when they may belong to one that it does not let this computer bring into.
 */
export async function eitherOf(seen: Seen, here: string, shelf: Shelf, { source, between }: Pick<Copy, 'source' | 'between'>, isTaken: IsTaken) {
  if (!between) return [];
  const all = [];
  for (const conversation of [between.to, between.from]) all.push(await areaFor(seen, here, shelf, { conversation, source }));
  for (const folder of between.among ?? []) all.push(await byFolder(seen, here, source, folder || undefined));
  const areas = all.flatMap((one) => typeof one === 'string' || !isTaken(one.area, source) ? [] : [one.area]);
  return areas.length === all.length ? areas : [];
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
