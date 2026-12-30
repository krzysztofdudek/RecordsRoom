/** Networks that nobody reaches from the internet: this computer, those of a home or an office, a private one over the internet, and one without a router. */
const PRIVATE = [/^127\./, /^10\./, /^172\.(1[6-9]|2\d|3[01])\./, /^192\.168\./, /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./, /^169\.254\./];
const NUMBERS = /^\d+\.\d+\.\d+\.\d+$/;
const isPrivate = (host: string) => host === 'localhost' || host === '[::1]' || host.endsWith('.ts.net') || NUMBERS.test(host) && PRIVATE.some((one) => one.test(host));

/** Where an Ollama is, as the archive keeps it: no more than the name or number and the port. `none`: it is no such address. `open`: without TLS texts would go through a network where others may read them. */
export function ollamaAt(typed: string): { address: string } | 'none' | 'open' {
  const url = URL.parse(typed);
  if (!url || !['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.pathname !== '/' || url.search || url.hash) return 'none';
  return url.protocol === 'https:' || isPrivate(url.hostname) ? { address: url.origin } : 'open';
}
/** Whether the way there has no TLS and leaves this computer. */
export const isBare = (address: string) => /^http:\/\/(?!127\.|localhost(:|$)|\[::1\])/.test(address);
/** A name as Ollama gives them, such as `bge-m3` or `bge-m3:latest`. */
export const isModel = (typed: string) => /^[\w.:/-]{1,200}$/.test(typed);
