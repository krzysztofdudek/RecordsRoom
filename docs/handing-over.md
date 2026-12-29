# Records Room: handing something over

**The way in is built.** The taker starts a tool, asks it with `items` and `file`, brings all its kinds to the store, and answers `kept` with `here`, `later` and `unreadable`. **What came in is searched:** a message, a mail, an event, a meeting and an answer are found by their words and titles and opened with what stands in their chat or thread, and what was taken back is found no more. An attached file is kept and not looked into, and the answers say so. **The rest is not built yet:** `safe` is always 0, and `deleted` and `done` are empty, so a tool keeps all of its own. Nothing answers `given` or `delete`.

For whoever builds a tool that has something for Records Room. The world and the sections are those of [design.md](design.md).

A tool only says what it has, and the taker on the same computer fetches it, also while the store is away. To be found, the tool puts one file into `~/.oma/records-room/config/tools/`. The taker starts what it names and speaks with it, one call and one answer to a line:

```json
{ "tool": "the meeting recorder", "start": ["/opt/meeting-recorder/bin/recorder", "hand-over"], "deletes": true }
```

The taker starts it without a shell. The tool gets an environment with two names and nothing else: `HOME`, and `PATH`, which is always `/usr/local/bin:/usr/bin:/bin`. So `start` names whole paths, that of a Node or a Python before a script too. What the tool needs besides, it reads from a file of its own.

`deletes` says that a deletion can start there (below). Without it the person deletes in the archive.

The meeting recorder on kestrel, with a question it put to Lena on 9 December:

```
items { "after": 418 }
```

```json
{ "items": [
    { "at": 419, "from": "halden-account", "id": "question/214", "version": 1, "kind": "answer",
      "said": "2026-12-09T15:20:00+01:00", "person": "Lena Brandt", "self": true,
      "question": { "by": "the meeting recorder", "text": "Which floor plan was on the screen?" },
      "words": "The one with the new doors.",
      "files": [ { "name": "floor plan.png", "bytes": 48200 } ] } ],
  "up_to": 419, "series": "3f9c" }
```

The taker fetches each file with `file { "from": "halden-account", "id": "question/214", "name": "floor plan.png" }`. Then it says what became of them:

```
kept { "store": "ha", "here": 419, "safe": 396, "later": [], "unreadable": [],
       "deleted": [ { "from": "halden-account", "id": "meeting/2026-11-23-returns-weekly" } ], "done": [] }
```

| `kept` says | It means | What the tool does |
|---|---|---|
| `here` | the store has everything up to this number with its files, except what stands under `later` and `unreadable` | it need not offer them again |
| `safe` | a copy of the store has them (section 7) | only now it may let go of its own |
| `later` | the store cannot take these yet, such as a kind it does not know, or one that no card asks this computer to bring. The state tells the person why | it keeps them; the taker asks for them again |
| `unreadable` | these cannot be read, and nothing behind them waits | it mends them and offers a new version |
| `deleted` | the person deleted them | it deletes its own |
| `done` | these deletions are finished | it tells the person |

- `store` is the sign of the store, with which all its keys begin.
- After a restore `here` is lower, and the tool offers again from there. A tool whose areas lie in two stores hears `kept` from each.
- `from` is the account, the folder or the repository a thing comes from. By it the taker knows from the cards whose area the thing is.
- An `id` counts within its `kind` and its `from`, whichever tool offers it. So it is the one that the source gave, such as the Message-ID of a mail. When another tool offers the same things later, each still stands once.
- A higher `version` replaces the earlier text in what is found, and the same one twice stands once.
- `series` names the counting behind `at`. A tool that lost its counting begins a new one, and the taker asks from 0 again.
- `"self": true` marks the person whose archive this is. Others stand as `another person`, by name, and without `person` it is `nobody knows who`.
- `was` holds the keys that a thing had in an older archive. Each of them opens it here too.
- An agent's program and T3 offer nothing in this way, because the taker reads T3 itself. It fetches the answers of Front Desk itself too. A folder of the person's comes in as a collection (section 13).

**A message, a mail, an event and a meeting** carry this, beside `at`, `from` and `version`. `in` is the chat or the thread that it belongs to, by which it is opened with what stands around it. Each may carry `files`, `self` and `was`, as the answer above, and each line of a meeting `self`:

