# Records Room: architecture

**Most of this is not built yet.** So far there are the wall, the lines between the store's programs, the line between a computer and the store, the records on the disk, what a line of Claude Code holds, the taker for Claude Code, and the bones of the simulator. What people and agents see stands in [design.md](design.md). What another tool offers stands in [handing-over.md](handing-over.md). This document says how the promises there are kept, in the same invented world: harbor is the small server that keeps the archive, mill the computer for Halden's work, kestrel Lena Brandt's laptop with the assistant, finch an old laptop.

Five decisions carry the rest:

1. **The store belongs to a user of its own, and its programs belong to the administrator.** An agent works under the person's name, so it can neither read the files nor change the program that reads them.
2. **The computers call, the store answers.** Each proves itself with a key. Everything they send may be sent twice, so the network may break anywhere.
3. **The records are the truth.** Things come in as they were. The index, the register and the numbers for the search by meaning are made from the records, and can be made again.
4. **A closed file of the records never changes.** To delete, move, keep apart or shorten, the store writes a new file without what goes and puts it in the old one's place.
5. **One place decides who may read.** It says no unless a card says yes.

## The programs

| Program | Where it runs | As whom | What it may touch |
|---|---|---|---|
| store | the store's computer | the user `records` | the network. It opens no file of the archive. It starts the next three and passes questions and deliveries on |
| writer | the same, one | `records` | all files of the archive. It alone changes them, but for the note of what was handed out |
| reader | the same, one for each area that is asked | `records` | the folder of its area and `places.sqlite`, only to read, and the note of what was handed out |
| model | the same, one | `records` | the file of the model. Texts go in, numbers come out |
| taker | each computer where something arises | the person | what the agents' programs keep, only to read, and a folder of its own |
| document reader | started by the taker, one for each document | the person | the bytes it is handed. It knows no path |
| `records` | started by an agent, its program, the person, a timer or the assistant | whoever starts it | the key of this computer |

- **The store** has to answer while the writer works. Node waits while SQLite runs, and strangers can call this program. So it opens no database. The writer tells it the keys, the cards and the rights, at the start and after each change.
- **The writer** is one, so all changes come in one order and no two programs wait for each other's lock. A lock on the folder keeps a second one out. It works in steps of at most a second, and longer work, such as a file made anew, is cut into slices. The person's orders go first. Then deliveries, the index and the copy get one step each in turn, so none of them waits until the others have nothing left.
- **A reader** that takes too long is ended, and nothing else with it. A mistake in it reaches the words of one area at most. It starts with the first question and ends after two quiet minutes.
- **The model** holds more than a gigabyte of memory. When it fails, the search by words goes on.
- **The document reader** opens files that strangers wrote. It gets 30 seconds and 500 MB, and then it ends.
- **`records` speaks to the store itself.** Started with `tools` it is the server of the five tools, and an agent's program starts it. It gives that program the text for agents in section 5 of the design, together with the tools. The installer writes the one line this needs into that program's settings when the person says yes, or a tool that sets computers up does.

**On one computer the programs speak in lines of JSON,** over pipes. Three answer at a socket file in a folder that only their own user opens: the model, the writer for `sudo records passphrase`, and the taker for `records`. The lines between the store and its helpers are a port, `helper-lines`: ask, answer, ended, and what the writer tells by itself. So the simulator can lose a line, or let a helper die in the middle.

**A program that ended is started again.** When it ended twice over one thing, the next things are tried, up to five. As soon as one of them goes through, those that failed before it are put aside. When all of them fail, the fault lies elsewhere, and nothing is put aside. So two bad things side by side block nobody, and a full disk puts nothing aside. What was put aside is tried again each day and after an update, and the taker keeps it until it was taken. A line is at most 64 MB long. A helper that says anything else than a whole line of its own kind is ended, and so is a writer that stood still for a minute.

**The log** gets fixed lines with numbers, and no word that anybody wrote, because other accounts may read it. No program writes into the system's temporary folder.

### On a server, where agents work, on a single laptop

| | The computer with the store | A computer with only a taker |
|---|---|---|
| Programs, with their own Node | `/opt/records-room`, belongs to the administrator | the person's home |
| Files | Linux: `/var/lib/records-room`. macOS: `/Library/Application Support/Records Room`. Only `records` opens them | `~/.local/share/records-room`: the key, and what waits |
| Started by | systemd or launchd, for the whole computer | systemd or launchd, for the person |
| To install | the administrator's password, once | nothing |

**A single laptop** has both. The taker and `records` speak to the store there as from another computer, with a key made at the first start.

**Why the store brings its own Node.** A Node from Homebrew or npm lies in a folder that belongs to the person. An agent could change it, and the store would run the agent's code with every file in reach.

**Why an account and not a container.** Whoever is in the group `docker` reads any container's files with one command. On a Mac, containers live inside a file of the person's.

### How an update comes in

**Nothing is replaced by itself.** The installation puts down three small shell scripts beside the program: one starts the store, one brings in a release, one is the command `records` that the administrator types. They belong to the administrator, and a release never changes them.

1. **Somebody types `records update`** on this computer, the person or their agent. The system itself waits at a socket file that only the person's account may open, and starts the second script as the administrator. So nobody types a password, and a store that fails can still be mended. The script takes no word from whoever asks.
2. **It takes the newest release** of the public repository from one fixed address, and only when its number is higher than that of the running one, when the file fits the checksum published with it, and when it works with these three scripts.
3. **It unpacks the release beside the running one,** as files of the administrator, and has the store started again from there.
4. **The new store shows that it works.** It opens the state and the latest week, answers one question to itself, and says that it is ready. Before that it takes nothing in. When it needs another form of a file, it makes a new file and leaves the old one.
5. **When it is not ready after two minutes,** the script starts the one before again. Nothing was taken in, so nothing is lost.

Whoever typed the command reads at once how it ended.

**Whether a newer release is out,** `records` looks up when somebody opens the state or types `records check`, and nothing else does. It asks the same address for one number and waits two seconds at most. For the state it sends the number along with the question, so the store calls nobody. A false number brings nothing in, because the script looks for itself. Which release each computer has stands in its `beat`.

**The password is needed again** only when a release changes the installation: the three scripts, the service, the user. The script leaves such a release alone and says what the administrator has to type.

- **Nothing of a release runs as the administrator.** When somebody types `sudo records passphrase`, the installation's own command takes the administrator's rights off before it calls the release. As `records` it reaches the writer, which notes the new passphrase and shows it in the state. Only letting the store onto a disk needs those rights, and the installation's command does that alone.
- **The store does not update itself.** It answers the network. A hole in it could then change the program for good.
- **On a computer with only a taker** the same scripts belong to the person, and `records update` starts the second one itself.
- **When another tool set the store up,** such as Loading Dock, it alone brings the releases. The second script is not there, and the state names that tool in place of the command.

