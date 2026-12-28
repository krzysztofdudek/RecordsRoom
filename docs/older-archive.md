# Records Room: an older archive

Somebody who already has an archive can bring all of it over. The first part is for them. The second part is for whoever builds the small program that hands the old one over. The world and the sections are those of [design.md](design.md).

**The way in is built.** Once a card names the computer for the source `older`, all that the older archive offers comes in, each thing whole, into a folder of its own. What was kept apart there is kept apart here. What has no area waits, and 45 GiB stay free. **The rest is not built yet:** the command `older` with all its words, the search in what came, the comparison, and its place in the nightly copy.

**What you had forgotten there is not heeded yet.** The list of it waits in the older archive and stops nothing. So a copy of such a thing that the older archive still offers would come in.

Lena has an older archive on harbor, Cabinet. She put Records Room there on 3 September. The next evening:

```
harbor> older
Cabinet, on harbor, offers:
  conversations with agents       2,310   since 3 March 2025. Claude Code 1,904, Copilot 406
  files beside them               5,912   printouts, pictures, documents, films
  rows that it had taken from T3 96,418
  folders that were read in          14   with 3,120 documents. They become collections
  Teams, mail, meetings          10,377   messages, mails, meetings
  answers, and reasons for them     109
  kept apart                         37   documents
  of a kind unknown here          1,204   they come in as they are
  of no known area                    6   conversations. They wait for your yes: older whose
  forgotten on your word             12   things. They do not come, and nothing brings them back,
                                          but for 3 of which Cabinet has no checksum any more

  All the rest comes, and stays whole whatever you chose under "keep". Nothing changes in Cabinet.
  Room   3 GiB. harbor has 89 GiB free. Nothing more comes from Cabinet when fewer than 45 are.
         While Cabinet stands, it is the copy of what came from it. The nightly copy leaves that out.
  Time   about 5 hours, by a trial of one minute. Questions and new things go first.
To begin, type: older begin
```

## While both stand

- **It stops and goes on by itself,** after a restart too, and a second time does no harm. When room gets short it waits, and the state says so.
- **It leaves 45 GiB free on harbor.** Another number of GiB stands in `~/.local/share/records-room/older-floor.txt`, alone in the file. Below the number nothing more of Cabinet is taken. It begins, and goes on after a stop, once 4 GiB more than that are free. When something else than a number stands there, nothing of Cabinet comes in until that is mended.
- **Both answer.** Until all is here, an answer begins with `Looked at part` and sends the agent to Cabinet as well (section 12, `older-coming`). The state says: `Cabinet: 1,612 of 2,310 conversations are here, back to 2 June 2025. About 2 hours are left.`
- **Cabinet goes on gathering.** What comes in through it alone, such as mail, follows here each hour. So do conversations held outside T3, for as long as Cabinet stands. Once it has gone, they are counted and not taken, like all others.
- **Each thing stands once,** also when it came from T3 and from Cabinet.
- **A key of Cabinet opens the same thing here,** for good.
- **What does not fit comes in as it is.** A thing in a form unknown here is kept whole. A key opens it, no search finds it, and the state counts it. Where Cabinet did not know something, a result says so: `nobody knows who`, `computer unknown, through an older archive`, `[cut by the older archive]`.
- **What you had forgotten in Cabinet stays forgotten.** Its list comes over before anything else, as marks without words. Nothing with such a mark comes in, be it from Cabinet, from T3, from an old file of an agent's program or from a collection. Some of its words may still lie in Cabinet's files. They do not come either, because the list counts. If one of these things is here already, the state names it under `WAITS FOR YOU`, and your passphrase deletes it as in section 9. A thing without a checksum in the list could come in as a copy from elsewhere.
- **What you moved into a part of Cabinet that agents do not read** is not forgotten. It comes over and is kept apart.
- **A deletion** takes a thing out here, and names Cabinet as out of reach.
- **The reasons** for a decision stand below its answer when you open it. `records list reasons` lists them all.

**Whose it is.** A conversation of which Cabinet knows no area waits there. An agent on harbor looks at each and proposes one, with its reason, and you say yes to the whole list. That can be later, and nobody reminds you. But they count as missing here, so Cabinet cannot go while they wait:

```
harbor> older whose
6 conversations are of no known area. They wait in Cabinet, and no agent finds them here.
Claude Code proposed on 5 September:
  c-881    finch, 4 May 2025     Studio   its folder was studio/till       "Set up the till test for the two floors."
  c-902    finch, 11 May 2025    Halden   it names Eldmoor                 "Which of the two drawings is the newer one?"
  …
  If all of it is right: older whose yes
  To change one first: older whose c-902 Studio · To leave one behind: older whose c-881 leave
```

**Who wrote it.** This archive reads each line anew and does not take over what Cabinet thought. Three kinds of message were often wrong in older archives:

- What you wrote while the agent still worked stands in the file of Claude Code in a line of its own kind. It is yours.
- When you quoted an answer and commented on it, the comment is yours.
- The copies in a thread that moved to another computer are written by whoever wrote the original. Without the original they read `nobody knows who`.

**What Cabinet only guessed to be yours** stands as `probably the person`. You find it among your words, and never under the first heading of section 3.

