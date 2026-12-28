// Stands in for `llama-server`: started as that one is, it answers at the socket file that it is given.
//   node test/driver/model-server.ts -m <file> --embedding --host <socket> …
// Texts with the same words are alike. A batch with a text of more than 1,024 letters it refuses. It ends over `breaks`, and over `stands still` it never answers.
import { createHash } from 'node:crypto';
import { appendFileSync } from 'node:fs';
import { createServer } from 'node:http';

const [, , ...given] = process.argv;
const socket = given[given.indexOf('--host') + 1]!;
appendFileSync(`${socket}.started`, `${JSON.stringify({ given, pid: process.pid })}\n`);
function numbersOf(text: string) {
  const numbers = new Array<number>(1024).fill(1e-6);
  for (const word of text.toLowerCase().match(/\p{L}+/gu) ?? []) {
    const signs = createHash('shake128', { outputLength: 128 }).update(word).digest();
    for (let n = 0; n < 1024; n++) numbers[n]! += signs[n >> 3]! >> (n & 7) & 1 ? 1 : -1;
  }
  const long = Math.hypot(...numbers);
  return numbers.map((one) => one / long);
}
createServer((ask, answer) => {
  if (ask.url === '/health') return void answer.end('{"status":"ok"}');
  let text = '';
  ask.setEncoding('utf8').on('data', (part) => { text += part; }).on('end', () => {
    const { input } = JSON.parse(text) as { input: string[] };
    appendFileSync(`${socket}.asked`, `${JSON.stringify(input.map((one) => one.length))}\n`);
    if (input.includes('breaks')) process.exit(1);
    if (input.includes('stands still')) return;
    if (input.some((one) => one.length > 1024)) answer.writeHead(500).end('{"error":{"message":"input is too large to process"}}');
    // Not in the order in which they were asked for.
    else answer.end(JSON.stringify({ data: input.map((one, index) => ({ index, embedding: numbersOf(one) })).toReversed() }));
  });
}).listen(socket);
