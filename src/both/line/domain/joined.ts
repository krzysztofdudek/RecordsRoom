/** Where a store answers. */
export type Address = { host: string; port: number };
/** The store to which a computer belongs. `on` is the name of its computer. */
export type Joined = Address & { on: string; certificate: string };

/** The port of every store that nobody gave another one. */
const PORT = 7373;
/** An address as somebody types it, `harbor.example`, `192.0.2.7:7400` or `[2001:db8::7]`, or nothing when it is none. */
export function addressIn(text: string): Address | undefined {
  const [, long, short, port = `${PORT}`] = /^(?:\[([\da-f:.]+)\]|([^\s:/[\]]+))(?::(\d{1,5}))?$/i.exec(text.trim()) ?? [];
  const host = long ?? short;
  return host && Number(port) > 0 && Number(port) < 65_536 ? { host, port: Number(port) } : undefined;
}
export const addressAs = ({ host, port }: Address) => `${host.includes(':') ? `[${host}]` : host}${port === PORT ? '' : `:${port}`}`;

/** So it stands in one file with the certificate, for half of a change would send a computer to a store whose key it does not know. */
export const joinedAs = ({ on, certificate, ...address }: Joined) => `${addressAs(address)} ${on}\n${certificate}`;

/** What that file says. Without a first line of ours the store is on this computer. */
export function joinedIn(text: string): Joined | { certificate: string } {
  const [, at = '', on, certificate] = /^(\S+) (.+)\n(-----BEGIN [^]*)$/.exec(text) ?? [];
  const address = addressIn(at);
  return address && on && certificate ? { ...address, on, certificate } : { certificate: text };
}