### What still gets past this

- **Whoever can publish a release** in the public repository. Once somebody has brought it in, their program runs as `records` and reads every file. Nothing on this computer can tell a release that the owner wanted from another. An agent that works here and is signed in there can do both: publish one, and type the command.
- **A release that starts well and is wrong all the same.** Closed files are never changed and each has a copy, so much of the records survives it.
- **An agent that can become administrator without a password.** That is `sudo` without a password, and also the group `docker`, because a container may open the whole disk. The installer looks for both and says what it found before it goes on.
- **A copy on a disk that keeps no owners,** such as one formatted for Windows and Mac alike, or in a folder that a cloud holds. While it is connected, an agent on the store's computer can read it. A copy also holds the store's own key, so whoever reads one can sign orders as the store.
- **What an agent finds in the person's home.** It can open the conversations that Claude Code keeps, and write into them. It can use the key of its computer, ask what that computer may ask, and bring what it may bring. It can put a tool of its own beside the others. In each of these ways it can make a line that looks as if the person had typed it. A signed answer is safe from that, because the store checks the signature itself.

## How they speak

**The line** is HTTP over TLS 1.3. The computer and the store each have a pair of Ed25519 keys, and each knows the other's public half. The certificate that TLS asks for is made from the key and says no more than it. An address, a name or a private network proves nothing. Until a second computer joins, the store listens on its own computer only.

**The store never calls.** A laptop has no address that holds, and it sleeps. The taker asks each minute, and what the store wants of it comes back with the answer.

### A computer's key

- **Made** on the computer that uses it. It never leaves it.
- **Given.** `computers add wren` in `records open`, or `sudo records computers add wren` on harbor for a tool that sets computers up, prints a word of eight signs. On wren somebody types `records join harbor 4F7Q-2MXA`. Neither end sends the word. Each sends a checksum of the word, of the two public keys it saw, and of which end it is, made slow on purpose. Somebody in between has shown each end a key of their own, so the checksums do not fit. Whoever sends an end its own checksum back is refused, because it names the wrong end. The word lives ten minutes and five wrong tries.
- **Taken back.** The store crosses the public half out. From then on it answers this key with `key-taken-back`, with the day and time, and nothing else.

**The assistant has a key of its own.** It starts `records speak` as a child and speaks with it in lines. The call goes out with the key of kestrel. Then the store sends a random number, the assistant signs it, and only the signature travels. So its key never leaves the assistant, and it ends with the key of the computer.

### What proves who asks

1. **The key says which computer it is.** The card says which areas that computer may read and bring. The name of a computer inside a message counts for nothing.
2. **The computer says which conversation asks,** and so which of those areas. The store checks that the area is one of that computer's, and that the conversation, when it knows it, stands there. Which conversation it really is, the store cannot check.
3. **The person proves it themselves,** for each word that changes something. `proof` is a port: it gets what was sent as the proof and the order it is for, and answers yes, no, or not before a certain time. Its one real side is the passphrase, kept as a slow checksum. Another kind of proof changes nothing else. After the first proof `records open` holds a random word that the store forgets after 15 quiet minutes.
4. **The yes is for the list that was read.** Each list before a yes has a number, and the yes carries it. Both hold up to the last line that was read, and what is said meanwhile stays, as a new conversation. When the thing was handed to somebody meanwhile, the list is another one. Then the new one is shown, and nothing has happened.

### The messages

| Message | From | It carries | What comes back |
|---|---|---|---|
| `join` | a new computer | its public key and the checksum of the word | the store's own checksum, and the sign of its keys, such as `ha` |
| `beat` | the taker, each minute | its clock, its release, up to when it looked through each source, how long each agent's program keeps its files, its own trouble, which orders it carried out | for each source `here`, `safe`, `later`, `unreadable`; new orders |
| `bring` | the taker | things of one source in that source's order, each with its place and version | one answer for each thing: `here`, with the area where its place stands, or why not |
| `file` | the taker | a part of a file, under the file's checksum | which parts are there |
| `ask` | `records` | the question, the area, the conversation, the asker's day and time zone, for the state the number of the newest release | the answer, as data and as the lines to print |
| `order` | `records open`, or the assistant for a deletion | a word of the person, its proof, the number of the list, and an id made by the asker | the list to agree to, or what was done |

**Versions.** Each message carries the version of the messages in its path, so the store hears it even of a message that it could not read. A release speaks its own version and the one before, so the computers need not be updated on one day. An example of each message of both is kept for the tests. An older one gets `too-old`. When the store is the older one, `records` says so.

**Not yet, keep it.** The store answers `not-yet` to a kind it does not know. The taker keeps it, goes on with the next, and offers one such thing a minute until it is taken, because it cannot see that the store was updated. `later` means that there is no room now, and it is offered again soon.

**A message has a longest size,** 10 MiB for a delivery and 64 KiB for a beat, because the store and its writer hold it whole. One that is longer is `too-long`, and nothing of it is taken. The taker keeps such a thing, goes on with the next, names it among its own trouble, and offers it again when a release takes more.

**One computer cannot keep the others out.** Each has one delivery under way. All long deliveries share the room of one of the longest, and another long one hears `later`. A delivery of up to 1 MiB and a beat always find room.

**A new line ends the old one.** The taker's first message on a line is a `beat`, and a `bring` before it hears `beat-first`. `ask` and `order` need none, and end no line. From the beat on nothing is taken any more that still comes on its older line, so a late copy of an old text cannot become the newest.

**Whoever has no key that the store knows** hears the same answer, whatever they ask. It names no release, no area and no time.

**A clock that is far off.** The `beat` says what time it is on that computer. When it is more than five minutes from the store's, the store takes nothing from there and says why. When two or more computers agree against the store, its own clock is wrong. The state then names harbor, and nothing is shortened. No clock decides what came first, but a wrong one would file work under the wrong week.

**A clock may go back,** when somebody sets it or the network does. No part relies on the opposite. A wait counts the time that passes and never looks at the clock. What has grown shows by its size or its number, never by a later time.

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

**What they read of a card.** The cards have the form of House Rules, one file for each area in `~/.config/areas/`. A computer has the name there under which it joined.

