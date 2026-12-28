/** Who types `records`: `conversations` are the names of the one conversation in which an agent does. `an agent`: one does, and its program does not say in which. `nobody's`: a terminal in which no agent's program runs. */
export type Caller = { who(): Promise<{ conversations: { source: string; place: string }[] } | 'an agent' | "nobody's"> };
