import type { Failure, Night, Noted } from '../domain/night.ts';

/** Puts a copy in the place of the archive. What the person ordered stays as it is, and the archive that is replaced stays beside it. */
export type WayBack = {
  /** From here on the files of this copy are laid beside the archive. What was laid before goes, and an archive that was replaced. */
  begin(night: Night): Promise<Failure | undefined>;
  /** The next files, each held against its checksum. One that is damaged in the copy is taken from the archive when it stands there as it was. */
  more(): Promise<'more' | 'done' | 'damaged' | Failure>;
  /** With the next start of the writer it stands in the place of the archive, and this is noted there. */
  ready(noted: Noted): Promise<Failure | undefined>;
  /** Whatever stands beside the archive goes. */
  drop(): Promise<void>;
};
