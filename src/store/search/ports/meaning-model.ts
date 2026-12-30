/** The model as an Ollama on another computer has it: at this address, under this name. The person named both. */
export type There = { address: string; model: string };

/**
 * The model that turns texts into numbers. Only the program that keeps the archive speaks with it. A question goes to no other
 * computer, and a text goes only to the one that the person named, when they named one.
 */
export type MeaningModel = {
  /** The numbers of each text, in their order, and nothing for one that it cannot take. `question`: somebody waits for it, so it goes before the `counting`. `away`: it does not answer, or this computer has no memory left for it. */
  numbersOf(texts: string[], what: 'question' | 'counting'): Promise<(Float32Array | undefined)[] | 'away'>;
  /** Which bytes the model there has, by their checksum. No text goes with it. `none`: nothing there has that name. `wrong`: it replied, and the reply is of no use. `away`: no connection, or no reply in time. */
  digestAt(there: There): Promise<{ digest: string } | 'none' | 'wrong' | 'away'>;
  /** The same as `numbersOf`, by the one there. `loading`: so many ms of it went by before it began. `wrong`: also when it breaks over every text. `slow`: it had not answered after four minutes, and was given up. */
  numbersAt(there: There, texts: string[]): Promise<{ all: (Float32Array | undefined)[]; loading: number } | 'wrong' | 'away' | 'slow'>;
  /** Whether its file is here. */
  isHere(): boolean;
  /** Brings the file from this path, or without one from where it is published. Only the one that this release needs is kept. `another`: it is not that one. `none`: there is no such file. */
  bring(path?: string): Promise<'here' | 'another' | 'none' | 'away' | 'full'>;
  /** Its programs end, and their memory is free. What is asked elsewhere is given up. */
  end(): void;
};
