import { answer } from '../answering/offers.ts';

/** `area` is the one this program was started for. Whatever a question names, it answers for that one. */
export const makeReader = (ports: Parameters<typeof answer>[0], area: string) => (line: unknown) => answer(ports, area, line);
