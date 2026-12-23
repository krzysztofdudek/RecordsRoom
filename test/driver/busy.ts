// Somebody else who has a file of the records to himself for a moment, again and again, as whoever opens or closes it does.
import { DatabaseSync } from 'node:sqlite';

const still = (ms: number) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
for (;;) {
  const file = new DatabaseSync(process.argv[2]!);
  try {
    file.exec('pragma locking_mode = exclusive; begin exclusive');
    process.stdout.write('.\n');
    still(100);
    file.exec('commit');
  } catch {
    // The writer has it. Only the writer is looked at.
  }
  file.close();
  still(30);
}