| Field | What it means here |
|---|---|
| `area` | the number of the form, so far 1 |
| `name` | what the area is called |
| `agents_on` | which computers may bring conversations and the documents opened in them. `this computer` is the one where the card lies. It may read as well, also when `read_by` does not name it or is not there |
| `read_by` | the names of the computers that may read besides that. `owner` is the person, once they have proved it, and never a computer. The name of an area opens nothing here: whoever means one writes its computers. Without this field it is the person alone |
| `sources` | a field of ours, such as `{ "kind": "workspace", "on": "mill" }`: the one computer that may bring a Workspace, a board or another tool's things. `this computer` is the same one here as in `agents_on`, and only `agents_on` lets it read |

`mayBring` also takes the row of a move, which lets one computer go on with one conversation. The wall reads no other field.

The taker also reads `recognise` and `workspace_folder`. They say whose a new conversation is, and nothing about who may read it.

**Who may bring what** depends on the kind of source. "The taker" names each kind.

- **What each computer brings for itself,** conversations and the documents opened in them, comes from every computer in `agents_on`. When `sources` names a computer for such a kind, the others may not bring it.
- **Everything else** comes from the computer that `sources` names, and from nobody when it names none or two.
- **A kind that does not stand there** is left out. Nobody brings it, the state names it, and the rest of the card holds.

**A card that cannot be read** shuts its own area and no other, also when a second, good card names the same area. Only the new conversations of other areas wait beside it, unless they lie in an area's own Workspace, because the card might claim their folder. Its `name` says which area that is, or else the name of its file. The wall gives back each such card with its reason, and the state shows it:

| Reason | When |
|---|---|
| `not readable` | the file could not be opened |
| `torn` | it holds no whole JSON |
| `newer form` | `area` is higher than the number we know |
| `wrong field` | a field of the table has another form, be it one entry of a list |
| `a name nobody has` | `owner` or `this computer` stands where a name belongs |
| `two cards for one area` | both can be read, and neither counts |

**So the type check is a part of the wall.** Node takes the types out and never looks at them. The check runs before the tests, in the same command, and a planted reader without leave has to turn it red. A leave that slips past it, such as one made by a cast, fails at the wall when it is used. A value from outside starts as `unknown`: one file reads JSON, and the word `any` stands nowhere.

| Where | How the areas are kept apart |
|---|---|
| files | each area has a folder of its own, and no file holds words of two areas. What is common to all, such as the keys of the computers, holds no words |
| questions | a question of an agent has one area. When the person asks over all of them, each reader answers for itself, and the lists meet in the store's memory for this one answer |
| refusals | a key from another area, a deleted one, one of something kept apart and an invented one take the same path in the code and get the same words |

**The store keeps its own copy of what the cards allow.** The cards lie in the person's home, where an agent can write. So only the cards on the store's own computer count, and the taker there brings them. A card that takes a right away holds at once. A card that gives one, such as a new computer that may read Studio, waits for the passphrase, and the state shows it. On the first day the cards count as they are.

A card that cannot be read takes nothing out of this copy. Its area is shut until the card is whole again, and then the same rights hold without a new yes.

**Kept apart** is a second folder inside the area, with its own records and index. The reader that serves agents is not told that it exists. A second reader, started only for the person or the assistant, gets both folders. The writer looks at each document and each result of a command before it writes it, so what it recognises never enters the ordinary records. The taker brings a command only together with its result, or after an hour without one. What stands behind it goes on, but `here` stays before it. When a result goes apart and its command already stands, the writer puts the command apart too. The forms of ID numbers stand in one small file for each country, with cases that only look alike. The first release knows Poland and Britain.

**The test from outside.** `test/wall/` starts the shipped programs on empty folders, with two areas and five callers: a computer that may read Halden, one that may not, one whose key was taken back, one with an unknown key, and one without any. It takes the list of all messages from the door itself, and it fails when a message has no case for one of the callers.

- **Asking.** Each caller asks for each thing in every way there is: by its key, its words, its title, a name, a day, in a list, in a count, as a file, as the rest of a page. Whoever may not read gets what they would get for an invented area, letter for letter but for the name they sent.
- **Bringing.** Each caller also brings a thing for an area it may not, a source that the card gives to another computer, a message with another computer's name in it, and an order it was never given. What stands in the archive afterwards is compared with what stood there before.

## The records

**A piece** is what a source gave at once: a line of a conversation, a mail, an event, the text of a file.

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

**What a line holds is known when it comes in,** because four things are decided then: whether it was deleted before, whether it goes apart, what of it is shortened in a week that is past, and whether it is a copy of something handed out. The writer reads that with `both/conversations`. A line in a form it does not know comes in whole, is never shortened, and is looked through for ID numbers as plain text. One field that it does not know is enough for that. What stands inside the program's own objects, such as a command's input, is not looked into. A line of more than 4 million characters counts as such a line too, because taking it apart would need too much memory. The state counts these lines, because a new release of an agent's program can bring many at once.

**What a line means is worked out later,** by the program that makes the index. When Claude Code changes the form of its files, the next release reads the old lines again, and an old taker still brings everything.

**A file is kept once in its area,** under its checksum, however many pieces name it. Those are attachments. A picture inside a line stays there, because packing finds most repeats.

### Whose a thing is

The taker judges whose a new thing is, because only it sees the folder, the repository and the card. From then on the store knows. `places.sqlite` holds, without words, a checksum of each place, such as a conversation or a file of a Workspace, and the area where it stands.

- **A known place decides, whatever the taker says.** When kestrel is set up anew, it judges its old conversations by the cards of today. They are recognised where they stand, and nothing comes into a second area.
- **A word stands in the area that had the conversation when it was said.** T3 can give a thread to another project. The taker then says from which message on, and the place gets a second row. A conversation that T3 does not know keeps the area it began in, also when it changes its folder.
- **The person's `move` takes all of it,** and what is said later follows. The new row is also the leave to bring: mill works for Halden only, and may go on with this one conversation in Studio.
- **Two computers that disagree.** `places.sqlite` notes which computer brought a place first. When another one brings it and judges another area, nothing is taken, and the state asks.
- **The taker tells `records` the area** of its conversation: the one that the store named at the last delivery. It judges only a conversation that is new. The reader looks it up in `places.sqlite` once more. When the conversation stands elsewhere by now, the answer is `area-unknown` and names no area, and the next delivery tells the taker better.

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
  given/2026-12-14.sqlite      which conversation was handed which keys
  vectors/2026-12-14.sqlite    the numbers for the search by meaning
  register.sqlite              which thing stands where, under which key
  index.sqlite                 the words
  apart/                       the same again, for what is kept apart
