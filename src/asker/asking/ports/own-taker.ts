import type { Heard } from '../../../both/line/offers.ts';

/** `area`: in which the conversation with these names goes on, when the taker can tell. `mayRead`: whether the store lets this computer read that area, once it said so. `refused`: what it said in place of that. `isNew`: it has just started and cannot tell yet. `away`: since when the store has not answered it. */
export type Whose = { area?: string; mayRead?: boolean; refused?: Heard; isNew?: true; away?: string };
/** The taker of this computer. `away`: none answers. */
export type OwnTaker = { whoseIs(names: string[]): Promise<Whose | 'away'> };
