/** Three things grow a taker beyond the 160 MB that it may take: Node lets three times 16 MB of dead texts lie, lets its memory grow fourfold before it tidies up, and on Linux the system keeps what each thread gave back. */
const TAKER = { args: ['--max-semi-space-size=1', '--max-old-space-size=192'], env: { MALLOC_ARENA_MAX: '1' } };

/** Started without them, a program starts anew in the same process, for Node reads them only at its start. So whoever starts it need not know them. */
export function withinLimits({ args, env } = TAKER) {
  const missing = args.filter((one) => !process.execArgv.includes(one));
  if (!missing.length && Object.entries(env).every(([name, is]) => process.env[name] === is)) return;
  process.execve?.(process.execPath, [process.execPath, ...missing, ...process.execArgv, ...process.argv.slice(1)], { ...process.env, ...env });
}
