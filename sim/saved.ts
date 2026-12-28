/** What JSON does not know, each under a name of its own. The bytes that a world keeps are all text. */
function plain(this: Record<string, unknown>, key: string, value: unknown) {
  const one = this[key];
  if (one instanceof Map) return { 'a map': [...one] };
  if (one instanceof Set) return { 'a set': [...one] };
  return one instanceof Uint8Array ? { bytes: Buffer.from(one).toString() } : value;
}
const alive = (_: string, value: unknown) => {
  const [[kind, all] = [], ...more] = Object.entries(Object(value) as object);
  if (more.length) return value;
  if (kind === 'a map') return new Map(all as [unknown, unknown][]);
  if (kind === 'a set') return new Set(all as unknown[]);
  return kind === 'bytes' ? Uint8Array.from(Buffer.from(all as string)) : value;
};
/** A world, or whatever goes with it, as text and back. */
export const asText = (world: unknown) => JSON.stringify(world, plain);
export const fromText = <T>(text: string) => JSON.parse(text, alive) as T;
