# Records Room: architecture

**Most of this is not built yet.** So far there are:

- collections and the Workspace: `records collections`, `add`, `rename` and `rest`, the yes with `records open collections`, the look once an hour, `--collection`, and what a deleted file says. Not yet: the words of PDF, Word, PowerPoint and Excel, `delete` and `move`, one result for the same file in two places, the commit of a Workspace file, and their lines in the state;
- the taker for Claude Code and for T3, with the files that T3 only names, and for the answers of Front Desk;
- the store with the wall, the records, the index and the search by words, and with what goes apart for a Polish or a British ID number. What an older archive handed over is searched too, each thing once, with the lines of old conversations with Codex and Copilot;
- `records find`, `read`, `passphrase`, `join` and `computers add`, and of `records open` the first passphrase, a state that shows only the computers, what stays on them, the copies and what the cards newly give, the yes to these, and going back to a copy;
- `records check`, without a newer release and `t3 rest`, and `records open waiting`, without what went from one project to another;
- `records older whose`, and in `records open` the person's yes to it; `records older lists`, also in `records open`, and the program that compares such lists;
- what another tool and an older archive hand over, as far as the beginnings of [handing-over.md](handing-over.md) and [older-archive.md](older-archive.md) say it;
- the installer for Linux, on a Mac the installer for the taker and `records`, and further computers that bring to the store and ask it;
- the nightly copy, held against the one before, and the way back to it, for the whole archive or for its own two files alone. Nothing reads the closed files anew each week yet. A taker hears `safe` from the nightly copy and lets go of rows of T3 and fetched files, not yet of what another tool handed over;
- the PNG pictures that agents' tools looked at, made smaller, and what an answer says of one;
- the simulator, with the part of the world that these need.

What people and agents see stands in [design.md](design.md). What another tool offers stands in [handing-over.md](handing-over.md), and what an older archive offers in [older-archive.md](older-archive.md). This document says how the promises there are kept, in the same invented world: harbor is the small server that keeps the archive, mill the computer for Halden's work, kestrel Lena Brandt's laptop with the assistant, finch an old laptop.

Five decisions carry the rest:

1. **The files lie on one computer, and the others only get answers.** Everything runs under the person's name, and nothing needs an administrator. So on the store's own computer an agent can open the files, and everywhere else it cannot.
2. **The computers call, the store answers.** Each proves itself with a key. Everything they send may be sent twice, so the network may break anywhere.
3. **The records are the truth.** Things come in as they were. The index, the register and the numbers for the search by meaning are made from the records, and can be made again.
4. **A closed file of the records never changes.** To delete, move, keep apart or shorten, the store writes a new file without what goes and puts it in the old one's place.
5. **One place decides who may read.** It says no unless a card says yes.

## The programs

| Program | Where it runs | What it may touch |
|---|---|---|
| store | the store's computer | the network. It opens no file of the archive. It starts the next four and passes questions and deliveries on |
| writer | the same, one | all files of the archive. It alone changes them, but for the note of what was handed out |
| reader | the same, up to three for each area that is asked | the folder of its area and `places.sqlite`, only to read, and the note of what was handed out |
| lists | the same, one, while somebody waits for the lists of an older archive | what came from that archive, in all areas, and the marks of what was forgotten, only to read, and the folder that the lists go into |
| model | the same, one | the file of the model. Texts go in, numbers come out |
| pictures | the same, one for each picture, started by the writer | the bytes of that picture, and the one new file that the smaller one goes into. It knows no path |
| taker | each computer where something arises | what T3 and the agents' programs keep, only to read, and a folder of its own |
| document reader | started by the taker, one for each document | the bytes it is handed. It knows no path |
| `records` | started by an agent, the person, a timer or the assistant | the key of this computer |

- **The store** has to answer while the writer works. Node waits while SQLite runs, and strangers can call this program. So it opens no database. The writer tells it the keys, the cards and the rights, at the start and after each change.
- **The writer** is one, so all changes come in one order and no two programs wait for each other's lock. A lock on the folder keeps a second one out. It works in steps of at most a second, and longer work, such as a file made anew, is cut into slices. The person's orders go first. Then deliveries, the index and the copy get one step each in turn, so none of them waits until the others have nothing left.
- **A reader** that takes too long is ended, and nothing else with it. A mistake in it reaches the words of one area at most. It starts when a question finds no reader of its area free, and ends after two quiet minutes. So three questions of one area are answered at the same time, and a fourth waits. A reader is a Node of its own with what SQLite keeps for one question: about 110 MB at the hardest one over 500,000 places of an invented archive.
- **The model** holds more than a gigabyte of memory. When it fails, the search by words goes on.
- **The document reader** opens files that strangers wrote. It gets 30 seconds and 500 MB, and then it ends.
- **`records` speaks to the store itself.** It is a command and no server, so an agent's program holds nothing of it between two questions.

**On one computer the programs speak in lines of JSON,** over pipes. Two answer at a socket file in a folder that only the person's account opens: the model, and the taker for `records`. The lines between the store and its helpers are a port, `helper-lines`: ask, answer, ended, and what the writer tells by itself. So the simulator can lose a line, or let a helper die in the middle.

**A program that ended is started again.** When it ended twice over one thing, the next things are tried, up to five. As soon as one of them goes through, those that failed before it are put aside. When all of them fail, the fault lies elsewhere, and nothing is put aside. So two bad things side by side block nobody, and a full disk puts nothing aside. What was put aside is tried again each day and after an update, and the taker keeps it until it was taken. A line is at most 64 MB long. A helper that says anything else than a whole line of its own kind is ended, and so is a writer that stood still for a minute. The log then says after how long, and in which kind of work. Two things may take longer. At a start the writer reads through each register that it did not close itself ("The records"), also after it was ended, and makes in each index what an earlier release did not have there, so until its first word it has ten minutes. And before it writes a large index anew it says how long that may take, and has a minute more than that ("The index").

**The log** gets fixed lines with numbers, and no word that anybody wrote, because no deletion reaches it. No program writes into the system's temporary folder, for the same reason.

### On a server, where agents work, on a single laptop

| | The computer with the store | A computer with only a taker |
|---|---|---|
| Folder | `~/.oma/records-room/`, with the archive in it | `~/.oma/records-room/`, without one |
| Started by | systemd or launchd, for the person | the same |

- **A single laptop** has both. The taker and `records` speak to the store there as from another computer, with a key made at the first start.
- **After a restart** Linux starts both services also when nobody is signed in. The installer switches this on for the account, `loginctl enable-linger`, and systemd asks for no password then. Where a computer refuses it, the installer says so. macOS starts them once the person has signed in.
- **The computer's name** stands beside the cards in `This computer.txt`, as House Rules has it. Where it is missing the installer writes it into the folder in which the cards are read ("The wall"), with the name that the computer gives itself.
- **Why the store brings its own Node.** Its SQLite is the one that was tested, and nobody has to install anything first.
- **The folders open for this account alone.** That keeps out other accounts, and no program of the person's.

### Where everything lies

All of it lies in one folder of the person's profile, the same on macOS and on Linux: `~/.oma/records-room/`.

| Folder | What lies there | When it is gone |
|---|---|---|
| `config/` | the settings: `address.txt`, `copies.txt`, `archive.txt`, `older-floor.txt`, `model.txt`, `pictures.txt` (the store lays it for a new archive), and `tools/` with one file for each tool that hands something over | somebody sets them again |
| `data/` | what must not be lost: `archive/`, the key of this computer, the store it belongs to, the taker's note, and what waits | it is lost, unless a copy has it |
| `cache/` | what can be made again: `index/<area>/`, and later `model/`, and `files/` with what was laid out for an agent *(both not built yet)* | it is made or fetched again |
| `program/` | the releases, one folder for each, `current`, and on a Mac the log, because launchd opens it before our program runs and needs its folder | somebody installs one |

- **Outside it stand only two things that have to:** the files by which systemd or launchd starts our services, and the command `~/.local/bin/records`, because a shell looks for commands there. Both only point into `program/current`.
- **`cache/` may go at any moment.** The index is made again from the records, 70 seconds for a million things on a fast disk. Until then an answer says from which day on the index knows everything, or `no-index`. The writer looks each minute whether the file it writes into still stands in its place, and begins a new one when it does not. Otherwise it would go on writing into a file that nobody can open any more, until the next start.
- **An index belongs to the records it was made from.** It notes the name of the archive's life. When that is another one, the writer deletes the index and begins anew. When the index knows a higher number than a file of the records holds, all that it has of that file goes first and is read again, and then the index is made anew. So going back to a copy, and a `data/` that somebody brought back from a backup, never meet an index with words that they do not have.
- **Three things can be made again and are still `data`.** The numbers for the search by meaning take days. Without the register and the places the store takes nothing in.
- **`archive.txt` names another folder for the archive,** such as one on a larger disk, alone in the file. The store never makes that folder, because an empty one would lie in its place while the disk is away. The index stays in `cache/`, and the floor counts for each disk ("Room").
- **A store without its archive never begins a new one** on a computer that kept one before. It knows that by the certificate of its own store in `data/`. Without the archive it has no key either and answers nobody, so `records open` and `records check` on that computer look for the folder themselves and say where it should be.
- **A backup is `config/` and `data/`.** The open files of the archive can be trusted there only when Records Room was stopped meanwhile. `data/archive/copies/` holds the whole of last night at any time, and `restore` goes back to that.
- **One file names all these folders,** `src/both/places.ts`, for every program. The installer, the services and the command have to name them too, and the trial of installing holds both together.

### How a computer leaves the old places

Until this release the programs lay in `~/.local/lib/records-room/` and all else in `~/.local/share/records-room/`, settings and index among the rest. The installer brings a computer over in the same step in which it brings the release in. This release changes places and no form of a file.

**The new release knows both places.** As long as `data/` is not there and the old folder is, it reads and writes in the old one. So no step leaves a program that does not find its files:

1. The release is laid into `program/`. The files of the services and the command are written for it, and it is started. It works in the old places and has to show that it does, as at every update. When it does not, those files are written back and the old release goes on.
2. Both services are stopped, and the settings are copied into `config/`. While `data/` is not there, nobody reads them.
3. **One rename makes `~/.local/share/records-room/` into `data/`.** That takes no room and no time, whatever the archive holds. Keys, passphrase and rights are in it and stay as they are, so no other computer notices anything. Links between the files of the copies hold, because the files are the same.
4. **A file takes the place of the old folder,** with one sentence that says where everything is. It lies ready beside that folder before the rename. A release that knows only the old places would else make a new folder there, with a new key and an empty archive. With a file in its way it ends at its start. On a Mac the log comes over too, from `~/Library/Logs/`.
5. Both services start in the new places. The writer moves each index that it finds in the archive to `cache/`, with its journal brought in first. When one stands there already it deletes the one in the archive, because no deletion would reach that any more.
6. The release has to show once more that it works. When it does not, the rename is taken back, and it goes on in the old places as in step 1. `cache/` is deleted then, because an index that stands still would keep what is deleted meanwhile, and a new one is made. The installer says so.
7. Only now the settings are deleted from `data/`, because they are in `config/`.

- **Killed before step 3,** all of it stands in the old places, and the next start works there. **Killed after it,** the next start works in the new ones. The taker puts the file of step 4 in its place then, and does no more. The rest waits until somebody types the command again: the release shows that it works there, and the old settings go. The services may be stopped until then, or until the computer starts again. What was said meanwhile waits in T3.
- **When the two places are on different disks,** nothing is copied. The release goes on in the old places, and the installer says so. An archive that is only a link to another disk moves as a link.
- **When both are there,** `data/` counts. Nothing of the old folder is taken over or deleted, and the installer names it.
- **When `This computer.txt` gives another name in each folder of the cards,** the installer changes nothing and names both.
- **An `archive.txt` that stands in `config/` before the move** is dropped, because the archive comes over in `data/`. Whoever wants it elsewhere sets it afterwards.
- **Going back by hand** is `sh ~/.oma/records-room/program/current/install --back`. It takes the steps back, with the settings as they are now, and starts the old release, which can read what came in meanwhile and makes its index anew. That release does not know `archive.txt`, so an archive on another disk gets a link in the old place. It refuses when both folders are there, and when `data/archive/` stands beside the one that `archive.txt` names. This is `--back` where no release before this one lies in `program/`. That works as long as the old release lies in `~/.local/lib/records-room/`. **The next update takes that folder away, and from then on this computer cannot go back to a release that knows only the old places.**
- **Every later release can bring a computer over,** because one may have been off for months.

### How an update comes in

**Nothing is replaced by itself.** Somebody types `records update` on this computer *(not built yet)*, the person or an agent. That one command does the rest:

1. **It takes the newest release** of the public repository from one fixed address, and only when its number is higher than that of the running one and the file fits the checksum published with it.
2. **It unpacks the release beside the running one,** points the name `current` at it, and has the programs started again from there.
3. **The new store shows that it works.** It opens the state and the latest week, answers one question to itself, and says that it is ready. Before that it takes nothing in. When it needs another form of a file, it makes a new file and leaves the old one.
4. **When it is not ready after twelve minutes,** or its service has ended by itself three times, `current` points at the one before again, and that one is started. Nothing was taken in, so nothing is lost. Twelve, because a store with much in it gives its writer ten at the start. The installer says each minute that it still waits. `install --back` starts the release before with the same installer and the same limit, out of `program/`, where it stayed. Only a release that kept everything elsewhere is started by its own installer. When that one gives up on a large archive, the installer of today waits for the store and then starts the taker.

**What a release says of itself** stands in `release.json`: its number, the checksum of its files, the model, the commit and its time or why there is none, and the forms it writes of the records, the index, what is counted for the search by meaning and the attachments. `install/releases.ts` compares two of them. A release without forms has those of 0.1.0. Whoever changes a form of the records so that an earlier release cannot read it raises its number beside their tables. `started.json` names the release that started last and the one before it, and both stay in `program/`.

Whoever typed the command reads at once how it ended:

| When it does not come in | The words |
|---|---|
| there is none | `harbor has 0.6.0, and that is the newest.` |
| it does not start | `0.6.0 did not start. harbor goes on with 0.5.2.` |
| it did not arrive whole | `0.6.0 does not fit its checksum. harbor goes on with 0.5.2.` |
| the releases cannot be reached | `Nobody could look for a newer release. harbor goes on with 0.5.2.` |

**Whether a newer release is out,** `records` looks up when somebody opens the state or types `records check`, and nothing else does. It asks the same address for one number and waits two seconds at most. For the state it sends the number along with the question, so the store calls nobody. A false number brings nothing in, because `records update` looks for itself. Which release each computer has stands in its `beat`.

### What still gets past this