model/  copies/
```

| File | In the nightly copy | When it is damaged or gone | What a deletion does there |
|---|---|---|---|
| `state.sqlite` | copied first | the night's takes its place, and the takers offer again what it does not know | nothing, it holds no words |
| closed records, files, closed vectors | linked to their one copy | that copy takes its place, else the one on the second place | makes the file anew. An attachment goes when nothing names it any more |
| open records, open vectors | copied | the night's takes its place. For this area `here` goes back to what the night's state says, and its life gets a new name, so the takers offer the rest again | closes the file, then makes it anew |
| `given/` | copied | the night's takes its place. What is missing is still found by the line in the agent's own file | keeps its rows until the deletion is done, for copies that come late |
| `orders.sqlite` | copied last | the night's takes its place, and the takers give back what came after it | notes the marks |
| `places.sqlite`, `register.sqlite` | not | made again from the records and the orders | takes the rows out, with the names |
| `writer.sqlite` | not | made anew at the next start. Whoever takes it away while the store runs lets a second writer in | nothing, it holds no words |
| `index.sqlite`, and one that is being made beside it | not | made again from the records | takes out entries, words and rows |
| `apart/` | as its area | the same | the same |
| an archive that a copy replaced, kept for a day | not | | removes it whole, at once |

- **A store that finds a folder, a copy or a key of its own never calls itself new.** Then it takes nothing in, and `records check` says `Broken` and what mends it. Otherwise a disk that is not there yet would look like the first day.
- **A file holds the things of one week,** by the time they were said, and has the name of its Monday, in UTC. A time is written like `2026-12-23T10:00:00Z`, and without a zone it is in UTC. A thing without a time that can be true goes into the week it came in.
- **A file is closed** when it holds 256 MB of lines, or when its week is over and a day passed without anything for it. What comes later for that week opens the next part.
- **A week keeps the form in which it was written.** Every later release reads it, knows it by its tables word for word, and once the form has changed, puts what comes later into the next part.
- **A closed file is packed.** Its lines are pressed together in blocks of 16 MB, and the packer looks back over the whole block, because the same picture stands in a conversation many times.
- **Every database is opened in one place.** Its settings write to the disk before the store says `here`, overwrite what was deleted, and keep large sorts in memory. The word index has a setting of its own for deleted words, and without it they stay in the file. The journal is cut after each deletion, for the same reason. An open file has a journal beside it, and most of its newest lines may stand only there: a file is never copied, moved or replaced without it.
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

**The same thing twice** is found in the register, by source, place, id, version and the checksum of its text. The place is the conversation, the folder or the file. Another text under the same version stays beside the first, because what is not kept is lost. When a thing that is here comes with a further name, it comes in once more with that name, and both names open it. Of a file or a document only the newest version counts, so a text that was changed back comes in again. The register says up to which number it is complete, and which number is the highest in each file. After a power cut the writer reads the records from there on and completes it. When a file holds less than the register says, because it was damaged, taken away or put back from an older day, the register of that area is made anew. What is gone is then unknown, and the computers bring it again.

**A conversation that both T3 and Claude Code keep** is joined when the index is made: by the id that T3 has of it, and where it has none, by the texts and times of its messages. T3 then says who wrote each message, the person or an agent, because Claude Code's file does not.

### How long an agent's record stays whole

Once a day the store looks for weeks whose last day is older than the time the person chose, and makes them anew without the middle of long results and the rest of the list in the design. A week is shortened once and whole. What arrives for a shortened week is shortened as it comes in.

**Before a number is typed** the person sees what each time takes, and how much of it is pictures that tools took. The store adds that up for each week as things come in. On the first day the taker counts it in the files it is about to bring. Pictures that came with a question on a board are files of that answer, and stay with it.

**The clock alone never cuts.** Things said on three different days after the limit must have come in as well. A clock that jumped a year ahead would otherwise shorten everything in one night, and that cannot be undone. So with 30 days chosen, 33 to 40 stand whole.

### Room

There is one floor: the free room that the computer's card asks for, or 10 GB without a card. An index is made anew only when it fits above the floor. Below the floor the store takes nothing in, and the computers keep what they have. Deleting and copying go on, because the floor is there for them. When other programs have taken that room too, a deletion waits before a file is made anew, and the state says so. The forecast in the state comes from the last eight weeks.

## The index

**One program part reads the records and fills the index: the follower.** It goes by the numbers. Entries, words and the last number it read are written together, so after a power cut it repeats a step and loses none.

- **What commands and tools gave back** gets an entry and no words. A key opens it, and no search finds it.
- **What cannot be read** is tried three times, then left out and counted.
- **Made again.** A new form of the index is made beside the old one, the latest weeks first. The old one answers until the new one lacks nothing. When there is no old one, answers say from which day on the index knows everything.

### By words

SQLite's own word search does the work. A text goes in with small letters and without marks on them. A word is cut to its stem by a list of endings, for Polish and for English, so "refunds" finds "refund". Titles, names, sources and days are words of their own kind, so a filter costs no more than a word, and `as-of` is a filter on the time something was said. An entry of `words` with several words asks for all of them in one entry of the archive. A word that stands in very many texts counts only in the latest 25,000 of them.

### By meaning

**A model turns a text into a row of numbers, and texts that mean the same get rows that are alike.** The model is bge-m3, one file of 1.2 GB. It reads Polish and English, may be passed on freely, and runs in the program of llama.cpp.

- **What is counted.** A message is one text, and its first 6,000 characters count. A document is cut into parts of 1,500 characters that overlap by 200, each with the document's name in front.
- **The store fetches the model once,** on the first day, and holds it to the checksum in the release. It calls nobody else.
- **A port, `meaning-model`,** has one question: these texts, which numbers? A row says which file made it and from which text, by their checksums, and rows of two files are never compared.
- **The store's computer counts,** the latest things first. A question goes before the counting. A small server counts less than one text in a second.
- **The hours of counting** are the person's to set, for a store on a computer where people work. A question is answered at any hour. What waits for the evening is named in a line, and the answer still begins with `Looked through`.
- **Rows can be brought in,** from the store's own computer only. An older archive that used the same model file hands over its rows, each with the checksum of its text, and the store takes those whose text waits to be counted.
- **To compare** a question with 300,000 entries, the store first looks at one bit of each number and compares the best thousand in full. The rows are copied with the records, because to count them again takes days.
- **While the model is away,** or when it does not answer within three seconds, the answer goes out by words alone and says so. What is kept apart has no rows at all.

**One list.** The results by words and by meaning are taken in turn, and none stands twice.

### Before you ask

**The strict first heading** has a table of its own in the index. For each pair of neighbouring sentences that the person wrote, said or answered, it has one row: these two sentences, all questions of the message they replied to, and that message's last sentence. A single sentence has a row alone. An entry stands under the first heading when one of its rows holds all the words. Words are the same when their stems are. The search by meaning is not asked. Five places are there, one of them always for the newest signed answer, and the rest is counted.

**The second heading** is the ordinary search with one thing before it. A reply of one or two sentences has a mark in the same table, with the whole message before it. When the words stand there, the reply leads, and the message comes with it.

A paste that the agent's program marks has no row. An answer on a board has a row with its question. It travels with its signature, and the store checks that against the key that signs for the person. The key comes from the board's `people.json`, where an agent can write. So the store remembers the keys it knows, and a new one waits for the passphrase, the first one too. Question, answer and time are taken from what was signed. Until the store can do that, the line says `signed, as mill says`, and the answer has no place kept for it.

**What was agreed for a whole Workspace** has a row for each decision. A line in the `README.md` at its top names the file, usually `Agreed.md`, in the form that [House Rules](https://github.com/krzysztofdudek/HouseRules/blob/main/docs/design.md) sets in part 7. Of what came from a Workspace above, under `## From above`, only an entry that says exactly `Taken:` has a row. So a slip may hide a decision that was taken, and never brings back one that was refused. Without that line nobody guesses by a file's name: there is no such decision, and the files are found like any other. When the line changes, the rows are made again.

