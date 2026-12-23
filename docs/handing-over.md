# Records Room: handing something over

For whoever builds a tool that has something for Records Room. The world and the sections are those of [design.md](design.md).

A tool only says what it has, and the taker on the same computer fetches it, also while the store is away. The assistant on kestrel, with a question it put to Lena on 9 December:

```
items { "after": 418 }
```

```json
{ "items": [
    { "at": 419, "from": "halden-account", "id": "question/214", "version": 1, "kind": "answer",
      "said": "2026-12-09T15:20:00+01:00", "person": "Lena Brandt", "self": true,
      "question": { "by": "the assistant", "text": "Which floor plan goes to Tomas Reyl?" },
      "words": "The one with the new doors.",
      "files": [ { "name": "floor plan.png", "bytes": 48200 } ] } ],
  "up_to": 419 }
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
| `later` | the store cannot take these yet, such as a kind it does not know. The state tells the person why | it keeps them; the taker asks for them again |
| `unreadable` | these cannot be read, and nothing behind them waits | it mends them and offers a new version |
| `deleted` | the person deleted them | it deletes its own |
| `done` | these deletions are finished | it tells the person |

- After a restore `here` is lower, and the tool offers again from there. A tool whose areas lie in two stores hears `kept` from each.
- `from` is the account, the folder or the repository a thing comes from. By it the taker knows from the cards whose area the thing is.
- An `id` counts within its tool and its `from`. A higher `version` replaces the earlier text in what is found, and the same one twice stands once.
- `"self": true` marks the person whose archive this is. Others stand as `another person`, by name.

**What a tool handed to an agent** is offered in the same way, so that a deletion finds it:

```json
{ "at": 77, "from": "halden-account", "id": "handed/31", "version": 1, "kind": "handed",
  "said": "2026-12-10T10:52:00+01:00", "ids": ["meeting/2026-12-07-returns-weekly"],
  "program": "Claude Code", "conversation": "6b1f0c52" }
```

`ids` are of the same `from`, and `conversation` is the id that the agent's program gave it.

**A deletion that starts there.** Lena deletes a meeting in the assistant, and it asks her for the passphrase. The first call gives the list of section 9 and deletes nothing. The second deletes:

```
delete { "from": "halden-account", "id": "meeting/2026-12-07-returns-weekly", "passphrase": "…" }
delete { "from": "halden-account", "id": "meeting/2026-12-07-returns-weekly", "passphrase": "…", "yes": true }
```

```json
{ "deletion": 8, "state": "under-way", "waits_for": ["mill", "copies"] }
```

Without the passphrase each call gets `Only the person can do this.` When it is finished, 8 stands in `done`. While the store is away, the assistant keeps the request.