- **Every program on the store's own computer.** It can read the files, change or delete them, sign orders with the store's key, and set a new passphrase. The weekly reading finds a changed file. A missing one is found before the next copy takes the place of the last ("Copies"). What helps is a copy on another disk.
- **Whoever can publish a release** in the public repository. Once somebody has brought it in, their program reads every file. Nothing on this computer can tell a release that the owner wanted from another. An agent that works here and is signed in there can do both: publish one, and type the command.
- **A release that starts well and is wrong all the same.** Closed files are never changed and each has a copy, so much of the records survives it.
- **What an agent finds in the person's home.** It can write into T3's database, send a message there in the person's name, through a browser or as a browser does, answer a question box there, write an answer in Front Desk, and write into the files that agents' programs keep. What it answered in a box from the command line of an older T3 stands as the person's, because nothing there says otherwise. It can use the key of its computer, ask what that computer may ask, and bring what it may bring. It can put a tool of its own beside the others. In each of these ways it can make a line that looks as if the person had written it, and the store cannot tell.
- **What an agent knows goes where the agent goes.** A conversation that the person gives to another area takes along what its agent has read. A thread that is carried to another computer, into a project of another area, brings its old messages too. The title of a thread goes with its present project, and can hold the first words said in the earlier area. And an agent of one area can write to a thread of another. What is said there stands in that area, and may hold words of the first.
- **Whoever can change a line that is copied when a computer joins.** They can put in a key of their own. Then their computer counts as the new one, or the new one brings to their store.

## How they speak

**The line** is HTTP over TLS 1.3. The computer and the store each have a pair of Ed25519 keys, and each knows the other's public half. The certificate that TLS asks for is made from the key and says no more than it. An address, a name or a private network proves nothing. The store listens on its own computer, and at one address of that computer which somebody names with `sh install --address`. It never listens everywhere.

**The store never calls.** A laptop has no address that holds, and it sleeps. The taker asks each minute, and what the store wants of it comes back with the answer.

### A computer's key

- **Made** on the computer that uses it. It never leaves it.
- **Given.** `records join`, typed on wren by the person or an agent, prints `records computers add wren <key>`. Typed on harbor, that prints `records join harbor <address> <key>` for wren. Each key is a public half with its signature, so nothing secret travels, and one that was not copied whole is refused. Only the store's own computer lets another one in. One name has one key, and one key has one name. Only `--anew` changes that, with the passphrase, and a key that it ends never counts again.
- **Turned to another store.** Before `records join` changes anything, it asks the store at that address, so a slip changes nothing. Then the taker sends that store everything that it still has. An archive that the computer kept itself stays on its disk.
- **Taken back.** The store crosses the public half out. From then on it answers this key with `key-taken-back`, with the day and time, and nothing else.

**The assistant has a key of its own.** It starts `records speak` as a child and speaks with it in lines. The call goes out with the key of kestrel. Then the store sends a random number, the assistant signs it, and only the signature travels. So its key never leaves the assistant, and it ends with the key of the computer.

### What proves who asks

1. **The key says which computer it is.** The card says which areas that computer may read and bring. The name of a computer inside a message counts for nothing.
2. **The computer says which conversation asks,** and so which of those areas. The store checks that the area is one of that computer's, and that the conversation, when it knows it, stands there. Which conversation it really is, the store cannot check.
3. **The person proves it themselves,** for each word that changes something. `proof` is a port: it gets what was sent as the proof and the order it is for, and answers yes, no, or not before a certain time. Its one real side is the passphrase, kept as a slow checksum. Another kind of proof changes nothing else. After the first proof `records open` holds a random word that the store forgets after 15 quiet minutes. **Three things need only the key of the store's own computer:** a new computer, which gets no right with it, a new passphrase, and the lists of an older archive without what is kept apart. Whoever types there could open the files anyway.
4. **The yes is for the list that was read.** Each list before a yes has a number, and the yes carries it. Both hold up to the last line that was read, and what is said meanwhile stays, as a new conversation. When the thing was handed to somebody meanwhile, the list is another one. Then the new one is shown, and nothing has happened. The yes to what the cards newly give carries those rights themselves, and only those that a card still gives count.

### The messages

| Message | From | It carries | What comes back |
|---|---|---|---|
| `beat` | the taker, each minute | its clock, its release, up to when it looked through each source, how long each agent's program keeps its files, its own trouble, how many conversations stay there and why, its collections, how much was held outside T3, which orders it carried out | for each source `here`, `later`, `unreadable`; `safe`: what of the nightly copy may be relied on ("Safe"); the areas into which this computer may bring here, and those it may read; new orders; the name of the archive's life ("Going back") |
| `bring` | the taker | things of one source in that source's order, each with its place and version | one answer for each thing: `here`, with the area where its place stands, or why not |
| `file` | the taker | a part of a file, under the file's checksum | which parts are there |
| `ask` | `records` | the question, the area, the conversation, the asker's day and time zone, for the state the number of the newest release | the answer, as data and as the lines to print |
| `order` | `records`, or for a deletion the assistant or another tool | a word of the person, its proof, the number of the list, and an id made by the asker; or the name and the key of a new computer | the list to agree to, or what was done |

**Versions.** Each message carries the version of the messages in its path, so the store hears it even of a message that it could not read. A release speaks its own version and the one before, so the computers need not be updated on one day. An example of each message of both is kept for the tests. An older one gets `too-old`. When the store is the older one, `records` says so.

**Not yet, keep it.** The store answers `not-yet` to a kind it does not know. The taker keeps it, goes on with the next, and offers one such thing a minute until it is taken, because it cannot see that the store was updated. `later` means that there is no room now, and it is offered again soon. `unsure` means that nobody knows in which area it was said. The taker offers it again only after a start, or when the person has said whose it is.

**A message has a longest size,** 10 MiB for a delivery and 64 KiB for a beat, because the store and its writer hold it whole. One that is longer is `too-long`, and nothing of it is taken. The taker keeps such a thing, goes on with the next, names it among its own trouble, and offers it again when a release takes more.

**One computer cannot keep the others out.** Each has one delivery under way. All long deliveries share the room of one of the longest, and another long one hears `later`. A delivery of up to 1 MiB and a beat always find room.

**An older archive comes in larger deliveries,** up to 450 things and 8 MiB, where any other source sends up to 100 things and 1 MiB. The disk takes about as long over many things as over few. When the store has no room for such a delivery, or is of a release that takes no more than 100, the same things go at once in small ones. The older archive hears once for each large delivery what became of it. The writer writes those things by area and week and not in the order in which they came. Two that share a key keep their order, for a key opens the last one.

**A new line ends the old one.** The taker's first message on a line is a `beat`, and a `bring` before it hears `beat-first`. `ask` and `order` need none, and end no line. From the beat on nothing is taken any more that still comes on its older line, so a late copy of an old text cannot become the newest.

**Whoever has no key that the store knows** hears the same answer, whatever they ask. It names no release, no area and no time.

**A clock that is far off.** The `beat` says what time it is on that computer. When it is more than five minutes from the store's, the store takes nothing from there and says why. When two or more computers agree against the store, its own clock is wrong. The state then names harbor, and nothing is shortened. No clock decides what came first, but a wrong one would file work under the wrong week.

**A clock may go back,** when somebody sets it or the network does. No part relies on the opposite. A wait counts the time that passes and never looks at the clock. What has grown shows by its size or its number, never by a later time. Where a source has nothing but a time, any other time than the noted one is a change, an earlier one too.

### When the line breaks

| It breaks | What stands | What happens |
|---|---|---|
| before a delivery arrives | nothing new | the taker sends it again |
| after it was written, before the answer | the things are in the records | they are sent again, recognised as the same, and answered with `here` |
| in the middle of a file | the parts that came | the taker asks which parts are there and sends the rest |
| after the person's yes to a deletion | the deletion, under the id the asker made | the same yes again finds that id and answers how far it is |
| before a deletion reaches a computer | the order, open | it comes with each `beat` until the computer says it is done |
| before an answer reaches the agent | the note that it was handed out | the agent asks again. The note names an answer nobody saw, which harms nobody |

The contract of `store-line` names each way in which a line can fail: refused, no answer, no way there, no such name, cut before and after sending, a wrong key. All but the last are `away`.

## The wall

**The wall stands in one file.** `mayRead` and `mayBring` in `src/both/areas/` get a computer, an area and the cards. They say no when a card is missing or cannot be read.

**A yes is a leave,** and leave to read is another one than leave to bring. A reader is started only with the first, and the writer takes a delivery only with the second. Code that forgot to ask does not compile.

- **It is an empty object that nobody can change.** The wall alone knows what it allows. `areaOf` reads the area of a leave to read, and `areaBroughtTo` that of a leave to bring.
- **It decides the area.** The reader and the writer work for the area of the leave, whatever stands in the message.
- **A copy allows nothing,** and neither does one that other code made. Code that uses one has a defect, and fails there.
- **It is asked for anew for each question** and never kept. So a card that takes a right away holds for the next one.

**Where the cards lie.** In `~/.oma/areas/`, one file for each area, and before House Rules 0.0.4 in `~/.config/areas/`. Both folders are read, anew each time, as long as they exist. A card that stands in only one of them counts, so none is lost while somebody moves them. The old folder is read first. So a card that is on its way at that moment is found in one of the two. Moving the cards is the work of House Rules, and we never do it.

**The same file in both,** the same to the letter, is one card. When the two differ, that is a card that cannot be read: it shuts its area, and new conversations of all areas wait beside it. When they name two areas, it shuts both. Beside a folder that cannot be opened no card counts, because it may say something else. Whoever takes a card away has to take it out of both. `This computer.txt` is read in the same way, and when the two give different names, nobody knows what this computer is called. When one folder is a link to the other, they are one.

**What they read of a card.** The cards have the form of House Rules. A computer has the name there under which it joined.

| Field | What it means here |
|---|---|
| `area` | the number of the form, so far 1 |
| `name` | what the area is called |
| `agents_on` | which computers may bring conversations, the documents opened in them, collections and the answers of Front Desk. `this computer` is the one where the card lies. It may read as well, also when `read_by` does not name it or is not there |
| `read_by` | the names of the computers that may read besides that. `owner` is the person, once they have proved it, and never a computer. The name of an area opens nothing here: whoever means one writes its computers. Without this field it is the person alone |
| `archive_also_read_by` | computers that may read the archive of the area, although they do not work for it. Each entry is `{ "computer": "mill", "because": "Halden's first drawings were made in Studio.", "since": "2026-12-14" }`. Here it counts as `read_by` does, and nobody may bring by it. Other tools read `read_by` too, and for them it names nobody |
| `sources` | a field of ours, such as `{ "kind": "workspace", "on": "mill" }`: the one computer that may bring a Workspace or another tool's things. `this computer` is the same one here as in `agents_on`, and only `agents_on` lets it read |

`mayBring` also takes the row of a move, which lets one computer go on with one conversation. The wall reads no other field.

**An entry of `archive_also_read_by` is read strictly**. `computer` is the name of a computer, and neither `owner` nor `this computer`. `because` is a text that is not empty, and `since` is a day. All three stand there and nothing else does, because a word that we do not know, such as `until`, may take something back. Any other entry makes the card one that cannot be read. The reason and the day decide nothing. They go with the right as far as the state, and a card that changes only them waits for nothing.

The taker also reads `recognise`, `workspace_folder` and `kind`. They say whose a new conversation is, and nothing about who may read it. A card without `kind` is a client's, as House Rules sets it.

**Whose a new conversation is** follows the order of House Rules, and the first line that fits decides:

1. the area's own Workspace;
2. a folder or a repository on a card;
3. a word in the name of a folder;
4. the only card, or the one that names this computer.

**When two cards name a place on the second line, the narrower place wins if it stands on a client's card.** The place of a repository is the folder in which it lies. So a client's folder inside a folder or a repository of the person's own is the client's. All else that two cards claim on one line is nobody's, and the conversation waits: a place on the person's own card inside a client's folder, places of two clients, the same place on both cards, or a word that fits both.

**What counts is where the folder really stands.** A link that leads there says nothing when a card names that place. When no card does, and the way there goes through a client's folder, the conversation waits. A worktree also counts with its place in the repository that it was made from, and when two cards name these two places, the conversation waits. How the taker knows a repository stands in "The taker".

**Who may bring what** depends on the kind of source. "The taker" names each kind.

- **What each computer brings for itself** comes from every computer in `agents_on`: conversations, the documents opened in them, collections, and the answers of Front Desk. When `sources` names a computer for such a kind, the others may not bring it.
- **Everything else** comes from the computer that `sources` names, and from nobody when it names none or two.
- **A kind that does not stand there** is left out. Nobody brings it, the state names it, and the rest of the card holds.

**The card that takes the rest** has `takes_the_rest: true` and is one of the person's own. The taker gives its area to what would wait, where it decides whose a thing is (`areaFor` in `src/taker/bringing/use-cases/whose-is-it.ts`, and beside it for files, for the things of tools and for Front Desk). So the rule of the wall on who may bring holds for it as for any area, and it adds no right: the card field waits for no yes, and what an agent may read is asked without it. It counts only while it is the only such card and every card can be read. For a folder that is gone, the one card that names it by a folder comes first.

**A card that cannot be read** shuts its own area and no other, also when a second, good card names the same area. Only the new conversations of other areas wait beside it, unless they lie in an area's own Workspace, because the card might claim their folder. Its `name` says which area that is, or else the name of its file. The wall gives back each such card with its reason, and the state shows it *(not built yet)*:

| Reason | When | The words after `No agent reads Halden, and nothing comes in for it.` |
|---|---|---|
| `not readable` | the file could not be opened | `Its card Halden.json on harbor cannot be opened.` |
| `torn` | it holds no whole JSON | `Its card Halden.json on harbor breaks off, or a sign in it is wrong.` |
| `newer form` | `area` is higher than the number we know | `Its card Halden.json on harbor has a newer form than Records Room there knows. Type there: records update` |
| `wrong field` | a field of the table has another form, be it one entry of a list | `In its card Halden.json on harbor a field is not written as House Rules sets it.` |
| `a name nobody has` | `owner` or `this computer` stands where a name belongs | `Its card Halden.json on harbor has "owner" or "this computer" where the name of an area or a computer belongs.` |
| `not the same in both` | both folders hold this file, and not the same to the letter | `Its card Halden.json is not the same in ~/.oma/areas and ~/.config/areas on harbor. Leave the right one in ~/.oma/areas, and take the other one away.` |
| `two cards for one area` | both can be read, and neither counts | `Two cards on harbor are for it: Halden.json and Halden 2.json. Keep one.` |

**So the type check is a part of the wall.** Node takes the types out and never looks at them. The check runs before the tests, in the same command, and a planted reader without leave has to turn it red. A leave that slips past it, such as one made by a cast, fails at the wall when it is used. A value from outside starts as `unknown`: one file reads JSON, and the word `any` stands nowhere.

| Where | How the areas are kept apart |
|---|---|
| files | each area has a folder of its own, and no file holds words of two areas. What is common to all, such as the keys of the computers, holds no words |
| questions | a question of an agent has one area. When the person asks over all of them, each reader answers for itself, and the lists meet in the store's memory for this one answer |
| refusals | a key from another area, a deleted one, one of something kept apart and an invented one take the same path in the code and get the same words |