### How far it looked

The first line of an answer is worked out from what the store knows, never from the result.

- **The time.** With each `beat` a taker says up to when it has looked through its sources and brought what it found. The store notes its own time for that. The time in the first line is the earliest of these over the computers in touch that bring for this area, once the follower has read what they brought.
- **Away, silent, resting.** Without a word a computer is away after an hour and silent after three days. The person can say that it rests, until it speaks again.
- **The gaps** are a list: a silent computer, a missing source, a damaged week, an index that is behind, a loss, and each thing that came and is not searched. Each has its `reason` or `note`, and an asker hears those of its area.
- **An error is a third kind of answer.** A reader that fails, a file that cannot be opened and a refusal of SQLite become `Nobody could look`.

## What is handed out

A question takes these steps:

1. `records` finds the conversation it runs in, asks the taker for that conversation's area, and sends the question with the asker's day. When T3 runs the conversation, it sends T3's id as well as the program's. When the taker does not answer, `records` says `Nobody could look`, with `failed`, and `records check` says what mends it.
2. The store checks the key, asks `mayRead`, and hands the question to the reader of that area.
3. The reader looks. After five seconds the asker hears `late`. The reader goes on for up to 30 seconds and keeps the answer for two minutes, in case the same question comes again.
4. The reader notes which conversation gets which keys, and only then lets the answer go. When it cannot note it, there is no answer. The note also knows whether this conversation was told already that the archive needs the person.
5. The answer travels as data and as finished lines. `records` prints the lines. It words one itself only when the store is away, too old, or has no key for this computer.

**While harbor is off** `records` has to say since when, what waits, and until when there is room. The taker writes that into one small file in its folder, so `records check` can also tell when the taker itself is gone.

**Words from outside travel wrapped.** A title, a name, a file's name, a text: whatever somebody else chose is a value of its own kind from the moment it is read out of the records. One file takes it out, puts it between the marks and drops the signs that move a cursor, colour a line or turn its direction, also where the person reads it. Otherwise a title could write over the list before a yes. An error of the database is never printed.

**A key** is made from the place of the thing and a secret of the archive. So after going back to a copy the same thing gets the same key again, and a key says nothing about what it opens. It has ten signs, so a million things share none. The name another tool gave a thing, and a key of an older archive, stand in the register too.

**A page** ends after 12,000 characters. `next` is noted beside what was handed out: the conversation, the last entry given, and where the end stood at the first page. So a deletion in between shifts nothing.

**Pictures** come with the answer. `records` lays them into a folder of its own in the person's home, so that no Git picks them up. The taker removes them after a day, or at once when an order to delete comes.

**The assistant alone can ask whether something was handed out:** `given`, with a key and a conversation. A key that this conversation never got, one that never was, one deleted and one kept apart all bring the same plain no. When nobody could look, the answer says that.

**Whether `records` runs inside an agent's program,** the port `caller` tells from the programs above it. `records open` then refuses.

## Deleting and moving

| Step | What happens | What the person sees |
|---|---|---|
| 1 | The writer collects the thing, every copy that was handed out, the copies of those copies, and what agents wrote after they read it. Nothing changes | the list before the yes |
| 2 | The yes writes the deletion down: its number, and marks for all that goes. From here on nothing with these marks comes in. The readers of the area are ended, so none still holds the thing, and new ones begin with the list | `This is deletion 7` |
| 3 | The index drops the entries, words, rows for "before you ask" and rows of numbers, also in one that is being made. The keys stop opening | |
| 4 | The files of the records are made anew | |
| 5 | The proof: each new file of the records was held against the old one and the list. The writer reads the bytes of the index and of the numbers for the signs of what went | `None of it is left in its files` |
| 6 | Each computer that works for this area or may read it hears it with its next `beat`. It throws away what waits there, removes laid-out pictures, and tells the tools that gave the thing | one line for each computer |
| 7 | The nightly copy goes with the next good night, and the second place is cleaned when it is connected | the date |

- **The proof looks for signs.** Each text has a random sign of its own among its words in the index and at its row of numbers. The words would prove nothing, because the same sentence may rightly stand elsewhere. When a sign is found, the writer puts the parts of the index together, cuts the journal and looks again. When it is still there, the deletion stays open and the state says where.
- **A copy that was handed out** is found twice over: by the note of who got which key, and by the line `[records:from …]` that the agent's program wrote into its own file. That line is read on arrival too. So a copy that comes in days later, from a laptop that slept, stays out as well.
- **What agents wrote in their own words** after they were handed the thing is listed, first what shares its rarest words. The store cannot know whether a sentence came from there, so it deletes none by itself.
- **A mark** names a message by its own id, a conversation by the ids that its program and T3 give it, and anything else by its place. The checksum of its text is a mark of a file or a document as well, so it stays out under another name. Where a message has no id, its text and its time together are the mark. The text alone never is, or one deleted "Yes." would keep every other out. So a conversation stays out when its program copies it into a new file, and when T3 offers it a day later. The mark also says up to which line. What is said later comes in as a new conversation. Marks are made with a secret of the area that never leaves the store, so the list tells nobody what was deleted.
- **Each computer keeps the orders of its areas,** and gives them back to a store that went back to a copy. Each order has the store's signature and names the order before it. The store takes back only those, and it sees when one is missing. So an agent that can open the taker's folder cannot order a deletion or shut out a computer. It could empty the list, and the words before a restore name the computer whose list counts.
- **Out of reach** are the files of the agent's program. Until when they stand there, the list reckons from what each `beat` says.
- **A week that cannot be read** keeps its deletion open until it comes back.
- **A deletion ends** when each step is done. It also ends when the person takes back the key of a computer that never came, or drops a second place for good. Then it names what was never reached.

