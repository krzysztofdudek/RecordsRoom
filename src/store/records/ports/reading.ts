import type { MayRead } from '../../../both/areas/offers.ts';
import type { Numbered, Piece } from '../domain/piece.ts';
import type { Kept } from './register.ts';

/** What a reader sees of the records and of the register, of what came from its own source and of what an older archive handed over. A file of the latter has `older/` in front of its name. It changes nothing there, and gives nothing without a leave, and then only of the area that the leave is for. */
export type Reading = {
  /** The highest number that was noted for each file. `unknown`: something lies in the records, and the register is gone or still being made. Where that is so of an older archive alone, each of its files goes on to `Infinity`, for it refuses nothing to the area itself. */
  files(leave: MayRead): Promise<Record<string, number> | 'unknown'>;
  /** The files that lie in the records or hold noted pieces, and that cannot be read and are not among `files`. After a loss the register knows how far the others are, and not these. */
  unread(leave: MayRead): Promise<string[]>;
  /** The first piece of that file behind this number. */
  next(leave: MayRead, file: string, number: number): Promise<{ number: number; came: string } | undefined>;
  /** When the last piece before this number came. */
  cameBefore(leave: MayRead, number: number): Promise<string | undefined>;
  /** When the last piece of that computer came. */
  cameFrom(leave: MayRead, computer: string): Promise<string | undefined>;
  kept(leave: MayRead, numbers: number[]): Promise<Omit<Kept, 'computer'>[]>;
  /** The last piece that this key opens, or that this name of another tool stands for. `whole`: it is the key of a conversation, and this the last piece of it. */
  opened(leave: MayRead, key: string): Promise<{ number: number; whole: boolean } | undefined>;
  /** Pieces as they came, and by its number alone one that cannot be read. */
  pieces(leave: MayRead, of: Pick<Kept, 'number' | 'file'>[]): Promise<(Numbered | { number: number; damaged: true })[]>;
  /** So many bytes at most of a file that a piece names, from there on. `file` is that of the records in which the piece lies. Nothing for one that is not there. */
  bytes(leave: MayRead, file: string, sum: string, from: number, most: number): Promise<Uint8Array | undefined>;
  /** How large the smaller form of a file is that a piece names, when only that stands. Nothing of one that is kept apart. */
  smaller(leave: MayRead, file: string, sum: string): Promise<number | undefined>;
  /** Whether the last of these conversations that this computer brought goes on in another area. In which one it does not say, and of what another computer brought it says nothing: else a name would tell what lies in another area. */
  isElsewhere(leave: MayRead, computer: string, all: Pick<Piece, 'source' | 'place'>[]): Promise<boolean>;
};