**The store keeps its own copy of what the cards allow.** The cards lie in the person's home, where an agent can write. Only the cards on the store's own computer count, and the writer reads them there each minute. A card that takes a right away holds at once. One that a card newly gives, such as Studio to another computer, waits until the person has seen it in `records open` and typed the passphrase again. Until then the wall gets the card without it. On the first day the cards count as they are. A line of `sources` that only narrows what the computers in `agents_on` bring may go without a yes, because they bring into that area already. A computer that goes from `read_by` to `archive_also_read_by` keeps the right that it has. A card that had the new field before Records Room could read it waits as well.

A card that cannot be read takes nothing out of this copy, and neither does one that is gone for a minute at most, because somebody may be replacing it. Its area is shut until the card is whole again, and then the same rights hold without a new yes.

**Kept apart** is a second folder inside the area, with its own records and index. The reader that serves agents is not told that it exists, whichever field of the card let them read. A second reader, started only for the person or the assistant, gets both folders. The writer looks at each document and each result of a command before it writes it, so what it recognises never enters the ordinary records. T3 keeps a command and its result in one entry, so both go together. In Claude Code's lines they are two: the taker brings a command only together with its result, or after an hour without one. What stands behind it goes on, but `here` stays before it. When a result goes apart and its command already stands, the writer puts the command apart too. The forms of ID numbers and the words beside them stand in one small file for each country, in `src/store/records/domain/id-numbers/`, with cases that only look alike.

**The test from outside.** `test/wall/` starts the shipped programs on empty folders, with two areas and five callers: a computer that may read Halden, one that may not, one whose key was taken back, one with an unknown key, and one without any. It takes the list of all messages from the door itself, and it fails when a message has no case for one of the callers.

- **Asking.** Each caller asks for each thing in every way there is: by its key, its words, its title, a name, a day, in a list, in a count, as a file, as the rest of a page. Whoever may not read gets what they would get for an invented area, letter for letter but for the name they sent. A computer that only `archive_also_read_by` names gets what one in `read_by` gets.
- **Bringing.** Each caller, that computer too, also brings a thing for an area it may not, a source that the card gives to another computer, a message with another computer's name in it, and an order it was never given. What stands in the archive afterwards is compared with what stood there before.
- **Leaving.** A computer whose cards hold an area that the store has no card of speaks with the store for some hours, and an agent asks from a folder of that area. Whatever went over the line is looked through for the area's words, its name and its folder.

## The records

**A piece** is what a source gave at once: an entry of T3, a line of a conversation, a mail, an event, the text of a file.

| It has | Who says it |
|---|---|
| its place: the source, the account or folder, the id, the version | the source |
| its further names, such as a key of an older archive | the source |
| the computer it came from, beside the place | the store, from the key |
| when it was said | the source |
| what it holds: the ids of its messages, and whether each is words, a command, a result, thinking, a document that the person gave, or a picture that the person gave or a tool took | the store, when it comes in |
| the files it names, by their checksum | the store |
| the checksum of its text, as it came | the store |
| its number | the store |
| the text or line, as it came | the source |

**What a piece holds is known when it comes in,** because four things are decided then: whether it was deleted before, whether it goes apart, what of it is shortened in a week that is past, and whether it is a copy of something handed out. The writer reads that with `both/conversations`. A line or an entry in a form it does not know comes in whole, is never shortened, and is looked through for ID numbers as plain text. One field that it does not know is enough for that. What stands inside the program's own objects, such as a command's input, is not looked into. A line of more than 4 million characters counts as such a line too, because taking it apart would need too much memory. The state counts these lines, because a new release of an agent's program can bring many at once.

**What it means is worked out later,** by the program that makes the index. When T3 or Claude Code changes its form, the next release reads the old pieces again.

**What has no words counts as read.** Each program writes kinds of lines and rows that hold counts, ids, times and states alone. `both/conversations` names them by kind: `claude-forms.ts` for Claude Code, `copilot.ts` for Copilot, `t3-forms.ts` for T3. Where no field of such a kind was seen, a field with a number, a switch, a day, an id, a path or a short name changes nothing, and a longer text makes it count as not read. A text file that was attached is searched as the file's words, as the program showed it to its agent. A PDF file and a picture count as not read. An answer to a question is the person's only where the line says that a person gave it.

**A file is kept once in its area,** under its checksum, however many pieces name it. Those are attachments. Of a picture that an agent's tool looked at a smaller form may stand in its place ("Pictures made smaller"). A picture inside a line stays there, because packing finds most repeats.

### Whose a thing is

The taker judges whose a new thing is, because only it sees the folder, the repository and the card. From then on the store knows. `places.sqlite` holds, without words, a checksum of each place, such as a conversation or a file of a Workspace, and the area where it stands.

- **A known place decides, whatever the taker says.** When kestrel is set up anew, it judges its old conversations by the cards of today. They are recognised where they stand, and nothing comes into a second area.
- **A word stands in the area that had the conversation when it was said.** T3 can give a thread to another project. It keeps in which project the thread began, and a list of the commands it carried out, in their order. The list says when a thread got another project or another folder, but neither which of the two nor which one. No turn runs meanwhile. So one such change between two known projects is the move: what was said before it belongs to the first, and what came later to the second. When both are the same project, only the folder changed, and the thread stays. That holds on the first day too, and after a time in which the taker could not read T3. The place gets a second row.
- **What is in doubt after a move goes to the store too,** when each area that it may belong to comes there from this computer. The taker says that it is in doubt, because the store may have it from an earlier time. What it has stays where it stands, and a newer text of it goes there too. The answer is `here`. So a taker that is set up anew asks nobody about what is settled. When one of the areas does not come there, nothing leaves, not even to ask. What waits because of the cards does not leave either ("The taker").
- **This holds only for a place that the same computer brought.** For any other the store looks no further and answers `unsure`. So nobody learns that it is here, and nothing goes into an area that this computer does not work for.
- **What was deleted stays out.** Before the store answers `unsure`, and before it takes what the person has placed, it looks at the marks of all areas, because the thing may have been deleted in another one ("Deleting and moving"). A computer that works for the area of such a mark hears that it was deleted, so nobody is asked. Any other hears `unsure`.
- **Everything else in doubt waits with the taker.** The store keeps nothing of it and answers `unsure`. The state counts it, and `records check` on that computer asks. `records open waiting` says whose it is *(not built yet)*, and until somebody does, it stays in doubt, also when T3 finishes it later. There are two such cases:
  - The thread was changed more than once, and no look saw it in between. What was said between the first change and the last waits, unless all projects that T3 has on this computer, deleted ones too, are of the same area.
  - The clock was set back around a move. The list keeps its order all the same. So a word counts as said before the move when it is earlier than the move and than each command behind it, and as said after it when it is later than the move and than each command before it. All others wait.
- **A word goes by the time of its turn,** and what belongs to no turn by its own. So what was copied from another computer belongs where the thread began here. A helper's thread has a project of its own in T3 and stays there, also when the thread that sent it out goes.
- **A folder that goes to another area takes no conversation along,** whether a card gives it away or a project in T3 gets another folder. The conversations that began there go on where they are, because their agents know what was said before. New ones belong to the new area. The state names the old ones as long as something new is said in them. A conversation that T3 does not know keeps the area it began in, also when it changes its folder.
- **The person's `move` takes all of it,** and what is said later follows. The new row is also the leave to bring: mill works for Halden only, and may go on with this one conversation in Studio.
- **Two computers that disagree.** `places.sqlite` notes which computer brought a place first. When another one brings it and judges another area, nothing is taken, and the state asks.
- **The taker tells `records` the area** of its conversation: the one that the store named at the last delivery. A thread that went to another project stands in more than one, and there it is the area of its present project. When the person moved it since, the answer to a delivery says so. The taker judges only a conversation that is new. While T3 cannot be read, one of its threads may have gone to another project, so the taker names an area for it only where one card stands and no client's card was taken away. Else the answer is `area-unknown`. The reader looks it up in `places.sqlite` once more. When the conversation stands elsewhere by now, the answer is `area-unknown` and names no area, and the next delivery tells the taker better.

### The files

```
state.sqlite              how far each computer is, the checksums, the losses
orders.sqlite             what the person ordered: the passphrase, keys, rights, deletions, moves, the time for whole records, the hours for counting
places.sqlite             in which area each place stands, without words
writer.sqlite             the lock of the one writer; it holds nothing
areas/a1/                 one area, under a sign made from its name
  records/2026-12-14.1.sqlite  closed
  records/2026-12-14.2.sqlite  open
  files/<checksum>             attachments
  files/<checksum>.<own checksum>.webp  a smaller form in the place of the attachment with the first checksum
  given/2026-12-14.sqlite      which conversation was handed which keys
  vectors/2026-12-14.sqlite    the numbers for the search by meaning
  register.sqlite              which thing stands where, under which key
  older/                       the records and files that came from an older archive
  apart/                       the same again, for what is kept apart
copies/                   the nights
```

This is `data/archive/`, or the folder that `archive.txt` names. The words lie in `cache/index/a1/index.sqlite`, with the same again for what is kept apart, and the model in `cache/model/`.

| File | In the nightly copy | When it is damaged or gone | What a deletion does there |
|---|---|---|---|
| `state.sqlite` | copied first | the archive stands still until the person says yes ("Going back"). Then the night's takes its place, and the takers offer again what it does not know | nothing, it holds no words |
| closed records, files, closed vectors | linked to their one copy | that copy takes its place, else the one on the second place | makes the file anew. An attachment goes when nothing names it any more, in whichever form it stands, with the mark beside it |
| open records, open vectors | copied | the night's takes its place, and the archive's life gets a new name, so the takers offer the rest again | closes the file, then makes it anew |
| `given/` | copied | the night's takes its place. What is missing is still found by the line in the agent's own file | keeps its rows until the deletion is done, for copies that come late |
| `orders.sqlite` | copied last | the same, and the takers give back the orders of their areas that came after it. The passphrase, the keys and the rights are those of the night | notes the marks |
| `places.sqlite`, `register.sqlite` | not | made again from the records and the orders, at the writer's next start | takes the rows out, with the names |
| `writer.sqlite` | not | made anew at the next start. Whoever takes it away while the store runs lets a second writer in | nothing, it holds no words |
| `index.sqlite`, and one that is being made beside it | not | made again from the records | takes out entries, words and rows |
| `cache/model/` | not | fetched again, and held against its checksum | nothing, it holds no words |
| the settings in `config/` | not | somebody sets them again. The installer writes `address.txt` | nothing, they hold no words |
| `apart/` | as its area | the same | the same |
| `older/` | only after `copies include` | until then it comes from the older archive again | as its area |
| an archive that a copy replaced, kept for a day | not | | removes it whole, at once |

- **A store that finds a folder, a copy or a key of its own never calls itself new.** Then it takes nothing in, and `records check` says `Broken` and what mends it. Otherwise a disk that is not there yet would look like the first day.
- **A file holds the things of one week,** by the time they were said, and has the name of its Monday, in UTC. A time is written like `2026-12-23T10:00:00Z`, and without a zone it is in UTC. A thing without a time that can be true goes into the week it came in.
- **A file is closed** when it holds 256 MB of lines, or when its week is over and a day passed without anything for it. What comes later for that week opens the next part.
- **A week keeps the form in which it was written.** Every later release reads it, knows it by its tables word for word, and once the form has changed, puts what comes later into the next part.
- **A closed file is packed.** Its lines are pressed together in blocks of 16 MB, and the packer looks back over the whole block, because the same picture stands in a conversation many times.
- **Every database is opened in one place.** Its settings write to the disk before the store says `here`, overwrite what was deleted, and keep large sorts in memory. The word index has a setting of its own for deleted words. The journal is cut after each deletion. An open file has a journal beside it, and most of its newest lines may stand only there: a file is never copied, moved or replaced without it.
- **The places and the registers are read through at a start only when their last end was not clean,** because a register of gigabytes takes minutes. When the writer ends with no fault, at a stop of the store too, it closes them and lays beside each `<file>.sound` with its size and time. The next open takes that away before it writes. A file without it, one that changed since, and one whose reader found damage and left `<file>.damaged`, is read through, and made again when it is damaged. After a fault the writer marks nothing, so damage that it meets is mended at its next start.
- **One damaged file stops nobody else.** Its week goes on in the next part, the other files and areas go on, and the state names it. Only an answer that would need it says that it could not look.

### Made anew

Five things take something out of a closed file: a deletion, a move to another area, keeping apart, letting in, and shortening. They are one operation.

1. An open file is closed first. What arrives meanwhile goes into the next part.
2. A new file is written beside the old one, without what goes. Numbers stay as they were, with gaps.
3. The new one is read back. Each piece of the old one is either in it or on the list of what goes.
4. The state notes the new checksum as the coming one. Then the new file takes the old one's name. Until the state says that this is finished, both checksums count as right.
5. The old one is gone when the last reader has let go of it.

Killed at any point, one whole file stands, and nothing takes the new one for damaged.

### One order

**The writer gives each piece the next number** of one counter, and each order of the person takes a number from the same counter. So it is known what came before a deletion, whatever the clocks say. A thing that is moved or let in gets a new number, so the index hears of it. When two orders speak of the same thing, the later one counts.

The writer takes numbers in rows of a thousand and notes the row before it uses it. After a power cut it goes on with the next row. None is used twice.

**The same thing twice** is found in the register, by source, place, id, version and the checksum of its text. The place is the conversation, the folder or the file. Another text under the same version stays beside the first, because what is not kept is lost. When a thing that is here comes with a further name, it comes in once more with that name, and both names open it. Of a row of T3, a file or a document only the newest version counts, and the one that came last is the newest. So a text that was changed back comes in again, though the register knows it. The text of a file that is known under another place, such as a second collection or a Workspace, is the same thing with one more place. So a file that was moved keeps its key. When one look finds the old text of a file in a new place, the file moved there, and what stands in the old place now is a new thing. The register says up to which number it is complete, and which number is the highest in each file. After a power cut the writer reads the records from there on and completes it. When a file holds less than the register says, because it was damaged, taken away or put back from an older day, the register of that area is made anew. What is gone is then unknown, and the computers bring it again.

**A conversation that came in twice** is joined when the index is made. The rows of T3 meet the lines of an agent's program by the id that T3 has of the conversation. Where T3 has no id of it, both stand. The copy in a thread that moved to another computer meets its original in the same way, because the copies keep their old times.

**Who wrote a message** is decided in `both/conversations`, by the first of these that knows it:

1. A row of T3 that belongs to a turn. T3 says whether the person, an agent or a program wrote it. The person's is only what came from the browser or the phone, with no sign of another thread, a script, a schedule or a guest.
2. The line of the agent's program. What the person wrote while the agent worked has a kind of its own there, `queued_command`.
3. What an older archive noted. The person by a `guess` is `probably the person`.

**A message that begins with the line `[from a program: …]`** is a program's, whatever the three say. So is a prompt typed in a terminal that an older archive had as a program's, because both look the same there. This can only take a message away from the person, so nobody has to vouch for it.

Otherwise it is `nobody knows who`. **A row that T3 calls the person's and that belongs to no turn proves nothing,** because T3 writes this into every message that it copies from another computer, an agent's too. Its original decides. **An answer in a question box is the person's.** It is an agent's when T3 names the thread that gave it. When T3 names none, the message that repeats the answer decides (below). An agent that answers as a browser does looks like the person in both, and that stands in "What still gets past this". Of a quotation with a comment the passage is the agent's, and the comment the person's.