**Move, put apart, let in** take the same steps with another goal: step 4 writes the thing into the other folder first, and only then makes the old file anew. A power cut in between leaves it in both folders, and the order of step 2 says which one counts.

**When the thing came from another tool,** that tool starts the deletion, with the person's proof in the message `order`. The first call returns the list with its number, and the second carries that number as the yes. When no computer has that tool any more, the deletion starts here, as it does for all that the taker reads itself.

## Copies

```
copies/
  closed/<checksum>       each closed file and attachment, written here once
  184220/                 the night, under the number the counter had: links to the closed ones, the rest copied
```

**Each closed file has one real copy.** When a file is closed or made anew, the store writes it a second time under `closed/`. A night's folder only links to it. So a night costs the open files, at most a few hundred megabytes. All copies together take about as much room as the records. Links to the records themselves would protect from nothing: a link is the same file.

**One night is kept, the last good one.** At 03:10, or when the computer is next awake:

1. The state is copied first. It says how far each computer is, and whatever is copied after it holds at least that much. What it holds beyond that is offered again after going back, and recognised.
2. SQLite copies the open files while the writer goes on working. The closed ones are linked as they stand now.
3. The orders of the person are copied last. So a deletion from the minutes between is known when somebody goes back to this copy.
4. Everything new is read back. `copy.json`, with the date and all checksums, is written at the very end. A folder without it does not count. After going back its checksums count, and not those of the state.
5. Only now the night before goes, and after it the closed files that nothing names any more. When a step before fails, the night before stays, and the state says so.

**A fault that nobody noticed before the next night** is then in this copy too, and only the second place still has the older state. **Once a week** every closed file and its copy are read against their checksum, some each day. When one is damaged, the other takes its place, and the night is linked to the good one. Only when both are, the state asks for the second place.

### The second place

It holds what a night holds, of its latest day. The orders are written first and `copy.json` last, after everything new was read back. Pulled out before that, the disk still holds the copy before. Once the new `copy.json` stands, the files that nothing names go, and with them what was deleted. Each time the disk is connected, the part of it that was not read for the longest time is read as well, so a week that rots there is noticed before it is needed.

- **A folder on the store's own disk is refused.** The store looks which disk lies beneath each folder. When it cannot tell, such as for a folder that a cloud holds, it says so, and the copy does not count as safe.
- **The store's user has to be let onto the disk.** `sudo records disk "Red"` does that once. On a disk that keeps owners it makes a folder that only `records` opens. On one that does not, it says that every program on this computer can read the copy while the disk is connected.

### Safe

`safe` is the last number up to which every piece, with the files it names, lies in a copy that was read back: on the second place, or without one in the nightly copy. The store tells each taker what that means for its sources. Until then the taker keeps its own copy, and a tool keeps its own thing.

### Going back

1. The copy is checked whole, and the room for the records once more. Then it is laid beside the archive that stands, and takes its place. The old one stays for a day, or until the next deletion.
2. **What the person ordered does not go back.** When the orders that stand can be read, they go on: the passphrase, the keys, deletions, moves, what is kept apart, the time for whole records. They are carried out on what the copy brought.
3. Each area gets a new random name for its life. The takers see another name than before, know that `here` may be lower, and offer again from there. The counter goes on above the highest number that a file or an order names.
4. Each taker hands over its list of orders, and they are carried out before anything it brings. The state says up to when each list goes.
5. The register and the places are made again, then the index. Until the first two are whole, `bring` gets `later`. Until the index is, answers say `Looked at part`.
6. What nobody can bring again is written down as a loss, for good.

**On a new disk** this is done on the store's own computer, right after the store was installed there. The other computers trust only the key of the old store. The new store takes that key out of the copy first, with the keys of all computers. Within a minute those in touch call again and say what they know of orders, and only then the person is asked for the yes.

One week can be fetched alone, `restore 2026-11-23`. All orders are carried out on it before it takes its place, and `here` of its area goes back as after a damaged open file.

## The taker

| Source | Its kind | What it reads | Which computer brings it | What tells two versions apart |
|---|---|---|---|---|
| Claude Code, Codex, Copilot | `claude-code`, `codex`, `copilot` | the files of their conversations | each, its own | a line never changes |
| T3 | `t3` | its database | each, its own | the time T3 gave the message |
| documents that an agent opened | `documents` | the text of the document | the one where it was opened | the checksum of the text |
| a Workspace | `workspace` | the newest text of each file, with its commit | the one its card names | the checksum of the text. The one that came last counts, because a commit has no order |
| a board | `board` | the answers with their signatures and the pictures of their questions, with one command of Minions, and `people.json` | the one its card names | the answer's number |
| another tool | by what the thing is, below | what it offers, in the words of [handing-over.md](handing-over.md) | the one the card names for that kind | the tool's own version |

**The kinds of another tool.** What it offers as a `message` is of the kind `teams`, a `mail` is `mail`, an `event` is `calendar`, and a `meeting` is `meetings`. An `answer` that the person gave it, and what it `handed` to an agent, are `assistant`. All that an older archive offers is `older`. There are no other kinds, and a new one comes with a release.

- **It looks each minute** at what has grown, and reads on from the last place. A file that was cut or written anew is seen by the checksums of its beginning and of the last piece that was read, and read from the start.
- **One text of a file at a time.** A delivery never holds two texts of one file. A text that was sent is offered until the store answered `here`, `unreadable` or `too-long`, also when the file has changed back meanwhile, and only then the next text of that file goes. After `later` and `not-yet` it waits too. Otherwise a delivery that is sent again would bring older texts back as the newest.
- **It only reads.** It opens a database of another program where it lies, only for reading, in steps of less than a second, never holds it, and tries again when it is locked. A database whose program is closed is opened as one that nobody changes, because SQLite would otherwise lay files beside it.
- **Another tool on the same computer** puts down one line that says how it is started. The taker starts it, speaks with it in lines and ends it. An older archive comes in the same way, with its old keys. For each source the store counts what was offered, what is here and what could not be read.
- **One computer for each source,** the one its card names. Two takers on the same Workspace would each declare the other's files gone.
- **When it is in doubt whose a conversation is, it waits,** and the store hears its folder. That is so beside a card that cannot be read or that names a repository, because the taker does not ask Git yet, and until the same cards were seen at two looks in a row. A card that somebody replaces is gone for a moment, and by the others alone its conversations would go to another area.
- **What the card gives to nobody** stays where it is, and the state says that nobody was asked to bring it.

