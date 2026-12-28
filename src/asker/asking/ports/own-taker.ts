import type { Proposed, Proposing, WaitingThere } from '../../../both/answers/offers.ts';
import type { CollectionsAsked, Heard, Settled, Settles, WhatWaits } from '../../../both/line/offers.ts';

/** `area`: in which the conversation with these names goes on, when the taker can tell. `mayRead`: whether the store lets this computer read that area, once it said so. `refused`: what it said in place of that. `isNew`: it has just started and cannot tell yet. `isUnread`: it cannot, because T3 cannot be read. `away`: since when the store has not answered it. `isHelper`: the thread of this conversation works for another one. */
export type Whose = { area?: string; mayRead?: boolean; refused?: Heard; isNew?: true; isUnread?: true; away?: string; isHelper?: true };
/** The taker of this computer. `away`: none answers. */
export type OwnTaker = {
  whoseIs(names: string[]): Promise<Whose | 'away'>;
  /** What waits there because nobody knows whose it is, with the first words of each. For the person alone. */
  whatWaits(): Promise<WhatWaits | 'away'>;
  /** Notes what the person says of these, all of it or nothing. */
  settle(settles: Settles): Promise<Settled | 'away'>;
  /** What waits in the older archive here for an area. Only `isWhole` has folders, titles and computers, and that is for the person alone. `isNew`: it has just started and cannot tell yet. */
  waits(isWhole: boolean): Promise<WaitingThere | { isNew: true } | 'away'>;
  /** Takes the place of the proposal before, or changes nothing. */
  proposes(lines: Proposing[]): Promise<Proposed | { isNew: true } | 'away'>;
  /** Looks at the collections of this computer, or changes one. It reads a folder before it answers. */
  collections(asked: CollectionsAsked): Promise<{ came: 'done' | 'not-done'; lines: string[] } | 'away'>;
};
