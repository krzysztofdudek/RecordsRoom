/** The model that turns texts into numbers. Only the program that keeps the archive speaks with it, and no text goes to another computer. */
export type MeaningModel = {
  /** The numbers of each text, in their order, and nothing for one that it cannot take. `question`: somebody waits for it, so it goes before the `counting`. `away`: it does not answer, or this computer has no memory left for it. */
  numbersOf(texts: string[], what: 'question' | 'counting'): Promise<(Float32Array | undefined)[] | 'away'>;
  /** Whether its file is here. */
  isHere(): boolean;
  /** Brings the file from this path, or without one from where it is published. Only the one that this release needs is kept. `another`: it is not that one. `none`: there is no such file. */
  bring(path?: string): Promise<'here' | 'another' | 'none' | 'away' | 'full'>;
  /** Its programs end, and their memory is free. */
  end(): void;
};