**What it keeps.** The taker makes a compressed copy of all it reads itself and keeps it until it hears `safe`, because an agent's program may delete its conversations after a week. Another tool keeps its own things until then. At the floor of the card it first lets go of copies that are in the store and whose original still stands. When that is not enough it stops, and `records check` says from which day on something will be lost.

**Documents become text where they are found,** because an agent may delete one a minute later. A PDF goes through pdf.js, a Word or PowerPoint file is unpacked by our own code, and text is taken as it is. The document reader is a Node that may open no file and start no program, so a broken document does not stop the taker. A document written to break out of it would find the person's account behind it. A scan has no text, so the document is kept with its name, and only the name finds it.

**The taker is started anew** when somebody names the computer or joins it, because it reads both only at its start. Its service starts it with the two settings of Node that keep it within its memory.

**The first card.** On a computer without cards the taker asks for the name of the area and writes a card, unless another tool was faster. It never changes one that is there.

## The code

One repository, all in English, in TypeScript that Node runs as it is. Node brings SQLite and TLS. A release holds Node, pdf.js, which is the only package that ships, and the program of llama.cpp for its system, in one file with one checksum.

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
install/                 what belongs to the administrator: the service, the user, the three scripts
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
| `both/conversations` | the forms in which each agent's program writes, and what a line holds | | |
| `both/line` | the messages and their versions, the lines to the store's helpers, what the taker leaves for `records` | `store-line`, `helper-lines` | areas, answers |
| `both/room` | how much room a disk has, and which disk a folder lies on | `disk-room` | |
| `store/records` | pieces, numbers, places, files, made anew | `records`, `files`, `register`, `places` | areas, conversations, line |
| `store/person` | the proof, the sitting, the five tries, the signed orders | `proof`, `orders` | |
| `store/search` | the follower, words, meaning, before you ask | `index`, `index-writing`, `vectors`, `meaning-model` | records, conversations, areas, answers |
| `store/handing` | which conversation was handed what | `given` | |
| `store/removing` | delete, move, apart, let in, shorten, the proof by signs | | records, search, handing, person, conversations |
| `store/copies` | the night, the second place, going back | `night-copy`, `second-place` | records, removing, person, room |
| `store/state` | computers, sources, losses, what waits for the person | `computers` | copies, removing, person |
| `store/answering` | find, read, list, files, how far it looked, `given` | | search, records, handing, state, answers |
| `taker/sources` | what has grown in each source | `source-sessions`, `source-databases`, `source-workspace`, `source-boards`, `source-tools` | areas, conversations |
| `taker/documents` | a document's text | `document-text` | |
| `taker/bringing` | what waits, what was brought, orders | `waiting`, `laid-out`, `note` | sources, documents, line, room |
| `asker/asking` | what may I ask, `records open`, the five tools, a newer release | `caller`, `terminal`, `own-taker`, `releases` | line, answers |

`both/faults` and `both/time` may be used by all. Every port has two sides: the real one in `adapters/`, and a simulated one in `sim/ports/`. One suite in `test/contracts/` runs on both. The column "It uses" has no circle, and it may not get one.

**One composition for each program.** `src/store/app/` has `store.ts`, `writer.ts` and `reader.ts`. Each gets its ports and gives back what the doors call. The programs hand it the real sides, the simulator the simulated ones.

**What runs only on macOS** stands in `install/` and in one adapter of `disk-room`. It also keeps the archive out of Time Machine, whose copies no deletion reaches. Windows is not supported.

## Limits

Goals, until `test/sizes/` measures them on invented archives.

| What | Limit | How it is checked |
|---|---|---|
| a question by words over 300,000 entries | 300 ms; the first one after a quiet time 1 s | 18 kinds of question, 20 times each |
| a question by meaning as well | 1 s with the model in memory, by words alone after 3 s | the same |
| memory | store 100 MB, and up to 400 MB while one of the longest deliveries comes in, writer 500 MB, reader 250 MB, taker 160 MB, and up to 260 MB while it brings one of the longest lines, model 1.5 GB | the peak at 1 GB and at 10 GB of records is the same |
| one step of the writer | 1 s; packing a whole file 5 s | the longest step in the run |
| from a message to finding it | 3 minutes by words, an hour by meaning on a small server | a day in the simulator; counting speed on the real machine |
| a deletion of a conversation that ten others read | the key stops opening after 100 ms, all is done after a minute | real files |
| a file with 256 MB of lines made anew | 10 s | real files |
| a closed file | a third of its lines, or less | invented conversations with pictures |
| a night | one minute | real files |
| the index | 2.5 times the text of long messages, 5.6 times that of short ones | measured on an invented archive |
| a computer where nothing happens | 2 KB each minute, and under 1% of one core | the shipped taker for five minutes |

## The simulator

It runs the real code of all programs in one process, in an invented world. Only what lies outside is replaced: disks, network, the lines between programs, clocks, the programs of others.

**The world is the design's, and a little more:** harbor keeps another time zone than the laptops, wren joins, and a stranger has no key. Their months hold what goes wrong in real ones: a mail whose title gives an order, a letter with an ID number, a list of telephone numbers that looks like one, a pasted text, an answer nobody signed, a conversation that changes its folder or its project, one that both T3 and Claude Code keep, a line that cannot be read. A second world is one laptop.

**Each program** is its own composition over its computer's simulated disk. The simulated lines turn each message into text and back, so no two programs share an object by mistake.

**Moves.** The journal writes each one down:

- somebody says, writes or opens something; a mail comes; a program deletes its old conversations, or copies one into a new file;
- a computer sleeps, wakes, joins, is set up anew with an empty folder, or speaks the older version of the messages;
- time passes; the clock of one computer is set, or runs ahead of the others, the store's too;
- the line breaks: the next message is lost on the way there, its answer is lost on the way back, or both are slow;
- a program is killed while an operation is held, before or after it reached the disk, a reader or the writer alone too. The same disks get a new composition;
- an agent sends any message with its computer's key, or changes what lies in the taker's folder;
- the disk fills up; one byte in a file changes; "Blue" is pulled out in the middle;
- night comes, file by file, and other moves fall between; the person deletes, moves, takes a key back, goes back to a copy.

**After each move, these hold:**