```json
{ "id": "message/8841", "kind": "message", "said": "2026-12-09T08:55:00+01:00", "person": "Ines Marchetti",
  "in": "chat/72", "title": "Returns core team", "words": "Cash refunds stay at the till. They never went through Returns." }
{ "id": "mail/2207", "kind": "mail", "said": "2026-12-09T14:50:00+01:00", "person": "Tomas Reyl",
  "to": ["Lena Brandt"], "in": "thread/310", "title": "Floor plan", "words": "Please send me the one that counts." }
{ "id": "event/371", "kind": "event", "said": "2026-12-01T09:00:00+01:00", "person": "Tomas Reyl",
  "to": ["Lena Brandt", "Ines Marchetti"], "title": "Returns weekly", "words": "",
  "begins": "2026-12-14T11:00:00+01:00", "ends": "2026-12-14T11:45:00+01:00" }
{ "id": "meeting/2026-12-07-returns-weekly", "kind": "meeting", "title": "Returns weekly",
  "begins": "2026-12-07T11:00:00+01:00", "ends": "2026-12-07T11:45:00+01:00",
  "lines": [ { "said": "2026-12-07T11:20:00+01:00", "person": "Tomas Reyl",
               "words": "The 40 scanners land on 15 January, so nothing can go live on the floor before the audit is over anyway." } ] }
```

**Taken back.** When Ines removes her message in Teams, the tool that brings Teams offers it once more, with a higher version:

```json
{ "at": 431, "from": "halden-account", "id": "message/8841", "version": 2, "kind": "message", "withdrawn": true }
```

It is no longer found, and the records still have it. Only a deletion takes it out. A message that was changed comes with a higher version and its new words. That a file is gone from a folder says nothing, and is offered as nothing.

**A go-between will do.** Some programs only lay their things into folders, such as mail, messages of Teams or transcripts of meetings. A small program that reads these folders and answers `items`, `file` and `kept` is all it takes. It keeps a list of its own, with the number, the version and the checksum of each thing, and changes nothing in the folders. What the person deleted it does not offer again. When another tool takes over, it offers the same ids, and only the card names another computer, if it is another one.

**What a tool handed to an agent** is offered in the same way, so that a deletion finds it:

```json
{ "at": 77, "from": "halden-account", "id": "handed/31", "version": 1, "kind": "handed",
  "said": "2026-12-10T10:52:00+01:00", "ids": ["meeting/2026-12-07-returns-weekly"],
  "program": "Claude Code", "conversation": "6b1f0c52" }
```

`ids` are of the same `from`, and `conversation` is the id that the agent's program gave it.

**Whether a conversation was handed something.** Only the assistant can ask this, with its own key, which it keeps where no other program reads it. No agent has it among its tools:

```
given { "key": "ha-4kqd7e2mer", "conversation": "6b1f0c52" }
```

```json
{ "given": true, "title": "Returns, question 112", "kind": "answer", "said": "2026-12-04T10:12:00+01:00" }
{ "given": false }
```

- `conversation` is the id that the agent's program gave it. T3's id for the same conversation does as well.
- The no is the same for a key that this conversation was never handed, one that never was, one that was deleted and one of something kept apart.
- When nobody could look, the answer says that, with its `reason` (section 12), and never `false`.
- `title` is what somebody else wrote. The assistant puts it between the `outside` marks before a model reads it.

**A deletion that starts there.** Lena deletes a meeting in the meeting recorder, and it asks her for the passphrase. The first call gives the list of section 9 with a number, and deletes nothing. The second sends that number back as the yes, and deletes. When an agent was handed the thing in between, the list is another one. It comes back, and nothing is deleted:

```
delete { "from": "halden-account", "id": "meeting/2026-12-07-returns-weekly", "passphrase": "…" }
delete { "from": "halden-account", "id": "meeting/2026-12-07-returns-weekly", "passphrase": "…", "yes": 31 }
```

The answers:

```json
{ "list": 31,
  "goes": ["the meeting: 212 lines", "what agents were handed of it, in 1 conversation: Letter to the stores"],
  "stays": [ { "key": "ha-6mtr4x9cyh", "conversation": "Letter to the stores", "said": "2026-12-10T10:58:00+01:00",
               "words": "The scanners land on 15 January, so the letter names no earlier day." } ],
  "later": ["the copy on harbor: it holds this until 16 December, 03:10"],
  "out_of_reach": ["Claude Code on mill: its file of Letter to the stores, until 9 January"] }
{ "deletion": 8, "state": "under-way", "waits_for": ["mill", "copy"] }
```

Without the passphrase each call gets `Only the person can do this.` When it is finished, 8 stands in `done`. While the store is away, the recorder keeps the request.

## An older archive

An archive from before Records Room hands over all it has in the same way, with some kinds of its own. They stand in [older-archive.md](older-archive.md), with the comparison that follows.
