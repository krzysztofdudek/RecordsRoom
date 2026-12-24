// Somebody else who has a file of the records to himself, as whoever opens or closes it does, until the next writer has come to it.
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, readlinkSync, realpathSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

const still = (ms: number) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
const [, , path = ''] = process.argv;
const tests = process.ppid;
const file = new DatabaseSync(path);
file.exec('pragma locking_mode = exclusive; begin exclusive');
process.stdout.write('.\n');

const real = realpathSync(path);
const has = (pid: string) => {
  try {
    return readdirSync(`/proc/${pid}/fd`).some((one) => readlinkSync(`/proc/${pid}/fd/${one}`) === real);
  } catch {
    // It has ended, or closed the file, while it was looked at.
    return false;
  }
};
/** Whether another program of the tests has the file open. */
const isOpen = () => existsSync('/proc/self/fd')
  ? readFileSync(`/proc/${tests}/task/${tests}/children`, 'utf8').trim().split(' ').some((pid) => pid !== `${process.pid}` && has(pid))
  : spawnSync('/usr/sbin/lsof', ['-t', '--', real], { encoding: 'utf8' }).stdout.trim().split('\n').some((pid) => pid !== `${process.pid}`);
// When the tests are killed, this has another parent.
while (process.ppid === tests && !isOpen()) still(5);
// It has opened the file, and is refused for so long before it may go on.
still(100);
file.exec('commit');
file.close();
