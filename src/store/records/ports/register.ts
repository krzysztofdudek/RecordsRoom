/** Which things stand in an area, and the highest number that each file of its records had when they were noted. It is complete up to the highest of these. */
export type Register = {
  has(area: string, sum: string): Promise<boolean>;
  /** All of them or none. */
  add(area: string, things: { sum: string; number: number; file: string }[]): Promise<void>;
  files(area: string): Promise<Record<string, number>>;
  clear(area: string): Promise<void>;
};
