/**
 * Why conversations stay on their computer, in the order in which the person reads it. `elsewhere`: their area does not come to this
 * archive. `claimed`: two cards name their folder. `unsure`: a card there may name it, and nobody can tell.
 * `gone`: every card can be read, and the folder is no longer there. `no-area`: no card names it. `moved`: nobody can tell in which area they were said. `no-folder`: they tell none. `for-good`: the person left them there.
 */
export const REASONS = ['elsewhere', 'claimed', 'unsure', 'gone', 'no-area', 'moved', 'no-folder', 'for-good'] as const;
/** So many conversations stay for this reason. Neither an area nor a folder is named, for they may be another's. */
export type Staying = { why: typeof REASONS[number]; conversations: number };