**Some words T3 writes itself, in a message that it calls the person's.** Only a fixed sentence or the beginning of an id shows it:

| In T3 | What it is |
|---|---|
| the sentence for a message that has only a file or a picture, also behind `Ultrathink:`, which the browser puts there when somebody chose that | it says nothing. What was attached is the person's |
| the sentence of the button that lets an agent go on | a program's |
| what follows `PLEASE IMPLEMENT THIS PLAN:` | the plan, so an agent's |
| an id that begins with `async-answer:` | the answers of a question box once more. T3 0.1.18 writes one for every box, so it says nothing of its own. But after an answer from T3's command line only this message tells that it was an agent. So when the box names nobody, the answer is an agent's when this message says so, and `nobody knows who` when it does not say that it came from the browser or the phone. An older T3 wrote no such message. Where there is none and the box names nobody, the answer is the person's |
| an id that begins with `approval-feedback:` | what the person wrote beside a yes or a no, so the person's own words |

All of these, and every other sign of this kind, stand in one place, beside the forms of T3, with the version in which they were read. When a newer T3 words one of them another way, nobody notices until the comparison before a release.

### How long an agent's record stays whole

**Nothing is cut before the person has typed a number.** From then on the store looks once a day for weeks whose last day is older, and makes them anew without the middle of long results and the rest of the list in the design. A week is shortened once and whole. What arrives for a shortened week is shortened as it comes in. What lies in `older/` is cut only after `keep older`.

**What each time takes,** and how much of it is pictures that tools took, the store adds up for each week as things come in. On the first day the taker counts it before it brings anything. Files that came with a question in Front Desk belong to that answer, and stay with it.

**Of a collection's file the last text of each day stays.** The earlier ones of that day are left out when the week is packed, whatever time was chosen.

**The clock alone never cuts.** Things said on three different days after the limit must have come in as well. A clock that jumped a year ahead would otherwise shorten everything in one night, and that cannot be undone. So with 30 days chosen, 33 to 40 stand whole.

### Pictures made smaller

A PNG that an agent's tool looked at becomes a WebP of quality 80, and the original goes. In a sample that left 13 % of the size, for 0.4 seconds of processor time each. The port `smaller` makes one, and `files` puts it in the place of the original.

**Which.** The store goes by what names a file, and not by the file. The writer reads of all pieces of an area, with what is kept apart in it, which files they name. It reads on with each new piece, and from the beginning after each start. A picture is made smaller only when every piece that names it is a row of T3, and each time in the field for a picture that was looked at, `viewedImagePath`. So one that the person attached stays, one that another source names stays, and so does one that nothing names. A line that is damaged may still say what it names, beside its words: every checksum that stands there is never made smaller, and the others go on. When that cannot be read either, or a file cannot be opened, nobody knows what is named, so no picture of that area is begun. The log has one line for it. After an hour the writer opens those files again, for why it could not may have passed. `older/` is never looked at.

**One that the person gives later.** When a piece names a picture in any other way, and only the smaller form stands, the writer answers `no-file`, as for a file that never came. From then on `files` says of the original that none of it is there, until it came whole. Then that takes the place of the smaller one. The taker needs nothing new for this. When it has the original no more, the piece comes in without it. To all others `files` says of a smaller one that all of the original is there, so no taker sends it again.

**Its turn.** The store asks the writer for one step at a time, as for the counting, and behind everything else: not while a copy, the index or a delivery is under way or waits. The program runs at the lowest priority, and on one core. The writer only starts it, looks whether it is done, and puts the file in its place, so no step waits for a picture. After each one the store rests as long as it took, and a second at least. What came since the last good night goes first, so that its original never gets into a copy. Then the largest goes first.

**How one is made.**

1. The writer lays an empty mark beside the original, `<checksum>.tried`. A picture with such a mark is never begun again, whatever ended the work on it, a stop of the store too. So none ends the writer twice, and none is tried for ever.
2. It looks at the first bytes. What is no PNG stays, and so does one that is over the limits below.
3. It starts the program with the original open to read as its input, and a new file as its output. The program reads the PNG, makes the WebP, and writes it only when it is smaller than the original.
4. The new file is brought to the disk. Another run of the program reads it back from there and decodes all of it. Its width and height have to be those of the original.
5. In one step the writer reads on which pieces name the picture, for one may have come meanwhile, and looks that no copy is under way. Then the new file gets its name, and after that the original goes, and the mark.

When any of this fails the new file goes and the original stays. Which pictures there are is read only while an original stands that could become smaller. Should the writer end over such a step three times in a row, the store asks for none until it starts again. Killed between the two halves of step 5, both stand. At its start the writer then takes the smaller one away, and every half file, so the original counts and no night counts a picture twice.

**A picture may have been written to break its reader.** So what reads it can do nothing with what it finds:

- **It runs in a Node of its own,** a new one for each picture, `src/store/programs/pictures.ts`. Node starts it so that it may open no file but those of the release, write none, and start no program and no thread (`--permission`). What it reads and the one file it writes were opened before, by the writer. Node does not keep it from the network, and nothing in it calls there.
- **The PNG is read by our own code,** in TypeScript, and unpacked by the zlib in Node, piece by piece and never more than width and height allow. The code in WebAssembly, `@jsquash/webp`, gets only points that are already reckoned, and files that it made itself.
- **The limits:** 100 MB for the file, 16,383 points for a side, because WebP has no more, and 32 million points for all of it. What moves (`acTL`) stays, and so does what is interlaced, damaged or ends too early.
- **Memory** follows from the points alone. With `low_memory` the hardest picture of 32 million, noise with transparency, took 1.1 GB, noise without it 780 MB, one of text 570 MB, and one of a screen about 170 MB. None of it is in the writer or the store. It is begun only when 1 GB of memory is free, and 40 bytes for each point where that is more.
- **Time:** the hardest took 40 seconds. After 120 the writer ends a run of the program. A writer that ends or is stopped takes it with it. One that is killed outright leaves it to finish by itself.

**The program shows first that it works.** After each start of the writer, and after each picture over which the program ended without a word, it makes a small invented picture smaller and reads it back. When that fails, no picture is begun and none is marked until the next start, and the log has one line. Otherwise a release with a broken package would mark every picture as tried.

**Room.** At no moment is more than one new file here beside its original, and it is smaller than that. What the original took is free at once, for the copy has one of its own. On the disk with the copies the originals that the last good night holds stay until the next one, and that night writes the smaller ones beside them. So once an hour the writer reckons what the next night has to copy. Only when that and 1 GB more fit above the floor there, and 1 GB above the floor of the archive's own disk, does it go on, up to 1 GB of new files until it reckons again. While the folder for the copies is away it waits.

**In a night** a smaller picture is linked like any other attachment, under its own checksum, which stands in its name. It counts as one thing, as its original did, so the night lacks nothing. When it cannot be read and no night has it, the night takes the original that the one before has. Going back to a night from before brings the originals, without marks, and they are made smaller once more.

**The release before** does not know these names. It takes in and answers as always, and when something new names such a picture it has the original sent again, which then counts. And its nights lack the smaller ones. It holds a night against the last good one by totals alone, so once as many new files came in as there are smaller ones, its night takes the place of the last one that has them. The attachments have a form of their own in `release.json`, 2 from here on, and the installer says all this when it goes back.

**What an answer says.** `reading` tells how large the smaller form of a file is, in the area that is asked and never in `apart/`. What it was before stands in the piece. The line stands below the step of the agent, and only when a smaller form stands there.

**Switched on** it is by `pictures.txt` in `config/`, when it says `smaller`: no file, an empty one and any other word leave all whole, for the originals go for good. The writer reads it before each step, and before it puts a picture in its place. One that is no longer wanted then is dropped, and its mark too. The writer lays the file in one place alone: when an archive that holds nothing gets its first passphrase. So no update writes it, neither does going back to a copy, and one that was deleted stays so. As long as a computer has everything in the old places, nothing is made smaller.

### Room

There is one floor for each disk on which something of ours lies: the free room that the computer's card asks for, or 10 GB without a card. An index of a new form is made only when it fits above the floor. Below the floor the store takes nothing in, and the computers keep what they have. Deleting goes on, because the floor is there for it. A copy is begun only when all that it has to copy fits above the floor, and it looks again before each step. When other programs have taken that room too, a deletion waits before a file or the index is made anew, and the state says so. The forecast in the state comes from the last eight weeks.

What comes from an older archive stops earlier, at a number of its own ("An older archive").

## The index

**One program part reads the records and fills the index: the follower.** It goes by the numbers. Entries, words and the last number it read are written together, so after a power cut it repeats a step and loses none.

- **What commands and tools gave back** gets an entry and no words. A key opens it, and no search finds it.
- **What cannot be read** is tried three times, then left out and counted. After a start it is tried again, last of all, and not while an older archive comes in: only once nothing of that came for an hour. A step reads 512 of them or 4 MB. Measured with 21,000 of them among 150,000 invented things: 0.5 ms for each, and 1.6 ms with 64 in a step. Files with words take longer, so a step reads no further one once it has 512 KB of them. Measured with 5,000 invented files of 6 KB: 5 ms for each, and 1.3 s for the longest step.
- **Why something could not be read** stands beside it in the index: a picture, a film, a PDF file, an Office document, a packed file, another file, a long text, a message with something attached, a line of a conversation, or another thing. It stands in a table of its own, `lacking`. The table `left_out` holds how many there are of each, and the index keeps it with each row that comes or goes, so no question counts rows. An index of an earlier release gets both at the first start of the writer, which reads none of its other rows for that. Of what stood in it nobody noted the kind, until it is read again.
- **Made again.** An index may be deleted at any moment ("Where everything lies"). It is made again beside the old one, a step at a time and the latest weeks first. The old one answers until the new one lacks nothing. When there is no old one, answers say from which day on the index knows everything.
- **After a deletion** it is made again too, and after a move or keeping apart. SQLite overwrites the rows it deletes, but it leaves copies where it moved rows, and the beginnings of words. So the rows go from the old index at once, and a new file that never held them ends the deletion.
- **When a release brings a new form,** the new index is begun once it fits beside the old one above the floor. Until then the old one answers and gets nothing new, and the state and an answer that lacks something say that there is no room. Once it is begun, only the new index gets what comes in, and after an hour an answer says so.
- **In steps, because one step would be too long.** To write an index of a million things anew at once took 11 seconds on a fast disk, and the store ends a writer that is silent for a minute. Made again in steps it takes 70 seconds there and longer on a slow disk, and nothing waits for it. After a power cut it goes on where it was. After 20 steps in a row the store rests after each as long as it took, up to a second. So others get half of the disk, and more on a slow or busy computer.
- **What is owed is noted** in the index, with the number of the deletion. An index begun after that number pays for it and for all before it. What comes in meanwhile goes into both files. What is deleted meanwhile leaves both, and is owed once more. Shortening owes nothing.
- **Writing a file anew is one step**, and nothing else is done by the writer meanwhile: deliveries wait, questions are answered. When it may take over 30 seconds, at 100 ms for each MB of the file, the writer first says so and does nothing, and the store then gives that one step the time and a minute more. So a hung writer is still ended. Such a long step also waits while an older archive comes in, until nothing of that came for an hour. Measured on an invented index of 1.2 million things and 600 MB: 3 seconds to put its word index together and 4 to write it anew, so about a minute and a quarter for 13 million things of that size.

### By words

SQLite's own word search does the work. A text goes in with small letters and without marks on them. A word is cut to its stem by a list of endings, for Polish and for English, so "refunds" finds "refund". Titles, names, sources and days are words of their own kind, so a filter costs no more than a word, and `as-of` is a filter on the time something was said. An entry of `words` with several words asks for all of them in one entry of the archive, but for the little words, a fixed list for each language. The texts that hold those too come first, and `little-word` names them. A word that stands in very many texts counts only in the latest 25,000 of them. The place of a text among the words says the day it was said, so a filter by time looks up the moment only on a day of which less than all is asked for.

**What holds only some of the words** is looked for by the words as they were asked, so by their stems. Only where those find too few is all that begins like a word looked for too, for SQLite then reads every text with such a beginning, however few are wanted. A word with a hyphen, a dot, a slash or an underscore is the words it is made of.

### By meaning

**A model turns a text into a row of numbers, and texts that mean the same get rows that are alike.** The model is bge-m3 as F16, one file of 1.2 GB. It reads Polish and English, may be passed on freely, and runs in `llama-server`, the program of llama.cpp. None of this is built yet.

- **What is counted:** messages and documents. A message is one text, and its first 6,000 characters count. A document is cut into parts of 1,500 characters that overlap by 200, each with the document's name in front. A text that stands in an area more than once, such as a message that T3 and the agent's program both have, is counted there once.
- **What words alone find:** what a program wrote, what an agent's program puts in by itself, and an agent's message of up to 80 characters.
- **The release brings `llama-server`,** with its licence. The store starts it, with its log and its page for browsers switched off, because no text may stay there. It answers at a socket file. Where it cannot, it listens at 127.0.0.1 and asks for a key. The store makes that key anew at each start and hands it over in a file, because every program can read how another one was started.
- **The store fetches the model once,** from Hugging Face, as soon as the index has everything and the file fits above the floor. The request names the file and holds nothing else. Hugging Face sends it on to a computer that holds its files, so both see the address of the store's computer. The store calls nobody else, but for the Ollama that the person may name (below).
- **A file of the person's takes its place,** with `meaning on <file>`. It is copied into `model/`. A file from either side counts only when its checksum is the one in the release. Else it is deleted there, and nothing is started.
- **`meaning off` ends `llama-server`,** and its memory is free. The rows and the model stay, and a deletion takes its rows out as before.
- **A port, `meaning-model`,** has one question: these texts, which numbers? A row says which file made it and from which text, by their checksums, and rows of two files are never compared. It has a second side for an Ollama on another computer, with two questions: which bytes has the model there, and these texts, which numbers? No question goes there, and no text but to the address that the person named. Before that was built, no text went to another computer at all.
- **An Ollama that the person named counts in place of the store's computer,** which then starts no program for counting. The address and the name of the model stand in `orders.sqlite`, and the order needs the passphrase like each other one of the person. `store/person` takes an address without TLS only in a private network, and the adapter follows no redirect. Only the network keeps others from reading a text that goes without TLS.
- **It is held against known numbers first:** twelve invented texts, short and long, with numbers, code and names, whose rows stand in `store/search/domain/proof.ts` as the release's own `llama-server` made them. Below a likeness of 0.999 for any one of them nothing is taken, and an hour later it is tried again. The same holds when it has not counted them within four minutes, for then it is too slow. That happens before the first batch after each start of the store or word of the person, and when the digest in `/api/tags` is another one, which is looked at before each batch. A row then stands under the same mark as an own one. Whoever changes the model file makes these rows anew with `test/meaning/proof.ts`.
- **What Ollama is asked:** `/api/embed` with `truncate: false` and `num_ctx` 8192, as long as the own program takes, for else it would cut a text and not say so. What is too long is halved, as for the own program. When it refuses even a full stop, it is broken and not the text, so no text loses its turn for good. Its rows are brought to the length 1.
- **It gives way:** at most 16 texts or about 20,000 signs at once, and then a rest as long as they took. After more than three times the usual for their length, or a batch that failed, it is left alone for ten minutes. The usual follows slowly what comes, so a computer that stays slower is not left alone for ever. While it does not answer at all, it is asked every five minutes. `keep_alive` is one minute.
- **The store's computer counts** unless the person named another one, the latest things first. A small server counts less than one text in a second. It begins once the index has nothing left to read, what an earlier release could not read included. Before that it holds 512 places in a step against the index, with the same rest, so millions of them take minutes on a fast disk and not hours.
- **No question lists all that is not counted.** While nothing is, that is all it says. Later the store holds the places and the sum of each week, as the index keeps them, against the rows, and lists only the weeks it needs, the latest first, until it has the latest place that waits. A list of places without a word comes from the table in which FTS5 has a row for each place of the word index, because SQLite reads all of the index itself for a stretch of places: 2.9 s against 0.34 s for one week of 582,000 places.
- **The search by words never waits for it.** The program that counts new texts runs at the lowest priority and on one core. After each step it rests as long as the step took, so on an ordinary day it takes about half a core, and with 2,000 texts or more waiting it goes on without that rest. A question has its own program on four threads, so it does not wait for the counting. A question goes before the counting, and the counting is a step of the writer that comes after all others. It stops when less than 1 GB is free above the floor, so it never takes the last room from what comes in.
- **The hours of counting** are the person's to set, for a store on a computer where people work. A question is answered at any hour. What waits for the evening is named in a line, and the answer still begins with `Looked through`.
- **Rows can be brought in,** from the store's own computer only. An older archive that used the same model file hands over its rows, each with the checksum of its text, and the store takes those whose text waits to be counted.
- **To compare** a question with 300,000 entries, the store first looks at one bit of each number and compares the best thousand in full. The rows are copied with the records, because to count them again takes days.
- **A reader keeps the first bits and the marks of a week** until the week's file or its journal changes, so the next question does not read them again. That is 128 bytes and a number for each text, about 55 MB for 400,000 texts, in each reader that was asked by meaning, until it ends.
- **While the model is away,** or when it does not answer within three seconds, the answer goes out by words alone and says so. What is kept apart has no rows at all.

