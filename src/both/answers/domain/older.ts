import type { Outside } from './answer.ts';

/** By its id, the area of each thing, or null for one that stays behind in the older archive. */
export type Areas = Record<string, string | null>;
/** Something in an older archive of which nobody knows whose it is. All that wait of one kind, one folder and one program have the same `group`. `stays`: the person left it behind. `to`: the area that an agent proposed for it, or null when it proposed to leave it behind. `title` is the path of a file and the beginning of a reason, too. Without words it has no folder, no title and no computer. */
export type Nobodys = { id: Outside; kind: string; program?: Outside; said?: string; group?: number; stays?: true; to?: string | null; folder?: Outside; title?: Outside; computer?: Outside };
/** `called`: the older archives on this computer. `proposed`: what an agent proposed last, as far as the person has not said it. */
export type WaitingThere = { called: string[]; things: Nobodys[]; proposed?: { at: string; areas: Areas } };
/** One line of a proposal, by its number in the file. */
export type Proposing = { line: number; area: string | null } & ({ group: number } | { id: string });
/** Why a line cannot be taken. `form`: it does not say one group or id with an area or `leave`. `shared`: two things of different kinds have that id. `area`: no card has this computer bring there what an older archive has. */
export type NotProposed = { line: number; why: 'form' | 'group' | 'id' | 'twice' | 'shared' | 'area'; what?: string };
/** `proposed`: of so many of all things each area gets some, and some stay behind. */
export type Proposed = { proposed: { areas: Record<string, number>; stay: number; of: number } } | { not: NotProposed };
