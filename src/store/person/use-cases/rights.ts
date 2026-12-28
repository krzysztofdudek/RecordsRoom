import { bothOf, counting, type Card, type Cards, type Right } from '../../../both/areas/offers.ts';
import type { Orders } from '../ports/orders.ts';

const MINUTE = 60_000;

/** The store's own copy of what the cards allow. An agent can write a card, so what one newly gives waits here for the person. */
export function rightsIn({ orders, now }: { orders: Orders; now(): string }) {
  /** Since when an area has no card. One that somebody replaces is gone for a moment, and its rights are not. */
  const gone = new Map<string, number>();
  const isGone = ({ cards, unread }: Cards, area: string) => {
    // A card that cannot be read may be that of any area.
    if (unread.length || cards.some(({ name }) => name === area)) {
      gone.delete(area);
      return false;
    }
    const at = Date.parse(now());
    const since = gone.get(area) ?? at;
    gone.set(area, since);
    return at - since > MINUTE;
  };
  const count = async (read: Cards): Promise<{ cards: Card[]; waits: Right[] }> => {
    const before = await orders.rights();
    const { cards, waits, kept } = counting(read.cards, before);
    const left = kept.filter(({ area }) => !isGone(read, area));
    if (left.length !== before?.length) await orders.keepRights(left);
    return { cards, waits };
  };
  return {
    /** The cards as they count now, and what waits. */
    count,
    /** The person says yes to these, as they saw them. What the cards no longer give is not among those that come back. */
    allow: async (read: Cards, shown: Right[]) => {
      const now = bothOf((await count(read)).waits, shown);
      await orders.keepRights([...await orders.rights() ?? [], ...now]);
      return now;
    },
  };
}
