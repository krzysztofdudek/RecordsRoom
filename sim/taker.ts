import type { Clock } from '../src/both/time/offers.ts';
import type { FilePart, Heard, StoreLine, TakersNote, Thing } from '../src/both/line/offers.ts';
import { keepLooking, makeTaker } from '../src/taker/app/taker.ts';
import type { SourceT3 } from '../src/taker/sources/offers.ts';
import type { Copy } from '../src/taker/bringing/domain/copy.ts';
import { cardsOf } from './ports/both/areas/card-files.ts';
import { newFolders, repositoriesOn } from './ports/both/areas/repositories.ts';
import { roomOn } from './ports/both/room/disk-room.ts';
import { olderFloorFrom } from '../src/both/room/offers.ts';
import { noteOn, type NoteFile } from './ports/taker/bringing/note.ts';
import { newDisk, usedOn, waitingOn, type TakersDisk } from './ports/taker/bringing/waiting.ts';
import { newProgram, sessionsOf, writes } from './ports/taker/sources/source-sessions.ts';
import { newT3, stoodIn, t3Of, t3Program, type Stood, type T3 } from './ports/taker/sources/source-t3.ts';
import { foldersOf, type FoldersThere } from './ports/taker/collections/source-folders.ts';
import { collectionListOf, newList, type ListThere } from './ports/taker/collections/collection-list.ts';
import { frontDeskOf, type DeskThere } from './ports/taker/sources/source-front-desk.ts';
import { toolsOf, type ToolThere } from './ports/taker/sources/source-tools.ts';
export { ATTACHED, RESULTS } from './ports/taker/sources/files-of-t3.ts';

/** The floor of free room. A disk is as big as this and what the taker may use. */
const FLOOR = 1000;
/** What stays free while an older archive comes in. */
const OLDER_FLOOR = 5000;
/** A look that read T3. `whole`: the taker noted that it went through all of it. */
export type Looked = Stood & { at: string; whole: boolean };
/** What of it outlives its programs: T3, its own folder and its note. */
export type TakersThings = { t3: T3; disk: TakersDisk; note: NoteFile; collections?: ListThere };
export type Death = { at: number; how: 'before' | 'after' };
/** All ways to die at these changes that leave something else behind. After one of them there is on the disk and in the store what is there before the next one, for the steps between them change nothing. */
export const deathsAt = (changes: number[]): Death[] => [...changes.map((at): Death => ({ at, how: 'before' })), ...changes.slice(-1).map((at): Death => ({ at, how: 'after' }))];

type Given = { name: string; home: string; saved?: TakersThings; clock: Clock; cards: Record<string, unknown>; line: Pick<StoreLine, 'beat' | 'bring' | 'file'>; store?: () => { certificate: string } | { certificate: string; on: string }; hangUp: () => void };

