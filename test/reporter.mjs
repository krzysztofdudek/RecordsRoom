// Tells test/run.mjs, one JSON line for each, how each test ended and what processor time it all took. All of it goes out
// once, at the end and after a line end, so that nothing a test does to stdout can take one line and leave the others.
// A failure that says the words of PLANTED_BY is told at once, on the fourth pipe, to test/planted.mjs. Node hands the
// events below to a reporter only when the tests stand still for a moment, so this listens where a test fails.
import { subscribe } from 'node:diagnostics_channel';
import { writeSync } from 'node:fs';

const wanted = process.env.PLANTED_BY;
if (wanted) subscribe('tracing:node.test:error', ({ name, error }) => {
  // A test that ran into its limit, or was given up unfinished, may only be slow. The whole run judges it.
  if (error?.failureType === 'testTimeoutFailure' || error?.failureType === 'cancelledByParent') return;
  // What was thrown comes as it is here, and wrapped to a reporter: its own cause is not told below, so not here either.
  const why = error?.code === 'ERR_TEST_FAILURE' ? error.cause?.stack ?? error.message : error?.stack ?? error?.message ?? error;
  if (`FAILED ${name}\n  ${typeof why === 'string' ? why : ''}`.includes(wanted)) writeSync(3, 'caught\n');
});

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
