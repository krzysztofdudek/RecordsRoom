// Makes one picture smaller, or reads the new one back. The writer starts it, with what it may read and write already open,
// and reads of it only how it ended.
import { work } from '../records/adapters/smaller/worker.ts';

// Node would print the words of what broke, and other accounts may read the log.
process.on('uncaughtException', () => process.exit(1));
process.exitCode = await work(process.argv.slice(2));
