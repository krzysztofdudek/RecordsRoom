import { createPrivateKey, createPublicKey, sign, verify } from 'node:crypto';

const hex = (text: string) => Buffer.from(text, 'hex');
const size = (n: number) => n < 128 ? Buffer.of(n) : n < 256 ? Buffer.of(0x81, n) : Buffer.of(0x82, n >> 8, n & 255);
const field = (tag: number, ...parts: Buffer[]) => {
  const held = Buffer.concat(parts);
  return Buffer.concat([Buffer.of(tag), size(held.length), held]);
};
const ED25519 = field(0x30, hex('06032b6570'));
const NAME = field(0x30, field(0x31, field(0x30, hex('0603550403'), field(0x0c, Buffer.from('records-room')))));
/** From 1970 on, for a computer whose clock was lost begins there, and has to reach the store to hear that its clock is wrong. */
const ALWAYS = field(0x30, field(0x17, Buffer.from('700101000000Z')), field(0x18, Buffer.from('99991231235959Z')));

/** A private Ed25519 key out of 32 bytes that nobody can guess. */
export const keyFrom = (bytes: Uint8Array) =>
  createPrivateKey({ key: Buffer.concat([hex('302e020100300506032b657004220420'), bytes]), format: 'der', type: 'pkcs8' }).export({ type: 'pkcs8', format: 'pem' }).toString();

const publicBytes = (key: string) => createPublicKey(key).export({ type: 'spki', format: 'der' });
/** The half of a key by which others know it, as text. */
export const publicHalf = (key: string) => publicBytes(key).toString('base64');

const heldOf = (half: Buffer) => field(0x30, field(0xa0, hex('020102')), hex('020101'), ED25519, NAME, ALWAYS, NAME, half);
const certified = (half: Buffer, signature: Buffer) =>
  `-----BEGIN CERTIFICATE-----\n${field(0x30, heldOf(half), ED25519, field(0x03, hex('00'), signature)).toString('base64').replace(/.{64}(?!$)/g, '$&\n')}\n-----END CERTIFICATE-----\n`;
const signatureOf = (key: string) => sign(null, heldOf(publicBytes(key)), key);

/** The certificate that TLS asks for, made from a private Ed25519 key. It says no more than the key does, and the same key gives the same one. */
export const certificateOf = (key: string) => certified(publicBytes(key), signatureOf(key));

/** What stands in front of the 32 bytes of a public half. */
const PUBLIC = hex('302a300506032b6570032100');
/** The public half as a person carries it to another computer, with the signature of its certificate behind it. So nothing secret travels, and a sign that got lost on the way shows. */
export const shownOf = (key: string) => Buffer.concat([publicBytes(key).subarray(PUBLIC.length), signatureOf(key)]).toString('base64url');
/** The key that such a text shows, or nothing when it is not whole. */
export function shownIn(text: string): { key: string; certificate: string } | undefined {
  const bytes = Buffer.from(text, 'base64url');
  if (bytes.length !== 96 || bytes.toString('base64url') !== text) return undefined;
  const [half, signature] = [Buffer.concat([PUBLIC, bytes.subarray(0, 32)]), bytes.subarray(32)];
  if (!verify(null, heldOf(half), createPublicKey({ key: half, format: 'der', type: 'spki' }), signature)) return undefined;
  return { key: half.toString('base64'), certificate: certified(half, signature) };
}
