import { mayBring, type CardFiles, type Cards } from '../../both/areas/offers.ts';
import type { WriterLine } from '../../both/line/offers.ts';

/** The writer reads the cards for each line, and tells the store what they say before it answers. */
export const makeWriter = ({ cards, tell }: { cards: CardFiles; tell(said: Cards): void }) => async (line: WriterLine) => {
  const read = await cards.read();
  tell(read);
  if (line.do === 'look') return 'told';
  return mayBring(read.cards, line.computer, line.thing.area, line.thing.source) ? 'allowed' : 'not-allowed';
};
