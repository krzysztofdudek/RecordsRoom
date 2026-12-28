import { isUtf8 } from 'node:buffer';
import { createServer as httpServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { createServer, type AddressInfo, type Socket } from 'node:net';
import type { Duplex } from 'node:stream';
import { createSecureContext, TLSSocket } from 'node:tls';
import type { Log } from '../../both/faults/offers.ts';
import type { Address } from '../../both/line/offers.ts';
import type { Calls, OpenLine } from './calls.ts';

/** The public half of the key that this end proved, whatever else its certificate says. */
function keyOf(socket: TLSSocket) {
  try {
    return socket.getPeerX509Certificate()?.publicKey.export({ type: 'spki', format: 'der' }).toString('base64');
  } catch {
    // A certificate that Node cannot read shows no key we know.
    return 'none we know';
  }
}

/** The whole of a message, which is '' when it is no text. */
async function textOf(message: IncomingMessage, length: number) {
  const bytes = Buffer.allocUnsafeSlow(length);
  let at = 0;
  try {
    for await (const part of message) at += part.copy(bytes, at);
  } catch {
    // The line broke, or was ended.
    return 'cut';
  }
  return { text: isUtf8(bytes) ? bytes.toString('utf8') : '' };
}

/** Each computer makes its own certificate, so TLS cannot vouch for one. The key it proved says which computer calls, and nothing in the message does. */
export function computersDoor(calls: Calls, keys: { key: string; cert: string }, log: Log) {
  const lines = new WeakMap<Duplex, OpenLine>();
  /** The last answer of a line is written by hand, for Node would write it another way for some questions, and add the time. */
  const endWith = (line: Duplex, said: object) => {
    const text = JSON.stringify(said);
    if (line.writable) line.end(`HTTP/1.1 200 OK\r\nconnection: close\r\ncontent-length: ${Buffer.byteLength(text)}\r\n\r\n${text}`, () => line.destroy());
  };
  const heard = async (question: IncomingMessage, answer: ServerResponse) => {
    const length = Number(question.headers['content-length'] ?? 0);
    const reply = await lines.get(question.socket)?.message(question.url ?? '', length, () => textOf(question, length));
    if (reply?.last) endWith(question.socket, reply.said);
    else if (reply) answer.end(JSON.stringify(reply.said));
  };
  /** What is no message in the eyes of Node, which would answer it by itself. */
  const none = async (line: Duplex) => {
    const reply = await lines.get(line)?.message('', 0, async () => 'cut');
    if (reply) endWith(line, reply.said);
  };
  // The deadlines and the most of everything stand in calls.ts.
  const http = httpServer({ requireHostHeader: false, keepAliveTimeout: 0, requestTimeout: 0, headersTimeout: 0 }, heard)
    .on('checkContinue', heard)
    .on('checkExpectation', heard)
    .on('connect', (_question, line) => none(line))
    .on('clientError', (_error, line) => none(line));
  const secureContext = createSecureContext({ ...keys, minVersion: 'TLSv1.3' });
  // From the first moment on, and not from the handshake: which line is older is known then, and half a handshake counts.
  const answers = (socket: Socket, from?: string) => {
    const line = calls.open(() => socket.destroy(), from);
    socket.once('close', line.closed);
    const secured = new TLSSocket(socket, { isServer: true, secureContext, requestCert: true, rejectUnauthorized: false });
    lines.set(secured, line);
    secured.on('error', () => socket.destroy());
    secured.once('secure', () => {
      line.shows(keyOf(secured));
      http.emit('connection', secured);
    });
  };
  /** Without `gone` it is the door for this computer alone, and a store that cannot listen there ends. */
  return ({ host, port }: Address, gone?: () => void) => {
    const server = createServer({ allowHalfOpen: true, noDelay: true }, (socket) => answers(socket, gone && (socket.remoteAddress ?? 'gone already')));
    if (gone) server.once('error', gone);
    server.listen(port, host, () => log.say('started', (server.address() as AddressInfo).port));
  };
}