**One list.** The results by words and by meaning are taken in turn, and none stands twice.

### Before you ask

**The strict first heading** has no table of its own. When somebody asks, the store begins from what the person wrote, leaves out what cannot hold all the words, and holds each pair of neighbouring sentences that the person wrote, said or answered against the words, with all questions of the message they replied to and that message's last sentence. A single sentence stands alone. A message stands under the first heading when one such pair holds all the words but for the little ones. Words are the same when their stems are. The search by meaning is not asked. Five places are there, one of them always for the newest answer from Front Desk, and the rest is counted. So that it is found however many are newer, what was answered there is gone through first, by itself. The messages are gone through the newest first, and only until 200 are counted or 0.8 seconds are over. The count then says `more than`, and after the time the answer says that older ones may hold the words too. It never begins from all that has the words, nor sorts whole conversations, for both grow with the archive. Measured on an invented index of 13.2 million things, 583,000 places and 42,000 of them by the person: 9 to 11 seconds before for common words and less than one now. To read every conversation there takes 4 to 7 seconds, so of words that are common and seldom said together only the latest months are gone through in the time.

**The second heading** is the ordinary search with one thing before it. A reply of one or two sentences leads it when the words stand in the message before, and that message comes with it. It is found in the same pass.

**What counts there.** A message that T3 cannot tell from a paste counts, and the line says `typed or pasted`. A paste that T3 keeps as a file does not. Of a message with a quotation the comment counts, and the passage does not. What is only `probably the person` counts only under the second heading.

**An answer from Front Desk** counts with its question, and stands as `the person, answering`. Front Desk signs nothing, so nothing is checked here. An answer that an agent wrote there under the person's name stands as the person's ("What still gets past this").

- **It stands once,** whichever computers of its area bring it, and in the area that Front Desk names for it.
- **Words to the coordinator** answer no question, so they count alone.
- **How the taker asks for them.** On each computer for which a card gives such answers, it runs `front-desk answers --since <moment> --json` each minute. It finds the command by its whole path, in `~/.local/bin` or `~/.oma/bin`, starts it without a shell, with `HOME` and a fixed `PATH` alone, and ends it after a minute. It reads no file of Front Desk. A computer without the command brings none, and that is no fault. When the desk does not give them to this computer, `records check` says so in one line. What has a form that nobody knows is counted with what cannot be read.
- **From which moment.** The first time from the beginning, then from a day before the last asking. All is asked anew under other cards, after the archive went back to a copy, and when the desk says that it went back to one.
- **What is kept of each** is the mark, the person, the hour, the question, the proof and the end. An old signature stays there, and nothing reads it. What changes while the answer does not, such as who used it, is left out, so each computer brings the same text and it stands once. One that an older archive holds under the same mark stands once too.
- **Taken back or changed.** Of one mark the newest text counts, as of a row of T3, because an end can be undone. All of them stay in the records. One that was taken back before its agent had it comes with its mark and its hour alone, so a computer that brought it before lays the end beside the words that it remembers, which it does for seven days.
- **Words to the coordinator count in the area that Front Desk names for them.** An older desk names none. Such words come only from a computer with a single card. Else they wait there, `records check` counts them, and they come in once the desk names their area.
- **Not brought yet:** the files that came with a question or an answer.

