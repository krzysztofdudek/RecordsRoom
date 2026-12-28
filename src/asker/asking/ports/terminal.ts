/** The window in which the person types. */
export type Terminal = {
  /** Whether somebody can type here at all. Else the input is a file or another program. */
  isThere(): boolean;
  shows(lines: string[]): void;
  /** What was typed up to Enter, which is never shown. Nothing when they left it. */
  asksHidden(prompt: string): Promise<string | undefined>;
};
