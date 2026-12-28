/** `area`: in which the conversation with these names goes on, when the taker can tell. `isNew`: it has just started and cannot tell yet. `away`: since when the store has not answered it. */
export type Whose = { area?: string; isNew?: true; away?: string };
/** The taker of this computer. `away`: none answers. */
export type OwnTaker = { whoseIs(names: string[]): Promise<Whose | 'away'> };