**What was agreed for a whole Workspace** counts each decision by itself *(not built yet)*. A line in the `README.md` at its top names the file, usually `Agreed.md`, in the form that [House Rules](https://github.com/krzysztofdudek/HouseRules/blob/main/docs/design.md) sets in part 7. Of what came from a Workspace above, under `## From above`, only an entry that says exactly `Taken:` counts. So a slip may hide a decision that was taken, and never brings back one that was refused. Without that line nobody guesses by a file's name: there is no such decision, and the files are found like any other.

### How far it looked

The first line of an answer is worked out from what the store knows, never from the result, and never from what the index says of itself.

- **The time.** With each `beat` a taker says up to when it has looked through its sources and brought what it found. The store notes its own time for that. The time in the first line is the earliest of these over the computers in touch that bring for this area, once the follower has read what they brought.
- **How far the index is, the reader finds out at each question.** It holds the last number of each file in the index against the one in the register. A full disk, or a writer that ends at each step, may keep the index from noting even that something is missing. The register is another file, and nothing is `here` before it stands there. When the two differ, the time in the first line is that of the last thing the index has, and after an hour the answer says `Looked at part`.
- **Away.** Without a word a computer is away after an hour, and stays only that. What the store heard last is kept over its own restarts: up to when that computer had brought everything, and whether its T3 could be read. So the line says what may be missing: what came later, what came after an earlier moment, or some of all of it. None of that is a gap while one computer of the area is known to have had everything up to some time. With none, the same lines are gaps, and the time of the first line is the latest last word of those computers. Nothing here starts or wakes a computer. The computers ask the store, and the only one of them that the store asks is the one with the Ollama that the person named, over HTTP at its address.
- **The gaps** are a list: a refused computer, a missing source, T3 that cannot be read, an older archive on its way, a damaged week, an index that is behind, a loss, words that wait because it is in doubt whose they are ("The taker"), and each thing that came and is not searched. Each has its `reason` or `note`, and an asker hears those of its area. What no card names is no gap, and neither is what has no folder or is of an area that does not come here.
- **What was held outside T3** is no gap. The number comes with the `beat`, and stands only where nothing was found.
- **No question reads all of the archive.** What it takes from the register is found by an index of it: the highest number of each file, the next thing of a file, one thing by its number. While an index is made for the first time, the share that is done is the places of its words, which it sums by week as it is written, held against the highest number in the register. Things have one row of numbers, so no fewer have come: the share is rough, and with several areas smaller than the truth.
- **An error is a third kind of answer.** A reader that fails, a file that cannot be opened and a refusal of SQLite become `Nobody could look`.

## What is handed out

A question takes these steps:

1. `records` finds the conversation it runs in, asks the taker for that conversation's area, and sends the question with the asker's day. When T3 runs the conversation, it sends T3's id as well as the program's. `records` waits 15 seconds for the area, because a busy computer answers late. When the taker does not answer, `records` says `Nobody could look`, with `failed`, and `records check` waits as long and then says what mends it.
2. The store checks the key, asks `mayRead`, and hands the question to the reader of that area.
3. A reader looks. After five seconds the asker hears `late`. The reader goes on for up to 30 seconds and keeps the answer for two minutes, in case the same question comes again. A question that waited for a free reader and was asked again meanwhile keeps its place. `records` asks again by itself, five times in all, so about 25 seconds pass before it says that nobody could look.
4. The reader notes which conversation gets which keys, and only then lets the answer go. When it cannot note it, there is no answer. The note also knows whether this conversation was told already that the archive needs the person.
5. The answer travels as data and as finished lines. `records` prints the lines. It words one itself only when the store is away, too old, or has no key for this computer.

**While harbor is off** `records` has to say since when, what waits, and until when there is room. The taker writes that into one small file in its folder, so `records check` can also tell when the taker itself is gone. There it also notes when harbor last took something from here, or had all of it. An answered `beat` is no sign of that, because a store with a full disk answers too. And it notes since when something waits that harbor was offered and did not take.

**Words from outside travel wrapped.** A title, a name, a file's name, a text: whatever somebody else chose is a value of its own kind from the moment it is read out of the records. One file takes it out, puts it between the marks and drops the signs that move a cursor, colour a line or turn its direction, also where the person reads it. Otherwise a title could write over the list before a yes. An error of the database is never printed.

**A key** is made once, from the first place of the thing, for a file its first text as well, and a secret of the archive. The piece notes it. So a new `Plan.md` beside one that was renamed gets a key of its own, and a key says nothing about what it opens. After going back to a copy the same thing gets the same key again, because the taker keeps the first text until `safe`. It has ten signs, so a million things share none. The name another tool gave a thing, and a key of an older archive, stand in the register too.

**A page** ends after 12,000 characters. `next` is noted beside what was handed out: the conversation, the last entry given, and where the end stood at the first page. So a deletion in between shifts nothing.

**The files of a conversation** come with the answer to `records files`. `records` lays them into a folder of its own in the person's home, so that no Git picks them up. The taker removes them after a day, or at once when an order to delete comes.

**The assistant alone can ask whether something was handed out:** `given`, with a key and a conversation. A key that this conversation never got, one that never was, one deleted and one kept apart all bring the same plain no. When nobody could look, the answer says that.

**Whether `records` runs inside an agent's program,** the port `caller` tells from the programs above it. `records open` and `records passphrase` then refuse, and `records check` names no folder. All three do the same without a terminal, because an agent may later read what a timer or a script printed.

### The plugin

It lies in `plugin/`: the skill of the design, the start of a session, and what each agent's program wants to read of a plugin. Each program fetches it from the public repository with its own command. Our installer changes no settings of theirs.

- **The start runs `records hello`.** That asks the taker on this computer, and never the store: which area this is, whether this computer may read it, and whether the thread works for another one. The taker knows the first two. For the third it looks at the thread's own row in T3 at that moment, because a thread that has just begun stands in none of its looks. `records` prints the three sentences, or nothing. The command gives its own process over to Node, so whoever ends it ends all of it.
- **When `records` is missing, fails, or says nothing for five seconds,** the start ends it, and looks whether `data/` holds the store's key, or `~/.local/share/records-room/` does, because the plugin and the release come in at different times. If so it prints one sentence, and otherwise nothing. When the start had to end it, the sentence sends the agent to look itself, and else to the person. The hook files give the start ten seconds.

## Deleting and moving

| Step | What happens | What the person sees |
|---|---|---|
| 1 | The writer collects the thing, every copy that was handed out, the copies of those copies, and what agents wrote after they read it. Nothing changes | the list before the yes |
| 2 | The yes writes the deletion down: its number, and marks for all that goes. From here on nothing with these marks comes in. The readers of the area are ended, so none still holds the thing, and new ones begin with the list | `This is deletion 7` |
| 3 | The index drops the entries, words and rows of numbers, also in one that is being made. The keys stop opening | |
| 4 | The files of the records and of the numbers are made anew, then the index | `Nobody can find or open it any more`, when it takes longer than a minute |
| 5 | The proof: each new file was held against the old one and the list. The new index was begun after the deletion, has none of its entries, and the old one is gone | `None of it is left in its files` |
| 6 | Each computer that works for this area or may read it hears it with its next `beat`. It throws away what waits there, removes laid-out files, and tells the tools that gave the thing | one line for each computer |
| 7 | The nightly copy goes with the next good night, and the second place is cleaned when it is connected | the date |

- **A copy that was handed out** is found twice over: by the note of who got which key, and by the line `[records:from …]` in the result that the agent got. That line is read on arrival too. So a copy that comes in days later, from a laptop that slept, stays out as well.
- **What agents wrote in their own words** after they were handed the thing is listed, first what shares its rarest words. The store cannot know whether a sentence came from there, so it deletes none by itself.
- **A mark** names a message by its own id, a conversation by the ids that its program and T3 give it, and anything else by its place. The copy of a thread on another computer goes with it, under its own id, also when it stands in another area. The writer looks in every area for messages with the same text and the same time. Of a conversation that went from one area to another both parts go. The list before the yes names each area, and each gets its marks. The checksum of its text is a mark of a file or a document as well, so it stays out under another name and from another folder. A message of T3 is marked by its text and its time together as well, because its copy on another computer has another id. So is a message without an id. The text alone never is, or one deleted "Yes." would keep every other out. So a conversation stays out when its program copies it into a new file, and when T3 offers it a day later. The mark also says up to which line. What is said later comes in as a new conversation. Marks are made with a secret of the area that never leaves the store, so the list tells nobody what was deleted.
- **The marks of an older archive** join this list before anything else of it is taken: the checksums and ids of what the person had it forget, as far as it still knows them. The store puts them through the secret of the area, like its own, and one without an area holds in every area. From then on they hold against every source, the older archive's own raw files too. A mark deletes nothing that is here already. That waits for the person's proof, because no program may delete by sending marks. `older undo` leaves the marks.
- **Each computer keeps the orders of its areas,** and gives them back to a store that went back to a copy. Each order has the store's signature and names the order before it. The store takes back only those, and it sees when one is missing. So an agent that can open the taker's folder cannot order a deletion or shut out a computer. It could empty the list, and the words before a restore name the computer whose list counts.
- **Out of reach** are the files of the agent's program, the thread in T3, the folder of a collection, Front Desk, and an older archive while it stands. Until when an agent's file stands there, the list reckons from what each `beat` says.
- **A week that cannot be read** keeps its deletion open until it comes back.
- **A deletion ends** when each step is done. It also ends when the person takes back the key of a computer that never came, or drops a second place for good. Then it names what was never reached.

**Move, put apart, let in** take the same steps with another goal: step 4 writes the thing into the other folder first, and only then makes the old file anew. A power cut in between leaves it in both folders, and the order of step 2 says which one counts.

**When the thing came from another tool** that says `deletes` of itself, that tool starts the deletion, with the person's proof in the message `order`. The first call returns the list with its number, and the second carries that number as the yes. For every other thing the deletion starts here, also when no computer has that tool any more.

## Copies

```
copies/
  closed/<checksum>       each closed file and attachment, written here once
  184220/                 the night, under the number the counter had: links to the closed ones, the rest copied
```

**Each closed file has one real copy.** When a file is closed or made anew, the store writes it a second time under `closed/`. A night's folder only links to it. So a night costs the open files, at most a few hundred megabytes. All copies together take about as much room as the records. Links to the records themselves would protect from nothing: a link is the same file.

`config/copies.txt` may name another folder for this, such as one on another disk. The store never makes that folder, because an empty one would lie in its place while the disk is away. While it is not there the copy fails, and the state says so.

**One night is kept, the last good one.** At 03:10, or within an hour after the computer is back:

1. The state is copied first. It says how far each computer is, and whatever is copied after it holds at least that much. What it holds beyond that is offered again after going back, and recognised.
2. The writer copies the open files itself, in short steps, and takes deliveries in between. No file is packed meanwhile: packing looks at one file in a step, and waits while a copy is made. When the writer ends over a step, the copy is asked for again after five seconds, three times in all, and then in an hour. A copy that was begun and that nobody is at counts as failed in the state, and is due again. The closed ones are linked as they stand now. Of a file of the records that cannot be read it takes what the night before had, and the state names the week.
3. The orders of the person are copied last. So a deletion from the minutes between is known when somebody goes back to this copy.
4. Everything new is read back. `copy.json` is written at the very end, with the date, all checksums, and how many things of each area, computer and month there are. A folder without it does not count. After going back its checksums count, and not those of the state.
5. **The new night is held against the one before.** Where it has fewer things, the state has to say what took them out: an order of the person, or the packing, which leaves out the earlier texts of a collection's file. It notes that with each file made anew. Without it the new night does not count, the one before stays, and `copies accept` shows what is missing before it asks for the passphrase. Until that yes no later night takes the place of the one before, however much newer came in: each file of the one before is held against the same file, and a night that still lacks something says so again. Only once it is all there again does a night count without the yes. An attachment that only moved between its area and what is kept apart in it is no loss, in either comparison.
6. Only now the night before goes, and after it the closed files that nothing names any more. When a step before fails, the night before stays, and the state says so. What was copied until then goes first, before anything is noted, because on a full disk no note could be written and no writer could start.

What lies in `older/` is left out until somebody types `copies include`, because the older archive is its copy so far.

**A fault that nobody noticed before the next night** is then in this copy too, and only the second place still has the older state. **Once a week** every closed file and its copy are read against their checksum, some each day. When one is damaged, the other takes its place, and the night is linked to the good one. Only when both are, the state asks for the second place.

### The second place

It holds what a night holds, of its latest day, and is held against the copy before in the same way. The orders are written first and `copy.json` last, after everything new was read back. Pulled out before that, the disk still holds the copy before. Once the new `copy.json` stands, the files that nothing names go, and with them what was deleted. Each time the disk is connected, the part of it that was not read for the longest time is read as well, so a week that rots there is noticed before it is needed.

**A folder on the store's own disk is refused.** The store looks which disk lies beneath each folder. When it cannot tell, such as for a folder that a cloud holds, it says so, and the copy does not count as safe.

### Safe

`safe` says that everything that was in the store by some time lies in a copy that was read back, on the second place, or without one in the nightly copy. There is no second place yet. The store counts the nights it begins and tells time by that count, not by the clock, which somebody may set back. With each answer to a `beat` it says three things, as its writer last saw them. The writer tells them anew after each step of a night and each yes of the person, and with each beat for the next one, so no beat waits for it. A night is named safe only when the writer looked within the last three minutes, so a computer that speaks after a long silence hears it with its second beat:

- **How many nights it has begun.** What was in the store when it said this is in every whole night with a higher number.
- **Which night is safe:** the number of the last night that counts and is whole, and only while the very copy that this night made is there and is the one that counts. A night is not whole when it took a file from the night before, could not read all of one, or lacks one. With the folder of the copies away, or that copy gone, no night is safe.
- **A name for the last time something may have been lost.** A night that counts and is not whole, and a lacking one that the person accepts, give it a new name and take `safe` back until a whole night after them. So does mending the file `state.sqlite`. A night that lacks something and waits for a yes gives it a new name at once, for the loss is there already; the night that counts stays safe while its copy stands.

A night that failed changes none of this. Until a taker hears of a safe night for a thing, it keeps its own copy, and a tool keeps its own thing. What it heard holds until its next `beat`: after one that failed or named nothing, it lets nothing go.

**What a taker lets go.** It notes in a batch what the store has: of each copy of a thread so many bytes, and each fetched file of which the store says that it has it, for a row may have gone without its file. A file of an area that this computer may not bring any more cannot be asked about; it stays, and the others go on. The next `beat` gives the batch the count of nights. Once a night with a higher number is safe, the taker lets go:

- **A fetched file,** whole.
- **Rows of a thread** from the beginning, as far as each is a row that T3 on this computer still has. At the first that T3 has no more, or that the store could not take, it keeps that one and all behind it. Of a thread that was deleted it keeps all, and while T3 cannot be read it lets go of no row.
- **Conversations of Claude Code** that were held outside T3 it keeps. Claude Code deletes them by itself after some days, and they are small.

**After something may have been lost** a taker hears another name than before. It cannot tell what is gone, so of every thread it keeps for good all that it had sent until then, and what follows, and it drops its batch. Fetched files it asks the store about anew, and lets go those that the store still has, after a later night.

How far each was sent stays, and the marks of the rows, so nothing comes twice. The room goes back to the disk a few megabytes at a time, at most 128 MB in one look after all is brought, each step a small journal of its own. So the floor of free room holds also the first time, when gigabytes go, and the bringing goes on. A store of an earlier release says nothing of this, and a taker of an earlier release does not look for it, so with either nothing is let go.

### Going back

1. The copy is checked whole, and the room for the records once more. Then it is laid beside the archive that stands, and takes its place. The old one stays for a day, or until the next deletion.
2. **What the person ordered does not go back.** When the orders that stand can be read, they go on: the passphrase, the keys, deletions, moves, what is kept apart, the time for whole records. They are carried out on what the copy brought.
3. The archive gets a new random name for its life, and says it with each answer to a `beat`. A taker that hears another name than before does not know what is still here, so it offers again all that it has. Of what it let go it reads again what it still can: the rows that T3 still has, with the files they name, and the files of Claude Code that still stand. The counter goes on above the highest number that a file or an order names.
4. Each taker hands over its list of orders, and they are carried out before anything it brings. The state says up to when each list goes.
5. The register and the places are made again, then the index. Until the first two are whole, `bring` gets `later`. Until the index is, answers say `Looked at part`.
6. What nobody can bring again is written down as a loss, for good.

**What cannot come back.** What a taker let go lies in the store and its copies alone, and without a second place the copy is on the same disk as the archive. When that disk breaks, or the folder of the copies is deleted, what the computers let go is gone, except what T3 or a file on a computer still has. The same holds for whatever the archive loses later of what was let go: a night that lacks it waits for the person, and once they accept it, the copy that had it goes. The store tells the takers of a loss only when a night sees one, and a night sees what it cannot read and what is fewer than before; something gone among more that is new is not seen. A loss from before the computer of the archive said any of this is known to no taker. A file that was let go and that has since been changed or removed does not come back: its row then says that it is gone.

**Its own two files alone.** Without `state.sqlite` or `orders.sqlite` the writer does not start. Missing, empty and damaged are the same, once something has come in. A stand-in speaks in the writer's place: it answers each delivery with `later` and each question with `broken`, and tells the person what cannot be read. `restore` then brings back only that file, and all else stays as it stands. For the orders it asks for the passphrase of the night, because no other can be read. A key that ended since the night counts again, and nobody can say which one that is, so the words before the yes say it in general. Once an hour the stand-in looks whether the file or a copy is there again. Without a copy anywhere nothing mends the archive yet.

**On a new disk** this is done on the store's own computer, right after the store was installed there. The other computers trust only the key of the old store. The new store takes that key out of the copy first, with the keys of all computers. Within a minute those in touch call again and say what they know of orders, and only then the person is asked for the yes.

One week can be fetched alone, `restore 2026-11-23`. All orders are carried out on it before it takes its place, and the archive's life gets a new name, as after a damaged open file.

## The taker

| Source | Its kind | What it reads | Which computer brings it | What tells two versions apart |
|---|---|---|---|---|
| T3 | `t3` | its database, and the files that it names | each, its own | the time T3 gave the row |
| Claude Code, Codex, Copilot | `claude-code`, `codex`, `copilot` | the files of the conversations that T3 does not know, once, on the first day | each, its own | a line never changes |
| documents that an agent opened | `documents` | the text of the document | the one where it was opened | the checksum of the text |
| a collection | `collection` | the folder or the files that somebody put in | each, its own | the checksum of the text |
| a Workspace | `workspace` | the newest text of each file, with its commit | the one its card names | the checksum of the text. The one that came last counts, because a commit has no order |
| Front Desk | `front-desk` | the answers with their questions and files, and the words to the coordinator | each, all answers of its area | when it was changed or taken back |
| another tool | by what the thing is, below | what it offers, in the words of [handing-over.md](handing-over.md) | the one the card names for that kind | the tool's own version |
| an older archive | `older` | all it has, in the words of [older-archive.md](older-archive.md) | the one the card names for it | the older archive's version |

**The kinds of another tool.** What it offers as a `message` is of the kind `teams`, a `mail` is `mail`, an `event` is `calendar`, and a `meeting` is `meetings`. An `answer` that the person gave it, and what it `handed` to an agent, are `assistant`, whichever tool it is. There are no other kinds, and a new one comes with a release.

**What a tool brought is read as an older archive's is,** by `handedLine`: who wrote or said it, when, under what title, and in which chat or thread. What a tool noted that it handed to an agent gives no words. Its chat or thread is written in the index as an older archive writes it, so the two are read as one. Of these five kinds the id counts within its `from`, wherever a text of it stands: so a higher version replaces the earlier one in another chat too, what is taken back without naming a chat goes, and a tool's thing stands in place of the same one of an older archive. An attached file is not looked into, and the thing counts among those that could not be read whole. An index that an earlier release made has these things as unread, and the writer reads them again after its next start.

- **It looks each minute** at what has grown, and reads on from the last place. A file that was cut or written anew is seen by the checksums of its beginning and of the last piece that was read, and read from the start.
- **One text of a file at a time.** A delivery never holds two texts of one file. A text that was sent is offered until the store answered `here`, `unreadable` or `too-long`, also when the file has changed back meanwhile, and only then the next text of that file goes. After `later` and `not-yet` it waits too. Otherwise a delivery that is sent again would bring older texts back as the newest.
- **It only reads.** It opens a database of another program where it lies, only for reading, in steps of less than a second, never holds it, and tries again when it is locked. A database without a journal beside it belongs to a program that is closed. It is opened as one that nobody changes, because SQLite would otherwise lay files there. One with a journal is opened as usual, also after a crash, because its newest rows stand only there.
- **Another tool on the same computer** puts down one file that says how it is started. The taker starts it, speaks with it in lines and ends it. It gives it an environment with `HOME` and a fixed `PATH` alone, so nothing of the taker's reaches a program that is not ours. For each source the store counts what was offered, what is here and what could not be read.
- **One computer for each source that a card names.** Two takers on the same Workspace would each declare the other's files gone.
- **No word leaves for an archive that may not have it.** The answer to each `beat` names the areas into which this computer may bring. The taker sends words and files of these alone, and it names no other area to the store, not in the `beat` either. `records` does the same with a question: when the store did not name the area as one to read, the question stays on the computer, and the answer is `not-allowed`. Before the first answer nothing is sent, and a store that names no areas gets nothing.
- **Of what stays here the store hears numbers,** one for each reason (design, section 7). It hears no name of a folder, an area or a conversation. Folders and times stand in the taker's note on this computer, for `records check`.
- **Whose a folder is, it finds out from the cards and from Git's files.** It reads `.git` and the settings of the repository itself and starts no program, because on a Mac without the tools of a developer `git` opens a window. From a worktree it finds the repository that this one was made from. Of a folder that is gone only the path is left, and that counts when it names a repository on a card.
- **When it is in doubt whose a conversation is, it waits.** It is in doubt when two cards claim its folder, or when a link in a client's folder leads to it and no card names it. It is in doubt beside a card that cannot be read, or that names something nobody can look up here: a folder with a `*` or without its whole way, or a repository when Git's settings do not tell. And it is in doubt when nobody can look at its folder any more, no card names it, and a client's card stands here. What lies in an area's own Workspace is beyond doubt. When the folder is gone and every card can be read, the reason that is told is the folder, and no card.
- **The person settles many at once** with `records open waiting`. The taker makes the list, because it alone has the folders and the words. `records` asks for it at the taker's socket and shows it only where `records open` may run. The store proves the passphrase, in the same way as for the state, and hears nothing of the list. Then the taker gets the conversations and files that were shown, with one area for them or with the word that they stay, and notes that beside each.
  - **What it noted counts** behind an area that the store has named, and before all cards. Into an area a conversation goes only when the store lets this computer bring there.
  - **The taker itself refuses** an area for more than one folder in one answer, and for a conversation that it did not show. A folder that a client's card names it gives to that client alone, also when only a link in a client's folder leads there. Before it notes a word it looks at the cards and the folders once more. When they say something else than the person saw, it notes nothing.
  - **A folder that two cards claim** it gives only to one of their two areas, and the list names both *(not built yet)*. So far it may go to any area for which the store lets this computer bring.
  - **Folders stand together** when more than three of them lie in one place. For one that is gone, the place is the nearest folder above it that still stands. So the code needs no list of temporary folders.
  - **A row that waits for the sake of a file** is shown under the folder of that file, with a line for each file. When the file is given to the area of the row, it goes along. With any other answer the row goes without it, for good. The word is noted for each file that was shown. A file that a later row names waits for its own word, also at the same path, because another one may lie there by now.
  - **It keeps the copies** of what stays, so the person can still think again. A taker that is set up anew asks once more.
  - **A program that runs under the person's name** could say the same at the socket, as it could write a card. Two areas on one computer are held apart by that computer alone (design, section 6).
- **A file that an agent chose, to look at or to write, is judged by its own place.** When the card of another area names that place, the row goes without the file and says so. The taker notes where the file lay when it fetches it, so it can still be judged when its folder is gone. When nobody can tell whose the file is, the row waits, because what a row says of its files is said for good.
- **The cards count once they stood the same at two looks in a row.** A card that somebody replaces is gone for a moment, and by the others alone its conversations would go to another area.
- **A client's card that was taken away goes on naming its places.** Otherwise a client's folder would become the person's own by that. The taker notes what each client's card names, and nobody brings anything for one that is gone. It counts until a card of the same name stands there again. Until then a conversation without a folder waits too.
- **The row of a thread waits after a move to another area,** because a title that was given in the first one may tell what is done there. It waits as long as one of these is the same as before the move: title, branch, worktree, pull request, issues, group or tags. What is empty does not count, and neither do the branches `main` and `master`. The messages go meanwhile.

**What it keeps.** The taker makes a compressed copy of all it reads itself and keeps it until it hears `safe` ("Safe"), which for conversations held outside T3 it does not act on. Of T3 that is one copy for each thread, with its rows as lines, and the files that it fetched. So a thread that is deleted there loses at most its last minute and what an agent had not finished, also while the store is away. Another tool keeps its own things until then. At the floor of the card the taker first lets go of copies that are in the store and whose original still stands, then of rows that T3 still has. When that is not enough it stops, and `records check` says from which day on something will be lost.

**Documents become text where they are found,** because an agent may delete one a minute later. A PDF goes through pdf.js, a Word or PowerPoint file is unpacked by our own code, and text is taken as it is. The document reader is a Node that may open no file and start no program, so a broken document does not stop the taker. A document written to break out of it would find the person's account behind it. A scan has no text, so the document is kept with its name, and only the name finds it.

**The taker is started anew** when somebody names the computer or joins it, because it reads both only at its start. It holds the limits of its memory itself. Started without them, it starts itself anew in the same process, so no installer and no test has to know them. `src/both/limits.ts` does that, and it alone sets a variable for it.

### T3

- **It reads the rows of threads, messages and entries.** It asks first which threads have another time than the one it noted, and then for the rows of each that do. An earlier time counts too, because somebody may have set the clock back. A row that T3 is still writing waits for a later look. When it has stood unfinished for an hour, it comes as it is. One with more than 10 MB is not read, and counts as too long, because no delivery could take it.
- **Where a thread began, and when it got another project or folder,** stands in two tables. T3 cuts its journal, `orchestration_events`, but never the first entry of a thread, and the taker reads nothing else of it. The commands stand in `orchestration_command_receipts`, where T3 deletes only those of its old form. Both belong to the look at the form. The taker asks for the changes of each thread that is new or another one now. The first entry and the whole list it reads only when there was a change, because that takes longer. In which project it saw a thread last, it notes only after a look that went through the whole thread. Until then T3 alone says where the thread began. When somebody gives the lost folder of a project a new place, T3 notes a change for each of its threads. Their ids begin with `repair-project-directory-session:`, and they do not count.
- **A row comes in as it stands,** all its columns as one line of JSON. So a later release can read more out of it. Beside it stands what T3 says only in another row: that its turn was taken back, or who answered this question box. When that changes, the row comes in again, to the area where it stands.
- **The form is looked at where it is used, and nowhere else.** Before each look the taker asks SQLite whether every table and column that it reads is there, with the type it knows. When one is not, it reads nothing and says so. All other changes of T3 stop nothing. A word inside a row that nobody knows makes that row strange, and no other.
- **The second sign** needs no program's form. The taker looks at the times of the files that belong to T3's conversations. When its looks have seen them grow for an hour, and no new row in T3, then T3 has stopped, for this whole computer. The next new row ends it.
- **What T3 only names is fetched in the same look:** the rest of a long result, a long file that an agent wrote, a picture that it looked at, and what the person attached, which lies under its id in a folder of T3. Such a file is opened without following a link and without waiting, so no pipe holds the taker up, and what opened is held against the path that was checked. A file that was changed after the time of its row is another one by now, and counts as gone. One that looks like a key, or has more than 500 MB, is not fetched.
- **A cut result is known by what T3 writes beside it.** A path names the file with the rest, and a `null` says that there is none. T3 0.1.18 writes neither where nothing was cut, also for a result of 30,000 characters or more. So a long result without the field counts as cut only while no row of this T3 had the field, as with an older T3. The taker keeps in its note what the rows told last, over a restart and an update of T3.
- **What T3 does not know is counted:** a conversation in the folder of an agent's program that no thread of T3 names. On the first day it is brought. Where no T3 was there for a whole day, all of them are brought, this once. When T3 comes later, both meet by the id of the conversation.
- **T3 that was read and is gone** stays a trouble until its files stand there again, or somebody types `records t3 rest`. `records` says that at the taker's socket, and the taker notes the moment. The note ends when the files are back. The first day does not begin again by it, so the conversations held outside T3 stay out.
- **T3's settings** are looked at for the switch that deletes old commands and results.

### Collections

- **The taker keeps the list:** name, area, folder, who put it in and when. `records` asks for each change at the taker's socket. What somebody adds waits there until the person has proved it at a terminal of their own and said yes; the Workspace, which a card names, waits for nothing. The list goes along with each `beat`, so the state and the other computers of the area know it.
- **It counts before it takes anything:** how many files, how large, which look like keys. Above the limits of the design it waits for the number that the person types.
- **Once an hour** it looks at the size and the time of each file and reads the ones that changed. A folder that cannot be opened removes nothing from the list, and neither does a disk that is not connected.
- **Under Git** it asks Git which files there are, and leaves out what Git leaves out.

## An older archive

Its program is started and asked by the taker, like another tool. What it offers goes into `older/` of its area, in the form of all other records. So the nightly copy can leave it out, shortening passes it by, and `older undo` takes that folder away and nothing else. What T3 brought as well stands in both, and the index shows it once.

- **It leaves more room free than all else,** because it brings in days what otherwise comes in years. The number stands in `~/.oma/records-room/config/older-floor.txt`, in GiB, and is 45 without that file. The taker asks an older archive only while 4 GiB more than that are free: 2 may lie unpacked in the store, and as much again is needed to pack them. The store looks as well and takes nothing of it below the number. When something else than a number stands in the file, nothing of an older archive comes in, because a slip there could fill the disk.
- **Without an area a conversation is not taken.** It waits in the older archive, and the store hears nothing of it. The taker on that computer notes of each its id, kind, program, folder, title and time, also of what stays behind, and beside that the last proposal, as ids with their areas.
- **At the taker's socket** `records` asks for that list, without folders and titles for an agent. For `records open` it asks for all of it, and only after the store has taken the passphrase. An agent that opens the taker's folder itself reads the titles there, as it can in the older archive.
- **The file of a proposal** `records` reads through a port of its own, `proposal`, up to 1 MiB. It checks the form, and the taker checks the rest: the groups, the ids, and with `mayBring` the areas.
- **The yes is an order** with the ids and areas that stood on the screen, and nothing else. Before it goes, `records` asks the taker whether the proposal is still the same. The store asks `mayBring` once more for that computer, takes all of it or nothing, and keeps it among the person's orders. The taker gets it with the next `beat`, asks the older archive at once for the numbers that waited, and names all ids with their areas in each `kept`.
- **The lists to compare by have a program of their own,** `lists`. They check what the writer took in, so the writer does not make them. The program opens the files of `older/` itself, as a reader does, and reads each piece anew. What the register or the index says of a piece does not count. A field that the taker laid beside a thing as a file, because it was very long, gets no line as a file.
- **It holds nobody up,** also with twelve million things. It gives itself the lowest priority at its start. It reads in short steps and lets go of each file in between, because the journal of an open file cannot be cut while somebody reads it, and a deletion waits for that. It reads up to the number that the counter had when it began. When a file was made anew meanwhile, it goes on in the new one.
- **It sorts in parts,** which it lays beside the lists and removes at the end, so its memory does not grow with the archive. The lists get their names together, when all are whole. `lists.tsv` is deleted before that and written after it, with the number of lines and the checksum of each. When the disk with that folder comes down to the floor of the older archive, the program removes what it wrote and says so. The program that compares keeps to the same floor.
- **The store starts it for its own computer alone.** The writer says first whether the key is that of this computer, and whether the passphrase was given. The program gets no leave of the wall, because it goes over all areas. So no word of a thing stands in the lists, and the store hears only times and numbers of lines. It makes one set at a time, and `records` asks until that is done.
- **Without the passphrase it does not open `apart/`.** It says one fixed sentence about that, the same whether anything lies there or not. With the passphrase the lists are whole, and it says how many things of each area are kept apart.
- **It needs the records and not the index,** so the lists may be written before the index has read all of `older/`. Whether the search finds the same is a line of its own in [older-archive.md](older-archive.md).
- **Whether the older archive may go, no code decides.** The list for that stands in [older-archive.md](older-archive.md), and people go through it.

## The code

One repository, all in English, in TypeScript that Node runs as it is. Node brings SQLite and TLS. A release holds Node, two packages, pdf.js *(not built yet)* and `@jsquash/webp`, and `llama-server` of llama.cpp for its system *(not built yet)*, each with its licence, in one file with one checksum. The script that packs it holds Node, `llama-server` and what it takes of `@jsquash/webp` to checksums that stand in the repository. Of that package only the still encoder and decoder go along, under `node_modules/` of the release, where Node looks for them. The packages have to be there, so `npm ci` comes before the packing.

```
src/<side>/<part>/
  domain/        what is known and decided
  ports/         what is needed from outside, one port in a file
  use-cases/     what somebody asks for
  wording/       the lines a person or an agent reads
  adapters/<port>/   the real sides
  offers.ts      what other parts may use
src/<side>/app/          one file for each program: what it does, put together from ports it is given
src/<side>/doors/        how a call from outside enters
src/<side>/programs/     what ships
src/both/database.ts     opens every database
src/both/json.ts         reads JSON as something nobody has vouched for
src/both/limits.ts       starts a program anew within the limits of its memory
src/both/places.ts       says in which folders everything lies
install/                 the installer, the services, and what packs a release
plugin/                  what agents' programs fetch: the start of a session and the skill
.devcontainer/           the one small file that says where builds and tests run
sim/                     the simulator
test/                    the tests
```

**Three sides.** `store`, `taker` and `asker` may run in different versions. So they never use each other's code and meet only in the messages. What more than one of them needs stands in `both`.

| Part | What it does | Its ports | It uses |
|---|---|---|---|
| `both/faults` | what only a defect can cause, and the log | `log` | |
| `both/time` | time and chance | `clock`, `chance` | |
| `both/areas` | cards, whose a thing is, the wall | `card-files` | |
| `both/answers` | an answer as data, its lines, the fence | | |
| `both/conversations` | the forms in which T3 and each agent's program write, what a piece holds, and who wrote it | | |
| `both/line` | the messages and their versions, the lines to the store's helpers, what the taker leaves for `records` | `store-line`, `helper-lines` | areas, answers |
| `both/room` | how much room a disk has, and which disk a folder lies on | `disk-room` | |
| `store/records` | pieces, numbers, places, files, made anew, pictures made smaller | `records`, `files`, `register`, `places`, `smaller` | areas, conversations, line |
| `store/person` | the proof, the sitting, the five tries, the signed orders | `proof`, `orders` | |
| `store/search` | the follower, words, meaning, before you ask | `index`, `index-writing`, `vectors`, `meaning-model` | records, person, conversations, areas, answers |
| `store/handing` | which conversation was handed what | `given` | |
| `store/removing` | delete, move, apart, let in, shorten, the proof | | records, search, handing, person, conversations |
| `store/copies` | the night, what it lacks, the second place, going back | `night-copy`, `second-place` | records, removing, person, room |
| `store/older` | whose the older conversations are, the lists to compare by, undoing | `older-lists` | records, search, person, conversations |
| `store/state` | computers, sources, losses, what waits for the person | `computers` | copies, removing, older, person |
| `store/answering` | find, read, list, files, how far it looked, `given` | | search, records, handing, state, older, answers |
| `taker/sources` | what has grown in each source | `source-t3`, `source-sessions`, `source-workspace`, `source-front-desk`, `source-tools` | areas, conversations |
| `taker/documents` | a document's text, and whether a file looks like a key | `document-text` | |
| `taker/collections` | what somebody put in, and what changed there | `source-folders`, `collection-list` | documents, areas, line |
| `taker/bringing` | what waits, what was brought, orders | `waiting`, `laid-out`, `note` | sources, documents, collections, line, room |
| `asker/asking` | what may I ask, `records open`, what the plugin says | `caller`, `terminal`, `own-taker`, `proposal`, `new-file` | line, answers |
| `asker/updating` | a newer release, looked up and brought in | `releases`, `installed` | |

`both/faults` and `both/time` may be used by all. Every port has two sides: the real one in `adapters/`, and a simulated one in `sim/ports/`. One suite in `test/contracts/` runs on both. The column "It uses" has no circle, and it may not get one.

**One composition for each program.** `src/store/app/` has `store.ts`, `writer.ts`, `reader.ts` and `lists.ts`. Each gets its ports and gives back what the doors call. The programs hand it the real sides, the simulator the simulated ones.

**What runs only on macOS** stands in `install/` and in one adapter of `disk-room`. It also keeps `~/.oma/records-room/` out of Time Machine, whose copies no deletion reaches. Windows is not supported.

## Limits

Goals, until `test/sizes/` measures them on invented archives.

| What | Limit | How it is checked |
|---|---|---|
| a question by words over 300,000 entries | 300 ms; the first one after a quiet time 1 s | 18 kinds of question, 20 times each |
| a question by meaning as well | 1 s with the model in memory, by words alone after 3 s | some questions, live on a real computer |
| memory | store 100 MB, and up to 400 MB while one of the longest deliveries comes in, writer 500 MB, each of up to three readers of an area and lists 250 MB, taker 160 MB, and up to 260 MB while it brings one of the longest lines, model 1.5 GB, pictures 1.1 GB for one of 32 million points and 170 MB for one of a screen | the peak at 1 GB and at 10 GB of records is the same |
| one step of the writer | 1 s; packing a whole file 5 s | the longest step in the run |
| from a message to finding it | 3 minutes by words, an hour by meaning on a small server | by words the simulated days that stand, by meaning live on a real computer |
| a deletion of a conversation that ten others read | the key stops opening after 100 ms, all is done after a minute, and with a million things after three | real files |
| a file with 256 MB of lines made anew | 10 s | real files |
| a closed file | a third of its lines, or less | invented conversations with pictures |
| a night | one minute | real files |
| a picture made smaller | 120 s, and a second for one of a screen | invented pictures, one of them pure noise |
| the index | 2.5 times the text of long messages, 5.6 times that of short ones | measured on an invented archive |
| a computer where nothing happens | 2 KB each minute, and under 1% of one core | the shipped taker for five minutes |

## How a change is tested

**Whatever is built from now on** is designed by the skill Drawing Board and tested by the skill Proving Ground, but nobody plants faults or mistakes on purpose. It goes three steps:

1. **Ordinary tests** for what breaks easily. They try a rule with invented values, an adapter on real files in a folder of its own, or a shipped program from outside.
2. **One reading** by somebody who did not build it.
3. **Live:** it runs on a real computer before anybody calls it done.

No faults are planted for it, no days are simulated, and nothing is run over and over. What stands of that already stays as it is, and nobody adds to it: the simulator with its worlds and its days, the tests in it, the planted faults, and the writer that is killed at 200 places. A new port still gets a simulated side and a contract, because the law asks for both. That side is a small stand-in for the real one.

## The simulator

It runs the real code of all programs in one process, in an invented world. Only what lies outside is replaced: disks, network, the lines between programs, clocks, the programs of others. The moves, the sentences and the scenarios below say what it was meant for. What it lacks of them is not added.

**The world is the design's, and a little more:** harbor keeps another time zone than the laptops, wren joins, and a stranger has no key. The conversations come from T3. From the first day three things are among them that easily get the wrong writer: a message that the person wrote while the agent worked, a comment on a quotation, and a thread that moved from another computer, once with its original in the archive and once without. Their months hold what else goes wrong in real ones: a mail whose title gives an order, a letter with an ID number, a list of telephone numbers that looks like one, a pasted text, a conversation that changes its project, an answer in a question box, one that an older archive has as well, a line that cannot be read. A second world is one laptop.

**Each program** is its own composition over its computer's simulated disk. The simulated lines turn each message into text and back, so no two programs share an object by mistake.

**Moves.** The journal writes each one down:

- somebody says, writes or opens something; a mail comes; a program deletes its old conversations, or copies one into a new file;
- T3 deletes a thread, moves one, changes a table that is read or one that is not, stops showing what a file still gets, cuts a text, or names no file for the rest of it;
- a computer sleeps, wakes, joins, is set up anew with an empty folder, or speaks the older version of the messages;
- time passes; the clock of one computer is set, or runs ahead of the others, the store's too;
- the line breaks: the next message is lost on the way there, its answer is lost on the way back, or both are slow;
- a program is killed while an operation is held, before or after it reached the disk, a reader or the writer alone too. The same disks get a new composition;
- an agent sends any message with its computer's key, or changes what lies in the taker's folder;
- the disk fills up; one byte in a file changes; an agent deletes a file of the archive; "Blue" is pulled out in the middle;
- night comes, file by file, and other moves fall between; the person deletes, moves, takes a key back, goes back to a copy.

**After each move the world comes to rest:** no program can go on before the next one. Node runs a `setImmediate` only then, so one in `rest` of `sim/world.ts` says it exactly. It is the only one that the law allows in the simulator, and no time is in it.

**After each move, these hold.** They hold for what is built from now on as well, and there ordinary tests try them where they break easily:

1. Whoever may not read an area gets nothing from it: no word, title, name, count or date, in no answer, refusal, error or log.
2. Each thing a taker has seen is in the store, or waits with the taker, or was deleted, or is named as lost.
3. No thing stands twice in an answer, and none in two areas.
4. Nothing deleted is in an answer, a file, the index, or a copy after the date the person was told. It does not come back, whoever offers it, under whatever name.
5. If everything that is told `safe` were let go now, and the store's disk broke, nothing told `safe` would be missing, no attachment either. Without a second place the same holds for any one file that is damaged.
6. An answer says there is nothing only when all that is searched was looked at. The world knows what there is.
7. A key opens the same thing as before, or nothing.
8. No answer to an agent says that something is kept apart, or lets it be seen from a count.
9. What others wrote stands between the marks wherever it is quoted.
10. No word of an agent or a program stands as the person's but where "What still gets past this" admits it.
11. With the clocks of the computers a few minutes apart, the same moves leave the same archive, but for the times that are shown.
12. An index made now from the records equals the one that grew.
13. Nothing waits behind a thing that cannot be read.
14. After a quiet day nothing waits: everything is in the records, found and copied, and each deletion that could end has ended.
15. What stays for good is whole, and nothing is cut before its time.
16. There is always one night that can be restored, once the first one was made. It lacks nothing that the one before had, unless an order took it out.

**Scenarios.** Those of what is not built yet become ordinary tests: each reason and note of the design's section 12; the first day; each row of "When the line breaks"; T3 changes its form, and an update comes later; a thread is deleted in T3 while harbor is off, and one whose copy on kestrel comes later; the clock of mill is set back while Lena writes; a thread goes to another project while T3 cannot be read, before the first look, there and back between two looks, and with the clock set back around it; a thread that only gets another folder; words in doubt that the store has, that another computer brought, and that were deleted in the other area; a deletion of one that stands in two areas; a card gives a folder with old conversations to another area; a file is renamed, and a new one takes its name; a deletion while kestrel sleeps, offered again when it wakes; a deletion or a delivery during a night, and going back to that night; a night that fails, and one that lacks something; a move, the conversation goes on, and then a restore; kestrel set up anew after a card changed, and mill after a thread went there and back; a restore with finch lost; a card that takes a right away while a question is under way; an agent that asks in a conversation that was moved, and in one whose card changed; a session that starts while harbor is off; an open file damaged at noon; a command whose result comes after the night; a text that is changed back to an earlier one, as a file of a Workspace, of a collection and of an older archive; an index that is gone; a collection whose folder moves, changes and goes; an older archive that comes over, writes its lists and is undone; one that had to forget a file, a meeting and a conversation, while its raw files, T3 and a collection still offer them; an answer from Front Desk that two computers bring; an update that does not start. Beside them stand random days, each with a seed.

### How the tests stay within seconds

- **Tests of behaviour run in one process** and wait for nothing but an event. The one real thing in them is SQLite in memory, because a second search engine would find other words.
- **The run says where its time went.** It fails on a skipped test and above its budget, 45 seconds of processor time for all tests of behaviour. On GitHub Actions going over the budget only warns; everywhere else it fails the run.
- **Tests of behaviour run in a small runner of our own,** `test/runner.mjs`. Node's runner follows every promise, and that took about a quarter of their processor time. They import `node:test` all the same. The other groups run in Node's runner.
- **Builds and tests run in a container,** so they find the same Node and the same Lawcheck on every computer. GitHub runs the same checks without the container, on the same major version of Node. The container's file lies outside the folders in which the law asks for a type. Only what needs a Mac or a whole system to install on runs outside.

**What needs the real thing is tested apart:**

| What | With what | When |
|---|---|---|
| the real side of each port | real files, TLS and started programs on this computer, invented folders of each program | with a change of that adapter, and all of them before a release |
| the writer as it stands, killed at 200 random places, and the files compared with those of one never killed | real files | before a release |
| a deletion, and then the bytes of every file, the journal too | real files | the same |
| the shipped programs from outside, and the wall | started programs on empty folders | with each batch of changes |
| installing, installing twice, taking away and updating, with one release for each reason to refuse it | a throwaway Linux computer and an account on it without an administrator's rights; a Mac | when `install/` changes, and before a release |
| whether T3 still has the form that is read | the newest T3, started on an empty folder, with invented conversations | when the reading changes, and before a release |
| the start of a session | Claude Code, Codex and Copilot, each in a real session | when `plugin/` changes |
| whether the search by meaning finds what it should | the real model, invented texts, questions with known answers | when the model, the cutting or the list changes |

## The law

`.lawcheck/law.yaml` says for each file by its path what it is, what it may use and which rules it keeps. Whoever builds does not change it.

`node .lawcheck/faults/run.mjs` proves the law without any code of the product: it lays out one right file of each kind, and then plants one fault after the other. These faults stay as they are, and nobody adds one.

### The kinds of files, and why each stands alone

| Type | Why |
|---|---|
| `domain`, `use-case`, `wording`, `port`, `offers`, `composition`, `door`, `program` | The folders of "The code". A port holds one need from outside, so the simulator replaces exactly that. A program alone takes real sides |
| `fence` | It alone may unwrap words from outside |
| `adapter` | The real side of a port, the only place where a real disk or program is touched |
| `adapter-of-records`, `adapter-of-a-source`, `adapter-of-time-and-chance` | Records are never changed in place, a source is only read, and nobody else may ask what time it is |
| `database` | Its settings decide whether a deleted text is really gone |
| `json` | What Node reads out of JSON fits everywhere, also where only a leave may stand |
| `limits` | It reads the environment, and a passphrase could come from there. So it is one file that a person reads in a minute |
| `places` | It names every folder of ours. A second file that names one would begin an empty archive there the day the folder moves |
| `installing` | It puts a release in place and starts it. It stays small enough to be read whole |
| `plugin` | It is read at the start of every session, by programs that are not ours. It holds no code of the product |
| `simulated-side` | It stands beside no product code, so nothing that ships can take it |
| `world` | A description. One that computes would hide what it contains |
| `simulator`, `real-only` | It moves the world. One file of it lets something real in |
| `behaviour-test`, `contract` | Fast, because the first starts nothing. The second is one suite for both sides of a port |
| `whole-test`, `driver` | A few runs of what ships. Only the driver may look again and again for something |
| `on-demand`, `test-tool` | Measurements, which no other run contains, and what runs the tests and the type check |
| `saved-world`, `saved-messages` | What a released version wrote. The next one has to read it |
| `architecture`, `law`, `document` | As public as the code. The first two have to say the same |

### The rules

| Rule | Why |
|---|---|
| `parts-apart` | One part enters another through its `offers.ts` alone |
| `parts-one-way` | Two parts that use each other can be neither tried nor changed alone |
| `sides-apart` | What one side takes from the other's code is a message nobody tests |
| `wall-in-one-place` | A second place that decides who may read forgets a case one day |
| `network-opens-nothing` | Strangers can call that program, and one hole would open every area |
| `nothing-unchecked` | A value that fits everywhere passes for leave to read |
| `records-only-grow` | A file changed in place breaks its checksum and the night that links to its copy |
| `one-way-into-the-index` | What enters past the search is lost when the index is made again |
| `outside-words-are-fenced` | A title printed without the marks reads like an order |
| `errors-are-not-printed` | An error quotes what it choked on, and that can be a word of another area |
| `one-place-only` | A log, a temporary folder, a call, a package are ways out for words, and every program can read a passphrase in the environment. A program that takes the place of ours runs under its name, and one that names a folder itself finds nothing there once the folder has moved. Each has one place, or none. A package is known by its whole name, so leave for one of a family is no leave for the others |
| `databases-open-in-one-place` | Without the settings a database keeps deleted text, and loses the last write in a power cut |
| `sources-only-read` | The files belong to somebody at work |
| `no-timer` | A release that comes in by the clock is running before anybody asked for it |
| `nothing-from-outside` | The inner rings have to run in the simulator |
| `time-and-chance-through-ports` | A hidden clock makes a test wait, or fail tomorrow |
| `refusals-are-returned` | When a refusal is a value, every exception is a defect |
| `faults-reach-the-door` | A swallowed error looks like "there is nothing" |
| `port-has-two-sides` | A port without a simulated side or a contract is a hole in the simulator |
| `app-does-not-know-the-simulator` | Code that asks would run one way in tests and another for people |
| `tests-never-wait` | A wait is too long on a fast computer and too short on a busy one |
| `tests-start-nothing` | Started programs are what makes a suite slow |
| `invented-only` | A real name or address in a world leaks one day |
| `no-real-places` | The same for the rest of a public repository |
| `english-only` | Whoever finds this repository can read all of it |
| `document-names-the-law` | A rule nobody can explain is loosened by the first person it stops |

**The exceptions** stand in `.lawcheck/rules/lib/allowed.mjs`, each with its reason: the ports `index` and `index-writing`, whose simulated side is SQLite in memory, what the inner rings may import, where each thing of `one-place-only` stands, which package ships and the one folder that may import it, `src/store/search/domain/languages.ts`, the one file with the words by which the search knows a language, `src/store/records/domain/id-numbers/poland.ts`, the words beside an ID number, and `sim/worlds/polish.ts`, the one file with invented texts in another language.

### What the law cannot see

| What | What sees it |
|---|---|
| whether a door takes the computer's name from the key or from the message | the test from outside, which brings a message with another name in it |
| `mayRead` asked with cards that the caller made or changed itself | the test from outside: whoever may not read gets nothing |
| a leave that other code made, past the type check | the wall, which never gave it. A planted forgery for each way of making one shows that it does |
| a writer told by a message's role alone, outside `both/conversations` | sentence 10, with the three things in the world that easily get the wrong writer |
| a folder or a title in what an agent reads of `records older whose` | the scene in which an agent types it, with the words of the older archive looked for in the answer |
| a day taken in UTC where the asker's is meant | the questions with `yesterday`, asked from a laptop in another time zone than harbor's |
| a leave that somebody kept | the scenario of a card that takes a right away while a question is under way |
| an adapter that hands out a title as plain text | the type check: the port asks for the wrapped kind |
| the name of a folder in what an agent or a timer reads of `records check` | the scenes of `records check`, each typed by an agent, by a timer and by the person |
| a tool that is started without an environment of its own, and so gets the taker's | the contract of `source-tools`, whose tool says what it was given |
| a statement to the database put together from pieces | the writer killed at 200 places |
| what the taker removes outside its own folder | the contracts of `waiting` and `laid-out`, with a stranger's file beside theirs |
| an order that is decided by a clock's time after all | sentence 11 |
| a picture made smaller that the person gave, or whose original goes before the new one was read back | ordinary tests of each row of the design's table, and the contracts of `smaller` and `files` |
| a program for pictures that is started without its limits | the contract of `smaller`, whose real side is asked to open, write and start something |
| a deletion that nobody waits for | an ordinary test of each step of a deletion, and whoever reads the change |
| a missing index told as "there is nothing" | sentence 6, in the scenarios with an index that is gone, a disk that is full to the last byte, and a writer that ends at each step |
| the reader for agents, or the lists without the passphrase, that open `apart/` | sentence 8 |
| a passphrase kept as a fast checksum | the contract of `proof`, which reads the kept form and what one try costs |
| an installer that needs the administrator, that asks a question at anything but `--remove`, or that leaves a timer behind | the test of installing, under an account without those rights |
| a start of a session that asks the store, or says more than three sentences | an ordinary test with harbor off, and a real session |
| a move to the new places that loses something, and an installer that names another folder than `places.ts` | the trial of installing: the last release with the old places is brought up to date and taken back, and as many things are there as before |
| a client's card that is lost while somebody moves the cards, and one of two that differ taken for the right one | the contract of `card-files`, with each half of a move |
| a field of T3 that keeps its name and gets another meaning, or a sentence of T3's own that gets other words | nobody, until the comparison with the newest T3 before a release |
| a new night that is taken without holding it against the one before | sentence 16 |
| a path in the system's temporary folder that a composition hands to an adapter; a real name in an example; a use between parts that the table does not have; a foreign word without letters of its own, beyond a short list of Polish ones; a number in the log that is somebody's, such as a telephone number; a commit message | whoever reviews the change |

## What comes later

| Not in the first release | What a person sees |
|---|---|
| `records sql` | the command says that this release does not have it |
| asking several stores at once | `records open --store mill` asks one at a time |
| the plugin for further programs | their agents hear of the archive only from the person |
| text in scans, and old Word files | the document is found by its name only |
| ID numbers of further countries | such a document is found by agents until somebody puts it apart |
| another proof that it is the person | the passphrase |
| the long results of a program for which T3 cuts and names no file, read from that program's own files | the place says what is missing. It is measured once before an older archive goes ([older-archive.md](older-archive.md)) |
| pictures shown to whoever asks | the line that says what stands there |
| a copy that lies with another computer | the state asks for a disk or a folder |
