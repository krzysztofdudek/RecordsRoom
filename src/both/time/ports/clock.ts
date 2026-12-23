/** `now` is the moment, in UTC, as `2026-12-15T08:30:00.000Z`, and somebody may set it anywhere. `later` calls once, when `ms` have passed, whatever `now` says, and what it returns takes the call back. */
export type Clock = { now(): string; later(ms: number, run: () => void): () => void };
