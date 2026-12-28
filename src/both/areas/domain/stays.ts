/**
 * Why conversations stay on their computer, in the order in which the person reads it. `elsewhere`: their area does not come to this
 * archive. `claimed`: two cards name their folder. `unsure`: a card there may name it, and nobody can tell. `no-area`: no card does.
 * `moved`: nobody can tell in which area they were said. `no-folder`: they tell none.
 */
export const REASONS = ['elsewhere', 'claimed', 'unsure', 'no-area', 'moved', 'no-folder'] as const;
/** So many conversations stay for this reason. Neither an area nor a folder is named, for they may be another's. */
export type Staying = { why: typeof REASONS[number]; conversations: number };
