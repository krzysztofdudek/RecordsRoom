// Somebody else who has a file of the records to himself, as whoever opens or closes it does, until the next writer has come to it.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const still = (ms: number) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
const [, , path = ''] = process.argv;
const file = new DatabaseSync(path);
file.exec('pragma locking_mode = exclusive; begin exclusive');
process.stdout.write('.\n');
// The writer makes its lock before it opens anything else.
while (!existsSync(join(path, '../../../../writer.sqlite'))) still(5);
still(200);
file.exec('commit');
file.close();
