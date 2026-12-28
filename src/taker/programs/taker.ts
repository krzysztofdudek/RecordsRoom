import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { cardsIn, nameIn } from '../../both/areas/adapters/card-files/folder.ts';
import { repositoriesIn } from '../../both/areas/adapters/repositories/git-files.ts';
import { stderrLog } from '../../both/faults/adapters/log/stderr.ts';
import { withinLimits } from '../../both/limits.ts';
import { keyIn } from '../../both/line/adapters/store-line/key.ts';
import { tlsLine } from '../../both/line/adapters/store-line/tls.ts';
import { certificateOf, joinedIn } from '../../both/line/offers.ts';
import { closeOld, placesOf } from '../../both/places.ts';
import { roomAt } from '../../both/room/adapters/disk-room/statfs.ts';
import { FLOOR, olderFloorFrom } from '../../both/room/offers.ts';
import { systemChance } from '../../both/time/adapters/chance/system.ts';
import { systemClock } from '../../both/time/adapters/clock/system.ts';
import { keepLooking, makeTaker } from '../app/taker.ts';
import { askerDoor } from '../doors/asker.ts';
import { sumOf } from '../bringing/offers.ts';
import { noteIn } from '../bringing/adapters/note/file.ts';
import { waitingIn } from '../bringing/adapters/waiting/sqlite.ts';
import { collectionsIn } from '../collections/adapters/collection-list/file.ts';
import { foldersOnDisk } from '../collections/adapters/source-folders/disk.ts';
import { frontDeskAt } from '../sources/adapters/source-front-desk/command.ts';
import { sessionsIn } from '../sources/adapters/source-sessions/folder.ts';
import { t3At } from '../sources/adapters/source-t3/sqlite.ts';
import { toolsIn } from '../sources/adapters/source-tools/programs.ts';

withinLimits();
const [, , home = '', host = '127.0.0.1', port = '7373'] = process.argv;
const end = () => {
  stderrLog.say('a call failed');
  process.exit(1);
};
// Node would print the words of what broke, and other accounts may read the log.
process.on('uncaughtException', end);
closeOld(home);
const { own: folder, cards, tools, frontDesk, olderFloor: floors } = placesOf(home);
const waiting = waitingIn(folder);
const key = keyIn(folder, systemChance);
const known = `${folder}/store.pem`;
// Before the computer has joined, its own certificate stands for the store's. Nobody else has that key, so nobody hears anything.
const kept = () => existsSync(known) ? readFileSync(known, 'utf8') : certificateOf(key);
const its = kept();
const store = { host, port: Number(port), ...joinedIn(its) };
// Without a name it copies all the same. Whoever names or joins the computer starts the taker again.
const here = await nameIn(cards);
const homes = [home, realpathSync(home)];
const taker = await makeTaker({
  clock: systemClock,
  here,
  homes,
  cards: cardsIn(cards, here, home),
  repositories: repositoriesIn(homes),
  sessions: sessionsIn(`${home}/.claude/projects`, `${home}/.claude/settings.json`),
  t3: t3At(`${home}/.t3/userdata/statev2.sqlite`, `${home}/.claude/projects`),
  tools: toolsIn(tools, systemClock),
  desk: frontDeskAt(frontDesk, home, systemClock),
  waiting,
  folders: foldersOnDisk(),
  collections: collectionsIn(folder),
  note: noteIn(folder),
  room: roomAt(folder),
  line: tlsLine({ ...store, key, store: store.certificate, clock: systemClock }),
  store: sumOf(Buffer.from(store.certificate)),
  isJoined: 'on' in store,
  floor: FLOOR,
  olderFloor: () => olderFloorFrom(existsSync(floors) ? readFileSync(floors, 'utf8') : undefined),
});
askerDoor(`${folder}/taker.sock`, taker, stderrLog).on('error', end);
stderrLog.say('started');
keepLooking({ round: async () => {
  const more = await taker.round();
  // It belongs to another store now. The system starts it anew, and then it speaks to that one.
  if (kept() !== its) process.exit(0);
  return more;
} }, systemClock, end);
