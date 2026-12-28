import type { FilePart, Thing } from '../domain/lines.ts';
import type { Brought, Order, Question, Said, Trouble, Named } from '../domain/messages.ts';

/** `away`: no answer came, so nobody knows whether the message arrived. `stranger`: somebody answered with another key than the store's, and heard nothing. */
export type Heard = Said | { said: 'away' | 'stranger' };
/**
 * The store, as another computer sees it. One message at a time goes out, over one line that is kept. After `away` the next
 * one opens a new line, and what is still under way on the old one is no longer taken.
 */
export type StoreLine = {
  /** `life` is the one of the archive for which `areas` counts, and `marks` are those that came with things of an older archive. Opens each line: `bring` and `file` are answered with `beat-first` until it was heard. */
  beat(now: string, trouble?: Trouble, areas?: Brought[], life?: string, marks?: string[], collections?: Named[]): Promise<Heard>;
  bring(things: Thing[]): Promise<Heard>;
  file(part: FilePart): Promise<Heard>;
  /** Needs no beat before it. */
  ask(question: Question): Promise<Heard>;
  /** The same for a word of the person. */
  order(order: Order): Promise<Heard>;
};
