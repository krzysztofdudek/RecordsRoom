import { spawnSync } from 'node:child_process';

/** What ends the installer, in words for whoever typed it. */
export class Stop extends Error {
  code: number;
  constructor(message: string, code = 1) {
    super(message);
    this.code = code;
  }
}

const env: NodeJS.ProcessEnv = { XDG_RUNTIME_DIR: `/run/user/${process.getuid?.()}`, ...process.env };
export function run(program: string, ...args: string[]) {
  const { status, stdout, stderr } = spawnSync(program, args, { env, encoding: 'utf8' });
  return { ok: status === 0, status, said: `${stdout ?? ''}`.trim(), wrong: `${stderr ?? ''}`.trim() };
}
export function must(program: string, ...args: string[]) {
  const { ok, wrong } = run(program, ...args);
  if (!ok) throw new Stop(`This did not work: ${program} ${args.join(' ')}\n${wrong}`);
}
