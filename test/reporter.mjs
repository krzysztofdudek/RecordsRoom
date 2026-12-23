// Tells test/run.mjs, one JSON line for each, how each test ended and what processor time it all took. All of it goes out
// once, at the end and after a line end, so that nothing a test does to stdout can take one line and leave the others.
export default async function* (events) {
  const lines = [];
  for await (const { type, data } of events) {
    if (type === 'test:diagnostic' && data.message.startsWith('Error')) lines.push(JSON.stringify({ said: data.message }));
    if (type !== 'test:pass' && type !== 'test:fail') continue;
    const { error, type: kind } = data.details;
    lines.push(JSON.stringify({ ok: type === 'test:pass', name: data.name, file: data.file, kind, left: data.skip !== undefined || data.todo !== undefined || data.expectFailure !== undefined, why: error?.cause?.stack ?? error?.message }));
  }
  const { user, system } = process.cpuUsage();
  yield `\n${[...lines, JSON.stringify({ busy: (user + system) / 1000 })].join('\n')}\n`;
}
