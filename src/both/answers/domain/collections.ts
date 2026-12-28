/** What is said of the collections of a computer. */
export type Collections =
  | { said: 'added'; name: string; area: string }
  | { said: 'proposals'; all: { name: string; area: string; folder: string; by: string; at: string }[] }
  | { said: 'proposed'; name: string; area: string; on: string; files: number; bytes: number; byText: number; byName: number; over: string[]; keys: string[]; elsewhere: number }
  | { said: 'how many'; files: number; bytes: number }
  | { said: 'listed'; all: { name: string; area: string; folder: string; by: string; at: string; files: number; rests?: true; proposed?: true }[] }
  | { said: 'renamed'; name: string; to: string }
  | { said: 'rests'; name: string }
  | { said: 'name taken' | 'no such collection' | 'no such proposal'; name: string }
  | { said: 'no folder' | 'folder elsewhere' | 'keys folder'; folder: string }
  | { said: 'which area'; areas: string[] }
  | { said: 'not here'; area: string }
  | { said: 'not yet' };