1. Whoever may not read an area gets nothing from it: no word, title, name, count or date, in no answer, refusal, error or log.
2. Each thing a taker has seen is in the store, or waits with the taker, or was deleted, or is named as lost.
3. No thing stands twice in an answer, and none in two areas.
4. Nothing deleted is in an answer, a file, the index, or a copy after the date the person was told. It does not come back, whoever offers it, under whatever name.
5. If everything that is told `safe` were let go now, and the store's disk broke, nothing told `safe` would be missing, no attachment either. Without a second place the same holds for any one file that is damaged.
6. An answer says there is nothing only when all that is searched was looked at. The world knows what there is.
7. A key opens the same thing as before, or nothing.
8. No answer to an agent says that something is kept apart, or lets it be seen from a count.
9. What others wrote stands between the marks wherever it is quoted.
10. No word of an agent or a program stands as the person's but where "What still gets past this" admits it, and none that nobody signed as signed.
11. With the clocks of the computers a few minutes apart, the same moves leave the same archive, but for the times that are shown.
12. An index made now from the records equals the one that grew.
13. Nothing waits behind a thing that cannot be read.
14. After a quiet day nothing waits: everything is in the records, found and copied, and each deletion that could end has ended.
15. What stays for good is whole, and nothing is cut before its time.
16. There is always one night that can be restored, once the first one was made.

**Scenarios, one file each:** each table of the design's section 12; the first day; each row of "When the line breaks"; a deletion while kestrel sleeps, offered again when it wakes; a deletion or a delivery during a night, and going back to that night; a night that fails; a move, the conversation goes on, and then a restore; kestrel set up anew after a card changed; a restore with finch lost; a card that takes a right away while a question is under way; an agent that asks in a conversation that was moved, and in one whose card changed; an open file damaged at noon; a command whose result comes after the night; a note that is changed back; an index that is gone. Random days with a seed go beside them, and a seed that broke something stays as a test.

### How the tests stay within seconds

- **Tests of behaviour run in one process** and wait for nothing but an event. The one real thing in them is SQLite in memory, because a second search engine would find other words.
- **Made-up months are made once** and kept as a saved world.
- **The run says where its time went.** It fails on a skipped test and above its budget, at first 30 seconds of processor time for all tests of behaviour.
- **Builds and tests run in a container,** so they find the same Node and the same Lawcheck on every computer. GitHub runs the same checks without the container, on the same major version of Node. The container's file lies outside the folders in which the law asks for a type. Only what needs a Mac or a whole system to install on runs outside.

**What needs the real thing is tested apart:**

| What | With what | When |
|---|---|---|
| the real side of each port | real files, TLS and started programs on this computer, invented folders of each program | with a change of that adapter, and all of them before a release |
| the writer killed at 200 random places, and the files compared with those of one never killed | real files | before a release |
| a deletion, and then the bytes of every file, the journal too | real files | the same |
| the shipped programs from outside, and the wall | started programs on empty folders | with each batch of changes |
| installing and updating, with one release for each reason to refuse it | a throwaway Linux computer; a Mac | when `install/` changes, and before a release |
| whether the search by meaning finds what it should | the real model, invented texts, questions with known answers | when the model, the cutting or the list changes |

## The law

`.lawcheck/law.yaml` says for each file by its path what it is, what it may use and which rules it keeps. Whoever builds does not change it.

`node .lawcheck/faults/run.mjs` proves the law without any code of the product: it lays out one right file of each kind, and then plants one fault after the other.

### The kinds of files, and why each stands alone

| Type | Why |
|---|---|
| `domain`, `use-case`, `wording`, `port`, `offers`, `composition`, `door`, `program` | The folders of "The code". A port holds one need from outside, so the simulator replaces exactly that. A program alone takes real sides |
| `fence` | It alone may unwrap words from outside |
| `adapter` | The real side of a port, the only place where a real disk or program is touched |
| `adapter-of-records`, `adapter-of-a-source`, `adapter-of-time-and-chance` | Records are never changed in place, a source is only read, and nobody else may ask what time it is |
| `database` | Its settings decide whether a deleted text is really gone |
| `json` | What Node reads out of JSON fits everywhere, also where only a leave may stand |
| `installing` | It runs as the administrator, also when an agent typed the command. So it stays small enough to be read whole |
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
| `one-place-only` | A log, a temporary folder, a call, a package are ways out for words. Each has one place, or none |
| `databases-open-in-one-place` | Without the settings a database keeps deleted text, and loses the last write in a power cut |
| `sources-only-read` | The files belong to somebody at work |
| `runs-as-records` | What a release brings may not run as the administrator |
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

**The exceptions** stand in `.lawcheck/rules/lib/allowed.mjs`, each with its reason: the ports `index` and `index-writing`, whose simulated side is SQLite in memory, what the inner rings may import, where each thing of `one-place-only` stands, `src/store/search/domain/languages.ts`, the one file with the words by which the search knows a language, and `sim/worlds/polish.ts`, the one file with invented texts in another language.

### What the law cannot see

| What | What sees it |
|---|---|
| whether a door takes the computer's name from the key or from the message | the test from outside, which brings a message with another name in it |
| `mayRead` asked with cards that the caller made or changed itself | the test from outside: whoever may not read gets nothing |
| a leave that other code made, past the type check | the wall, which never gave it. A planted forgery for each way of making one shows that it does |
| a leave that somebody kept | the scenario of a card that takes a right away while a question is under way |
| an adapter that hands out a title as plain text | the type check: the port asks for the wrapped kind |
| a statement to the database put together from pieces | the writer killed at 200 places |
| what the taker removes outside its own folder | the contracts of `waiting` and `laid-out`, with a stranger's file beside theirs |
| an order that is decided by a clock's time after all | sentence 11 |
| a deletion that nobody waits for | sentences 4 and 14 |
| a missing index told as "there is nothing" | sentence 6, in the scenario with an index that is gone |
| the reader for agents that opens `apart/` | sentence 8 |
| a passphrase kept as a fast checksum | the contract of `proof`, which reads the kept form and what one try costs |
| a service that leaves its folder open | the test of installing, from another account. It tries to open the files, because a computer may switch off the settings of a service |
| a script in `install/` that runs something of a release as the administrator; a real name in an example; a use between parts that the table does not have; a foreign word without letters of its own, beyond a short list of Polish ones; a number in the log that is somebody's, such as a telephone number; a commit message | whoever reviews the change |

## What comes later

| Not in the first release | What a person sees |
|---|---|
| `records sql` | the command says that this release does not have it |
| asking several stores at once | `records open --store mill` asks one at a time |
| conversations of further programs, such as OpenCode | they do not stand under `GATHERED` |
| text in scans, and old Word files | the document is found by its name only |
| ID numbers of further countries | such a document is found by agents until somebody puts it apart |
| another proof that it is the person | the passphrase |
| a copy that lies with another computer | the state asks for a disk or a folder |

**A copy with another computer** has what it needs already. The store never calls, so that computer fetches the night, reads it back and tells the store its number, and `safe` counts from there. Still open is how the copy is locked, because agents of that computer could read it.
