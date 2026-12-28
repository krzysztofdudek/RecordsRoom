import { createHmac } from 'node:crypto';

/** No i, l, o and 0, which are read as one another. */
const SIGNS = 'abcdefghjkmnpqrstuvwxyz123456789';
/** Ten signs, so that a million things share none. */
const LENGTH = 10;
/** What keys are made with: the sign of this archive in front of each, and what nobody else knows. */
export type Seal = { sign: string; secret: string };

/** The first two letters of the store's computer. */
export const signFor = (computer: string) => /^[a-z]{2}/.exec(computer.toLowerCase().replace(/[^a-z]/g, ''))?.[0] ?? 'rr';
export const signsOf = (bytes: Uint8Array) => Array.from(bytes.subarray(0, LENGTH), (byte) => SIGNS[byte % SIGNS.length]).join('');
/** Says nothing about what it opens. */
export const keyOf = ({ sign, secret }: Seal, ...of: string[]) => `${sign}-${signsOf(createHmac('sha256', secret).update(JSON.stringify(of)).digest())}`;
