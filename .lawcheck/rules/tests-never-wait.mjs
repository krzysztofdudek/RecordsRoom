// The runner holds the one deadline: it cuts whatever hangs. What nobody announces is looked for in test/driver/.
import { timeIn } from './lib/time.mjs';
import { child, textIn, walk } from './lib/tree.mjs';

const CALLS = /(^|\.)(sleep|usleep|delay|waitForTimeout|AbortSignal\.timeout)$|^(t|context|ctx)\.waitFor$/;
/** These wait for time only when a number says how long: `900`, `9 * 100`, `LONG`, `pauseMs`. */
const FOR_A_NUMBER = /(^|\.)(wait|pause|rest|nap)$/;
const isNumber = (node, said) => ['number', 'binary_expression'].includes(node?.type) || /^[A-Z][A-Z\d_]*$|(ms|seconds)$/i.test(node?.type === 'identifier' ? said.replace(/^[a-z]+$/, '') : '');
const SHELL = /(^|[;&|'"]\s*)sleep\s+([\d.$]|$)/;
/** Text that runs elsewhere, such as in the page of a browser. */
const ELSEWHERE = /\b(setTimeout|setInterval|sleep)\s*\(/;

export async function check({ files: [file] }) {
  const { root } = await file.tree();
  const text = textIn(file);
  const out = new Map((await timeIn(file)).filter(({ kind }) => kind !== 'chance').map(({ line, what }) => [line, what]));
  for (const { node } of walk(root)) {
    if (node.type === 'string_fragment' && (SHELL.test(text(node)) || ELSEWHERE.test(text(node)))) out.set(node.line, `the text "${text(node).slice(0, 40)}"`);
    if (node.type !== 'call_expression') continue;
    const called = text(child(node, 'function'));
    const first = child(node, 'arguments')?.children.find((one) => one.named);
    if (CALLS.test(called) || (FOR_A_NUMBER.test(called) && isNumber(first, text(first)))) out.set(node.line, called);
    if (/exec|spawn/i.test(called) && /^['"`](\S*\/)?u?sleep['"`]$/.test(text(first))) out.set(node.line, `${called} of sleep`);
  }
  return [...out].map(([line, what]) => ({ line, message: `${what}: a test waits for time or reads the clock; wait for an event, move the world's clock, or hold the operation and release it` }));
}