**A message that Cabinet had as yours and that is not yours here keeps Cabinet standing, until you agree to the reason.** From yours to probably yours is no such message. It is named, and nothing is lost.

## The comparison

Each archive writes plain lists of what it holds, read anew from its disk. Nothing noted on the way counts. Any program that compares two files then shows whether they are the same.

```
harbor> older lists ~/Compared
Read anew on 5 September 2026, 22:10 to 22:30. The last thing came from Cabinet at 21:58.
  things.tsv       4,237,691 lines, one for each thing that came from Cabinet
  writers.tsv      1,020,377 lines, who wrote each message
  otherwise.tsv        1,371 lines, what is read otherwise here, or was damaged before it came
  forgotten.tsv           12 lines, forgotten on your word. Nothing of them is here, as far as Cabinet still knows them
Now let Cabinet write its own: things.tsv, writers.tsv, forgotten.tsv and places.tsv. Then compare them: diff
```

| File | A line holds | Who writes it |
|---|---|---|
| `things.tsv` | kind, name in Cabinet, `newest` or `earlier`, area, time (of a meeting its beginning and its end), kept apart or not, size, checksum, older keys | both |
| `writers.tsv` | kind, name in Cabinet, who wrote it | both |
| `otherwise.tsv` | each message whose writer is another one here than in Cabinet, with both and the reason. Each thing that did not fit the checksum Cabinet had noted for it | Records Room |
| `forgotten.tsv` | each thing that was forgotten on your word: kind, name in Cabinet, checksum. Records Room leaves out a line when something of it is here, so one that came back shows as a difference | both |
| `places.tsv` | each table and each folder on Cabinet's disk, how many rows or files it has, and what became of them: `offered`, `made anew`, `moved`, `forgotten` or `left behind`, with why. `moved`: Cabinet has it no longer where its number says, but in another place, and offers it from there. It has a line for each of these, so that the numbers add up | Cabinet's program |

- **No word of a thing stands in them,** so an agent may write and compare them too, with `records older lists`, for every area. That goes on the store's own computer alone. On any other, `records older` says only how far the asker's own area has come.
- **An agent's list leaves out what is kept apart,** and says so: `What is kept apart, if there is any, only the person can compare: records open older lists`
- **They need the records and not the search,** so they may be written before the search has read all that came.
- **Who wrote it** is compared apart, and Cabinet's word is never the measure. What this archive reads in the line counts, and `otherwise.tsv` says why. For Lena it names 904 messages written while the agent worked, 331 comments on a quotation, 52 that Cabinet had by a guess, 83 copies in threads that moved, and one picture that was damaged before.

## When Cabinet may go

No command says so. Somebody goes through this list with you, such as an agent on harbor, and writes beside each line who looked, when, and what they saw. The sheet lies in your Workspace.

| | What has to hold | What shows it |
|---|---|---|
| 1 | Nothing is missing here, and nothing differs | The lists of both, written after the last thing came into Cabinet. `things.tsv` is the same, but for what you left behind under `older whose`. `forgotten.tsv` is the same, so nothing that you had forgotten came back, as far as Cabinet still knows it. Each difference in `writers.tsv` stands in `otherwise.tsv`, and you have seen each kind of reason. A message that Cabinet had as yours and that is not yours here needs your yes |
| 2 | Somebody else found the same | A person or an agent who had no part in it writes the lists and compares them again. They also count every table and every folder on Cabinet's disk with tools of the system, and hold that against `places.tsv`, because a program that forgot something forgets it in its list too. What is `left behind` needs your yes, each by its name |
| 3 | The same questions find at least the same | The search has read all that came. Then, before anybody has seen a result, somebody picks at least 40 questions that were really asked, and asks both archives. Two reasons count for finding less: the thing stands only in what a command printed, and that is not searched here. Or it was forgotten on your word, and Cabinet still found its words |
| 4 | Nothing comes in through Cabinet alone any more | You switched off the gathering in Cabinet, and what came until then is here. Conversations held outside T3 are the one exception. **T3 alone also has to keep what Cabinet took from the files of the agents' programs.** Somebody holds the long results in T3 against those files once, for each program and the way in which T3 runs it now. With Copilot an older way kept only the last 8,000 characters and named no file for the rest. If the present way does that too, the taker first learns to read these results, and nothing else, from Copilot's own files |
| 5 | A copy of this archive holds all of it | `copies include Cabinet` was typed, and the state names a copy made after that |
| 6 | Nobody asked Cabinet for 7 days | Cabinet's own notes of who asked it |

**Cabinet goes only when all six hold and you have written your yes under the sheet.** Then you delete it yourself. Records Room never does.

```
harbor> copies include Cabinet
From tonight the copies hold what came from Cabinet too. That takes 3 GB more, and harbor has 4 GB to spare.
```

- **The way back:** until then Cabinet is as it was. `older undo` shows its list, asks for the passphrase, and takes out here what came from Cabinet and nothing else. Once Cabinet is deleted, the way back is the copy.
- **When the disk hardly holds both,** only the things themselves have to fit beside Cabinet. For their copy, name a second disk, or delete the copies that Cabinet made of itself, once the second line of the list holds. Cabinet goes last.