/** The taker of one computer, with the folder of the agent's program that it reads and a folder of its own. `store` tells to which one its line leads. It runs from its first `start` on. */
export function openTaker({ name, home, saved, clock, cards, line, store = () => ({ certificate: 'the store' }), hangUp }: Given) {
  const program = newProgram();
  const t3 = { ...newT3(), ...saved?.t3 };
  const t3Does = t3Program(t3, clock.now);
  const links: Record<string, string> = {};
  const inFolders: FoldersThere = new Map();
  const list: ListThere = saved?.collections ?? newList();
  const folders = newFolders();
  /** The other programs that hand something over, by their names. */
  const tools = new Map<string, ToolThere>();
  const desk: DeskThere = { asked: [] };
  const note: NoteFile = saved?.note ?? {};
  const room = { size: Infinity, used: () => usedOn(disk) };
  // One from an earlier release has fewer tables.
  let disk = { ...newDisk(), ...saved?.disk };
  let before = structuredClone(disk);
  let run = 0;
  let started = 0;
  let steps = 0;
  /** The steps of this run that changed the disk or went over the line, once somebody asked for them. */
  let changed: number[] | undefined;
  const onDisk = () => JSON.stringify([disk, note], (_, one) => one instanceof Uint8Array ? Buffer.from(one).toString('latin1') : one instanceof Map || one instanceof Set ? [...one] : one);
  let killed: { at: number; how: 'before' | 'after' } | undefined;
  const faults: unknown[] = [];
  /** Since its folder was empty. Looks at a T3 that stood still count as one. */
  let looks: Looked[] = [];
  let isSame = false;
  let unheard = 0;
  /** What the taker looks at and notes, as the world sees it and not as the taker tells. */
  const seenBy = { t3: t3Of(t3), note: noteOn(note) };
  const lookedAt: typeof seenBy = {
    t3: { ...seenBy.t3, threads: async () => {
      const all = await seenBy.t3.threads();
      if (typeof all === 'string') return all;
      if (isSame && looks.length) looks.at(-1)!.at = clock.now();
      else looks.push({ ...stoodIn(t3), at: clock.now(), whole: false });
      isSame = true;
      return all;
    } },
    note: { ...seenBy.note, write: async (says: TakersNote) => {
      await seenBy.note.write(says);
      const last = looks.at(-1);
      if (last && says.t3 === last.at) last.whole = true;
    } },
  };
  let unplugged = false;
  let instead: { to: keyof StoreLine; heard: Heard; times: number; about?: string } | undefined;
  let hold: PromiseWithResolvers<void> | undefined;
  /** The store loses something between a beat and the delivery behind it. */
  let loss: 'before the delivery' | 'told' | undefined;
  /** The ids in each delivery that left, and `beat` for a beat. */
  const sent: (string[] | 'beat')[] = [];
  /** The parts of files that left. */
  const parts: FilePart[] = [];
  /** A card that somebody writes once so many more parts have left. */
  let amid: { parts: number; file: string; card: unknown } | undefined;
  /** What leaves this computer, unless it is unplugged, and what somebody has it hear instead of the store's answer. */
  const outside: Pick<StoreLine, 'beat' | 'bring' | 'file'> = {
    beat: async (...given) => {
      sent.push('beat');
      const heard: Heard = unplugged ? { said: 'away' } : answered('beat', []) ?? await line.beat(...given);
      return loss === 'told' && heard.said === 'heard' && heard.safe ? { ...heard, safe: { ...heard.safe, gap: 'lost amid a delivery' } } : heard;
    },
    bring: async (things: Thing[]) => {
      const ids = things.map(({ id }) => id);
      sent.push(ids);
      if (loss === 'before the delivery') {
        loss = 'told';
        return { said: 'beat-first' };
      }
      const heard: Heard = unplugged ? { said: 'away' } : answered('bring', ids) ?? await line.bring(things);
      await hold?.promise;
      unheard += Number(heard.said === 'away');
      return heard;
    },
    file: async (part) => {
      parts.push(part);
      if (amid && !--amid.parts) cards[amid.file] = amid.card;
      return unplugged ? { said: 'away' } : answered('file', [`${part.from}`]) ?? line.file(part);
    },
  };
  /** The rows of T3 that were read whole. */
  const read: string[] = [];
  let isSlow = false;
  let olderFloor = OLDER_FLOOR;
  let gate: PromiseWithResolvers<void> | undefined;
  const rows = (source: SourceT3): SourceT3 => ({ ...source, rows: async (thread, project, ids) => {
    read.push(...ids);
    if (isSlow) await (gate = Promise.withResolvers()).promise;
    return source.rows(thread, project, ids);
  }, file: async (...given) => {
    const got = await source.file(...given);
    if (meanwhile && !--meanwhile.reads) meanwhile.does();
    return got;
  } });
  /** What happens on the disk once so many more pieces of files were read. */
  let meanwhile: { reads: number; does: () => void } | undefined;
  const answered = (to: keyof StoreLine, ids: string[]) => {
    if (instead?.to !== to || !instead.times || instead.about !== undefined && !ids.includes(instead.about)) return undefined;
    instead.times -= 1;
    return instead.heard;
  };

  /** Every call of a port of this run. `isSeen`: the port only reads, or all that it changes stands on the disk or in the note. A call of any other counts as one that changes something. A killed program does nothing any more: what it called reached the disk or did not, and nobody hears of it. */
  const watched = <P extends object>(port: P, mine: number, isSeen = false): P => Object.fromEntries(Object.entries(port).map(([call, does]) => [call, (...given: unknown[]) => {
    const never = () => new Promise<never>(() => {});
    if (run !== mine) return never();
    steps += 1;
    const dies = killed?.at === steps ? killed.how : undefined;
    if (dies) {
      run += 1;
      killed = undefined;
    }
    if (dies === 'before') return never();
    const [at, was] = [steps, changed && onDisk()];
    // The test runner looks at every promise, and this makes most of them. So it makes one for each call, and no more.
    const ends = () => { if (changed && (!isSeen || onDisk() !== was)) changed.push(at); };
    return (does as (...all: unknown[]) => Promise<unknown>)(...given).then((said) => {
      ends();
      return run === mine ? said : never();
    }, (fault) => {
      ends();
      throw fault;
    });
  }])) as P;

  let answers: Pick<Awaited<ReturnType<typeof makeTaker>>, 'whoseIs' | 'whatWaits' | 'settle' | 'older' | 'collections'> | undefined;
  const start = async () => {
    const mine = started = ++run;
    steps = 0;
    if (changed) changed.length = 0;
    hangUp();
    const own: Clock = { now: clock.now, later: (ms, does) => clock.later(ms, () => { if (run === mine) does(); }) };
    const taker = await makeTaker({
      clock: own,
      here: name,
      homes: [home],
      cards: watched(cardsOf(cards, name, home, links), mine, true),
      repositories: watched(repositoriesOn(folders, home), mine, true),
      sessions: watched(sessionsOf(program), mine, true),
      t3: watched(rows(lookedAt.t3), mine, true),
      tools: watched(toolsOf(tools), mine, true),
      desk: watched(frontDeskOf(desk), mine, true),
      waiting: watched(waitingOn(() => disk), mine, true),
      folders: watched(foldersOf(inFolders), mine, true),
      collections: watched(collectionListOf(() => list), mine, true),
      note: watched(lookedAt.note, mine, true),
      room: watched(roomOn(room), mine, true),
      line: watched(outside, mine),
      store: store().certificate,
      isJoined: 'on' in store(),
      floor: FLOOR,
      olderFloor: () => olderFloor,
    });
    answers = taker;
    keepLooking(taker, own, (error) => { faults.push(error); });
  };

  return {
    moves: {
      start,
      /** It dies now, or in front of its n-th step from its start or after it. */
      kill: (at?: number, how: 'before' | 'after' = 'before') => {
        if (at === undefined) run += 1;
        killed = at === undefined ? undefined : { at, how };
      },
      /** The program writes a file anew, or behind what stands there, or removes it. */
      writes: (way: string, text: string) => writes(program, way, Buffer.from(text), clock.now()),
      grows: (way: string, text: string) => writes(program, way, Buffer.from(text), clock.now(), true),
      removes: (way: string) => { program.files.delete(way); },
      /** What T3 does on this computer. */
      t3: <K extends keyof typeof t3Does>(does: K, ...given: Parameters<typeof t3Does[K]>) => {
        isSame = false;
        (t3Does[does] as (...all: typeof given) => void)(...given);
      },
      /** Another program puts down its file, with all that it has, or has something else from now on. */
      tool: (name: string, has: Partial<ToolThere>) => { tools.set(name, { series: 'one', items: [], files: {}, asked: [], ...tools.get(name), ...has }); },
      /** Front Desk on this computer gives these answers from now on. */
      /** A file in a folder of this computer from now on, or with no text none any more. `left`: Git leaves it out. */
      file: (path: string, text?: string, left?: true, shut?: true) => {
        if (text === undefined) inFolders.delete(path);
        else inFolders.set(path, { text, changed: clock.now(), ...left ? { left } : {}, ...shut ? { shut } : {} });
      },
      desk: (has: Partial<DeskThere>) => { Object.assign(desk, has); },
      /** It keeps its conversations for so many days. */
      keeps: (days: number) => { program.keeps = days; },
      /** A file, or a folder with its `/`, may not be opened. */
      shuts: (way: string) => { program.shut.add(way); },
      opens: () => program.shut.clear(),
      /** The disk has room for so many bytes above the floor, besides what waits there already. */
      room: (bytes: number) => { room.size = FLOOR + usedOn(disk) + bytes; },
      /** What the person wrote as the room that has to stay free while an older archive comes in. */
      writesOlderFloor: (text: string) => { olderFloor = olderFloorFrom(text); },
      /** The same above what stays free while an older archive comes in. */
      roomForOlder: (bytes: number) => { room.size = OLDER_FLOOR + usedOn(disk) + bytes; },
      /** No write succeeds, whatever the system says about the room, or there is only too little to give room back. */
      full: (is: boolean | 'to shrink') => {
        disk.full = is;
        note.full = is === true;
      },
      /** This folder is a link to that one, whether anything stands there or not. */
      links: (from: string, to: string) => { links[from] = to; },
      /** A repository begins in this folder, with these addresses, or nobody can read it. */
      repository: (root: string, addresses: string[] | 'closed') => { folders.repositories.set(root, addresses); },
      /** This folder is a worktree of the repository that begins in that one. */
      worktree: (root: string, main: string) => { folders.worktrees.set(root, main); },
      /** Nothing stands at this folder any more. */
      goes: (folder: string) => { folders.gone.add(folder); },
      /** Its folder is copied, and later put back as it was then. It has to be started again. */
      copiesFolder: () => { before = structuredClone(disk); },
      putsBack: () => { disk = structuredClone(before); },
      /** Its note is as a release left it that knew only the store of its own computer, or it is lost. */
      olderNote: (isLost = false) => { note.text = isLost ? undefined : JSON.stringify({ ...JSON.parse(note.text ?? '{}') as object, store: undefined }); },
      /** Nothing of its copy can be read when it is started again. */
      breaks: () => { disk = { ...newDisk(), aside: disk.aside + 1 }; },
      /** The computer is set up anew: the taker's folder is empty. */
      loses: () => {
        disk = newDisk();
        looks = [];
        delete note.text;
      },
      /** The store cannot be reached from here. */
      unplugs: (is: boolean) => { unplugged = is; },
      /** The next messages of this kind, or those of them that hold the line with this id or the part of a file from this byte on, are answered so, and the store hears nothing of them. */
      hears: (to: keyof StoreLine, heard: Heard, times = 1, about?: string) => { instead = { to, heard, times, ...about === undefined ? {} : { about } }; },
      /** The next delivery is answered with `beat-first`, and from that beat on the store says that something may have been lost. */
      losesAmid: () => { loss = 'before the delivery'; },
      /** This card stands there once so many more parts of files have left. */
      cardAmid: (parts: number, file: string, card: unknown) => { amid = { parts, file, card }; },
      /** The answer to a delivery is on its way until it is let through. */
      holds: () => { hold = Promise.withResolvers(); },
      releases: () => {
        hold?.resolve();
        hold = undefined;
      },
      /** Each reading of rows from T3 takes until it is let through. */
      slow: (is: boolean) => { isSlow = is; },
      goesOn: () => { gate?.resolve(); },
      /** This happens to T3 or its files once so many more pieces of files were read. */
      during: (reads: number, does: keyof typeof t3Does, ...given: unknown[]) => { meanwhile = { reads, does: () => (t3Does[does] as (...all: unknown[]) => void)(...given) }; },
      /** What stands there is from a release that did not note where a file lay. */
      notesNoLay: () => {
        for (const copy of disk.copies.values()) {
          const { lay: _, ...about } = JSON.parse(copy.about) as Copy;
          copy.about = JSON.stringify(about);
        }
      },
      /** The disk does not give back what was fetched of any file. */
      spoilsFiles: () => { for (const [number, { about }] of disk.copies) if ((JSON.parse(about) as { source: string }).source === 'file') disk.spoiled.add(number); },
      /** The disk does not give back what was written of any copy. */
      spoils: () => { for (const number of disk.copies.keys()) disk.spoiled.add(number); },
    },
    /** Something in the world is about to move. */
    /** What it answers `records`, while it runs. */
    answers: () => run === started ? answers : undefined,
    /** What its note says. */
    note: () => JSON.parse(note.text ?? '{}'),
    /** The area that the store named for a conversation, as the taker has it. */
    areaOf: (conversation: string) => (JSON.parse(disk.conversations.get(conversation) ?? '{}') as { area?: string }).area,
    read,
    /** From which moments Front Desk was asked. */
    askedDesk: () => desk.asked,
    /** What this tool was asked, in its order. */
    asked: (name: string) => tools.get(name)!.asked,
    copies: () => [...disk.copies.values()].map(({ about }) => JSON.parse(about)),
    /** All that a later world needs to go on from here. */
    saves: (): TakersThings => ({ t3, disk, note, collections: list }),
    looks: () => looks,
    /** All of T3 as it is now, whether anybody looks or not. */
    stands: () => stoodIn(t3),
    /** So many deliveries got no answer, whether the store has them or not. */
    unheard: () => unheard,
    /** The lines that its folder says are not in the store yet. */
    waiting: () => [...disk.copies].flatMap(([number, { about, parts }]) => {
      const { next, left, read, damaged } = JSON.parse(about) as Copy;
      if (damaged || disk.spoiled.has(number) || !parts[0]) return [];
      const from = parts[0].start;
      const bytes = Buffer.concat(parts.map((one) => one.bytes));
      const textAt = (start: number, end: number) => bytes.subarray(start - from, end - from).toString();
      return [...left.map((one) => textAt(one.from, one.from + one.length)), ...textAt(next.byte, read).split('\n').filter(Boolean)];
    }),
    /** The files of the agent's program, as they are now. */
    files: () => Object.fromEntries([...program.files].map(([way, { bytes }]) => [way, bytes.toString()])),
    /** So many calls of its ports since its start, and whether it lives. */
    steps: () => steps,
    /**
     * Those of them, from the next start on, that changed its disk or went over the line, in their order. All others only read, so a
     * program that dies beside one of them leaves what it leaves before the next change or after the last one.
     */
    changes: () => changed ??= [],
    lives: () => run === started,
    sent,
    parts,
    faults,
  };
}
