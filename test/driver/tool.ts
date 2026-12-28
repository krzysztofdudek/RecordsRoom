// A program that hands something over, as another one on the computer would: a question on a line, an answer on a line.
//   node test/driver/tool.ts <a file with what it has>
// It reads the file anew at each question, and notes in files beside it what it was asked, with what it was started and what its environment was.
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';

const [, , path = ''] = process.argv;
writeFileSync(`${path}.given`, JSON.stringify(process.env));
appendFileSync(`${path}.started`, `${JSON.stringify(process.argv.slice(2))}\n`);
createInterface({ input: process.stdin }).on('line', (line) => {
  const { series, items, files, says, raw } = JSON.parse(readFileSync(path, 'utf8'));
  const ask = JSON.parse(line);
  appendFileSync(`${path}.asked`, `${line}\n`);
  if (raw !== undefined) return void process.stdout.write(raw);
  if (says === 'broken') process.exit(1);
  const answer = () => {
    if (ask.call === 'kept') return {};
    if (ask.call === 'file') {
      const all = Buffer.from(files[`${ask.id} ${ask.name}`] ?? '');
      return { bytes: all.subarray(ask.after, ask.after + 4).toString('base64'), size: all.length };
    }
    const some = items.filter(({ at }: { at: number }) => at > ask.after).slice(0, ask.most);
    return { series, items: some, up_to: some.at(-1)?.at ?? ask.after };
  };
  process.stdout.write(`${JSON.stringify(says ?? answer())}\n`);
});