## What the program of the older archive hands over

It speaks as [handing-over.md](handing-over.md) says and offers all it has: the latest first, each thing whole and as it stood. It changes nothing in the older archive, and it may be stopped and asked again from any number. A card has to name this computer for the source `older` in each area.

Beside the kinds that stand there it has seven of its own:

| `kind` | What it is | It carries |
|---|---|---|
| `forgotten` | what the person once had it forget. These come before anything else | `about`, the kind that it was; `was`, the keys it had; `sums`, the checksums of its files or texts, each with its `said` when it is a message; `program`, `conversation` and `thread`, the ids it had there; each as far as it is still known. Never a word, a title or the name of a file |
| `conversation` | that there was one | `program`, `conversation`, `computer`, `title`, and `of`, the conversation of the agent that started this one |
| `line` | a line as an agent's program wrote it | `program`, `conversation`, `computer`, `line` (its number), `words`, `who`, `who_by` |
| `row` | a row of T3, each version of it. It is searched, and where a line says the same, that stands once | `thread`, `conversation`, `computer`, `version_of`, `words` (the row as it stood), `who`, `who_by` |
| `file` | a file beside a conversation, or one of a folder that was read in | `conversation`, or `collection` with the name; the file under `files` |
| `reason` | why the person once decided something | `decision`, the key of the answer; `words`; `message`, the key of the message where they said it; `question`; `set`, the name of the list it stood in; `paired_by`, who put the two together |
| `raw` | anything it has no other kind for | `about`, what it calls this itself; `words`, or the file under `files` |

```json
{ "at": 90412, "from": "studio", "id": "session/881/line/14", "version": 1, "kind": "line", "area": "Studio",
  "said": "2025-05-04T17:02:11+02:00", "program": "Claude Code", "conversation": "2ce07b19", "computer": "finch",
  "line": 14, "words": "{\"type\":\"user\", …}", "who": "typed", "who_by": "t3", "was": ["c-20418"] }
```

- **`area`** says whose it is, because nobody can tell from a folder any more. Without it the thing waits under `older whose`. An agent proposes the areas with `records older whose propose <file>`, one line for each: `{ "key": "c-881", "area": "Studio", "why": "its folder was studio/till" }`
- **`who`** is what the older archive took it for, `typed`, `pasted`, `answering`, `spoken`, `an agent`, `a program` or `nobody`, and `who_by` how it knew: from the `line`, from `t3`, or by a `guess`. It counts only where neither the line nor the row says it. `a program` counts also against a line that looks typed, because a prompt that a script sent in a terminal looks the same. The person by a `guess` stands as `probably the person`.
- **An answer** that the older archive had stands as `the person, answering`, like one from Front Desk. A signature that came with it is kept as it came, and nothing here reads it.
- **`sum`** is the checksum of the thing's own bytes, as the older archive noted it when the thing came in. When it does not fit, the thing comes in all the same, and the person reads that it was damaged before. Where none was noted, the field is left out.
- **`"apart": true`** marks what it kept away from agents. It goes apart here too. So does what was moved into such a part later. That is not forgotten, even when its raw file went at the time.
- **What it does not know** it leaves out, and never guesses, such as the computer. **What it cut** it marks with `"cut": true`.
- **What the person had it forget** is what their orders there say, and not what is gone. The program hands over what the older archive still knows of it. Of some things only a number may be left, because the raw file went with its checksum. Then that number is the `id`. A copy of a thing without a checksum could come in from another folder, so `older` says how many there are. Words of it that still lie in the raw files or the index are never offered.
- **Which text of a file is the present one,** it says from what it works with and not from its raw records, because those may not note that a file went back to an earlier text. Such a file is offered once more with that text, as its newest `version`. In the same way `ends` of a meeting that was cut shorter is the end it has now.
- **What was taken back there** while both stand, such as a message that somebody removed in Teams, is offered once more, `withdrawn`. What the person has it forget meanwhile comes as one more `forgotten`.

**Rows for the search by meaning** may come along when they were made with the same model file, so that nobody counts them again: `numbers { "after": 0 }` gives each `row` with `text` and `model`, the checksums of its text and of the file.

**For the comparison** it writes its four files of "The comparison" itself, read anew from its disk and not from its notes, and without Records Room.

- The fields of a line are parted by a tab. The lines are sorted by their bytes. A time is in UTC, `2025-05-04T15:02:11Z`. A field that is not known is empty.
- `who` has the words that stand above. Records Room writes `guess` for `probably the person`, so these messages show in the comparison too.

```
line	session/881/line/14	newest	Studio	2025-05-04T15:02:11Z		1204	sha256:9b1f…	c-20418   (things.tsv)
line	session/881/line/14	typed                                                                (writers.tsv)
file	import/12/page/3	sha256:41c0…                                                         (forgotten.tsv)
cabinet.db, table lines	4118204	offered                                                          (places.tsv)
tmp	12	left behind	half-written files
```

- **Every table and every folder** stands in `places.tsv`, also one that the program does not know. That one is `left behind` until the person agrees to it.
