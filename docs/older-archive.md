# Records Room: an older archive

Somebody who already has an archive can bring all of it over. The first part is for them. The second part is for whoever builds the small program that hands the old one over. The world and the sections are those of [design.md](design.md).

**The way in is built.** Once a card names the computer for the source `older`, all that the older archive offers comes in, each thing whole, into a folder of its own. What was kept apart there is kept apart here. It is searched and opened like all else, also by the keys that it had there. What has no area waits, and `older whose` gives it one. 45 GiB stay free. `older lists` writes the lists, and a program compares them. **The rest is not built yet:** the command `older` with its other words, and its place in the nightly copy.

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
  of no known area                    6   conversations. They wait for an area: older whose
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
- **It leaves 45 GiB free on harbor.** Another number of GiB stands in `~/.oma/records-room/config/older-floor.txt`, alone in the file. Below the number nothing more of Cabinet is taken. It begins, and goes on after a stop, once 4 GiB more than that are free. When something else than a number stands there, nothing of Cabinet comes in until that is mended.
- **Both answer.** Until all is here, an answer begins with `Looked at part` and sends the agent to Cabinet as well (section 12, `older-coming`). The state says: `Cabinet: 1,612 of 2,310 conversations are here, back to 2 June 2025. About 2 hours are left.`
- **Cabinet goes on gathering.** What comes in through it alone, such as mail, follows here each hour. So do conversations held outside T3, for as long as Cabinet stands. Once it has gone, they are counted and not taken, like all others.
- **Each thing stands once,** also when it came from T3 and from Cabinet.
- **A key of Cabinet opens the same thing here,** for good.
- **What does not fit comes in as it is.** A thing in a form unknown here is kept whole. A key opens it, no search finds it, and the state counts it. Where Cabinet did not know something, a result says so: `nobody knows who`, `computer unknown, through an older archive`, `[cut by the older archive]`.
- **The files are searched by their words** when they are text, such as notes, code, tables, web pages and subtitles. The title is the folder and the name. Of a very long one the first 1,000,000 bytes are searched, and the answers say how many such files there are. The search by meaning knows only the beginning of a file, about 6,000 characters. What is text shows in the bytes, which have to be UTF-8, and not in the name. A picture, a PDF file or a Word document is found by its name and counts as not read.
- **Long printouts of commands** beside a conversation, in a folder `tool-results`, are found by their name only, as nothing that a command printed is searched. They count as read.
- **Each file opens by its key.** `records read <key> --whole` gives its words, and `records read <key> --into <file>` writes its bytes into a new file, also those of a picture or a film.
- **What you had forgotten in Cabinet stays forgotten.** Its list comes over before anything else, as marks without words. Nothing with such a mark comes in, be it from Cabinet, from T3, from an old file of an agent's program or from a collection. Some of its words may still lie in Cabinet's files. They do not come either, because the list counts. If one of these things is here already, the state names it under `WAITS FOR YOU`, and your passphrase deletes it as in section 9. A thing without a checksum in the list could come in as a copy from elsewhere.
- **What you moved into a part of Cabinet that agents do not read** is not forgotten. It comes over and is kept apart.
- **A deletion** takes a thing out here, and names Cabinet as out of reach.
- **The reasons** for a decision stand below its answer when you open it. `records list reasons` lists them all.

**Whose it is.** A conversation of which Cabinet knows no area waits there, and no agent finds it here. An agent proposes an area for it, and you say yes. That can be later, and nobody reminds you. But they count as missing here, so Cabinet cannot go while they wait. Both of you type on Cabinet's computer. The agent begins:

```
$ records older whose          (on harbor)
6 conversations of Cabinet are of no known area, in 3 groups.
A group is one kind of thing, of one folder and one program.
<<outside 5c1f09ae>>
1    Claude Code
     conversation · session/881 · 4 May 2025, 17:02
     conversation · session/884 · 6 May 2025, 09:40
2    Copilot
     conversation · session/902 · 11 May 2025, 10:15
     conversation · session/903 · 12 May 2025, 08:30
3    Codex
     conversation · session/915 · 2 June 2025, 14:05
     conversation · session/916 · 2 June 2025, 16:20
<</outside 5c1f09ae>>
Look at them in Cabinet under these ids. Only the person sees folders and titles here.
Then propose: records older whose propose <file>
```

What an agent reads here comes to harbor with its own conversation, so it reads no folder and no title. The file has one line for a group or for a single id, with an area or with `leave`:

```json
{ "group": 1, "area": "Studio" }
{ "group": 2, "area": "Halden" }
{ "id": "session/903", "leave": true }
```

```
$ records older whose propose areas.jsonl
Proposed for 4 of 6: Studio 2, Halden 1, left behind 1. The other 2 keep waiting.
The person looks at it in a terminal of their own: records open older whose
```

- **A line for an id counts before the one for its group.** A group stands for what waits in it now. What comes later waits for a proposal of its own.
- **Each file takes the place of the one before.** When a line cannot be taken, nothing is: `Line 3 cannot be taken: nothing with the id session/930 waits. The proposal is as it was.` The same holds for a group that is not there, for one named twice, for an area whose card does not have this computer bring what is Cabinet's, and for an id that two things of different kinds have.
- **Files, reasons and projects of T3** can wait as well, each kind in groups of its own. You know a file by its path, and a reason by its first words.

You see all of it, with your passphrase:

```
harbor> older whose
6 conversations of Cabinet are of no known area. For 4 of them an agent proposed this on 5 September 2026, 14:20:
<<outside 0b7d44e1>>
~/studio/till · Claude Code · to Studio
  4 May 2025, finch · Set up the till test for the two floors.
  6 May 2025, finch · Why does the second receipt stay empty?
~/plans · Copilot · to Halden
  11 May 2025, finch · Which of the two drawings is the newer one?
~/plans · Copilot · stays behind in Cabinet
  12 May 2025, finch · Test
<</outside 0b7d44e1>>
2 have no proposal and keep waiting.
If all of it is right: records open older whose yes. If not, tell the agent what to change, and look again.

harbor> older whose yes
(the same list, and below it)
Studio gets 2 and Halden 1. 1 stays behind and 2 keep waiting.
Type the passphrase again to say yes to exactly this, or press Enter to leave it:
Passphrase for harbor:
Noted. Cabinet hears it in a minute or two, and what was said in them comes in after that.
```

- **The yes holds for exactly what you were shown.** When the agent proposed something else meanwhile: `The proposal is another one now, and nothing was noted. Look again: records open older whose`
- **What stays behind** still stands below the groups, and can be proposed again while Cabinet stands. What went to a wrong area goes to another one with `move` (section 9).
- **Without a proposal** you read `Nobody has proposed anything yet. An agent does: records older whose`. Else both commands say `Nothing in Cabinet waits for an area.` or `No older archive stands on this computer.`

**Who wrote it.** This archive reads each line anew and does not take over what Cabinet thought. Three kinds of message were often wrong in older archives:

- What you wrote while the agent still worked stands in the file of Claude Code in a line of its own kind. It is yours.
- When you quoted an answer and commented on it, the comment is yours.
- The copies in a thread that moved to another computer are written by whoever wrote the original. Without the original they read `nobody knows who`.

**What Cabinet only guessed to be yours** stands as `probably the person`. You find it among your words, and never under the first heading of section 3.

**A message that Cabinet had as yours and that is not yours here keeps Cabinet standing, until you agree to the reason.** From yours to probably yours is no such message. It is named, and nothing is lost.

## The comparison

Each archive writes plain lists of what it holds, read anew from its disk. Nothing noted on the way counts. Then a small program compares the two folders. The lists are plain files, so any other program can compare them as well.

```
harbor> older lists ~/Compared
Read anew on 5 September 2026, 22:10 to 22:30. The last thing came from the older archive on 5 September 2026, 21:58.
  things.tsv       4,237,691 lines, one for each text of each thing that came, and for each file beside one
  writers.tsv      1,020,377 lines, who wrote each message
  otherwise.tsv        1,371 lines, what is read otherwise here, or was damaged before it came
  forgotten.tsv           12 lines, forgotten on your word. Nothing of them is here, as far as Cabinet still knows them
Kept apart are 41 of these things: Halden 29, Studio 12
Now let the older archive write its own: things.tsv, writers.tsv, forgotten.tsv, places.tsv and lists.tsv. Then compare them.
```

| File | A line holds | Who writes it |
|---|---|---|
| `things.tsv` | kind, name in Cabinet, `newest` or `earlier`, area (the one where the thing lies here; where Cabinet knows none, its list has `waits:` and the name of what you were asked about, as below), time (of a meeting its beginning and its end), kept apart or not, size, checksum, older keys | both |
| `writers.tsv` | kind, name in Cabinet, who wrote it | both |
| `otherwise.tsv` | each message whose writer is another one here than in Cabinet, with both and the reason. Each thing that did not fit the checksum Cabinet had noted for it | Records Room |
| `forgotten.tsv` | each thing that was forgotten on your word: kind, name in Cabinet, checksum. Records Room leaves out a line when something of it is here, so one that came back shows as a difference | both |
| `places.tsv` | each table and each folder on Cabinet's disk, how many rows or files it has, and what became of them: `offered`, `made anew`, `moved`, `forgotten` or `left behind`, with why. `moved`: Cabinet has it no longer where its number says, but in another place, and offers it from there. It has a line for each of these, so that the numbers add up | Cabinet's program |
| `about.tsv` | what the comparison has to know of the lists: when they were read, when the last thing came, which days they hold, whether they hold what is kept apart, which areas you gave under `older whose` and what you left behind there, how many things have no time or could not be read, and how many messages nobody could check for their writer | Records Room |
| `lists.tsv` | each list in the folder, how many lines it has, and its checksum. It is deleted before any list changes and written last, so lists that were changed halfway have none | both |
| `differences.tsv` | each difference: what differs, kind, name in Cabinet, what Cabinet has, what is here, and why | the comparison, beside the lists of Records Room |

- **No word of a thing stands in them,** so an agent may write and compare them too, with `records older lists`, for every area. That goes on the store's own computer alone. On any other, `records older` says only how far the asker's own area has come.
- **Files, titles and all else count too.** A file that hangs on a thing, such as an attachment, has a line of its own. The last column of `things.tsv` is a checksum over all other fields of the thing, such as its title, its folder, its path or its question. So none of them can be lost or changed unseen, and no name and no title stands there.
- **An agent's list leaves out what is kept apart.** It always ends with the same sentence, so an agent does not learn whether there is any: `What is kept apart, if there is any, and whether a file is gone from the disk, only the person can compare: records open older lists <folder>`
- **Some days alone** can be written and compared, as a trial: `older lists ~/Week --from 2026-08-24 --to 2026-08-31`. The days are those of UTC, and the last is not among them. A thing without a time is in no such list, and the comparison says how many there are.
- **When something cannot be read here,** the lists say so: `1 thing or file of the archive here cannot be read, and what was in it stands in no list.` Writing and comparing both stop at the room that an older archive leaves free: `Nothing was written, because fewer than 45 GiB are free on the disk with that folder. Lists from before stand as they were.` In a folder with lists of Cabinet nothing is written either.
- **They hold nobody up.** They are made beside the work of the archive, and questions and new things go first.
- **They need the records and not the search,** so they may be written before the search has read all that came.
- **Who wrote it** is compared apart, and Cabinet's word is never the measure. What this archive reads in the line counts, and `otherwise.tsv` says why. For Lena it names 904 messages written while the agent worked, 331 comments on a quotation, 52 that Cabinet had by a guess, 83 copies in threads that moved, and one picture that was damaged before.

**The comparison is a program that somebody starts by hand,** you or an agent, in the folder of the release, which has its own Node. It opens nothing of the archive:

```
$ ./node src/store/programs/compare-lists.ts ~/Compared ~/Compared-Cabinet
The same in both: 4,102,377 things.
What differs:
      1,287  with another writer
         83  the person's there and not here. Each needs the person's yes
What differs for a known reason. Check each number:
        214  in an area here and in none there, by the person's word: Studio 160, Halden 54
          2  kept apart here and not there: an ID number stands in them
Each stands in differences.tsv.
Nobody could check who wrote 8 messages, because nothing here says it: Claude Code 6, Copilot 2.
1 thing was damaged before it came. It stands in otherwise.tsv.
Tables and folders there: 41 offered, 3 made anew, 2 left behind. What is left behind needs the person's yes.
These lists name what is kept apart. Delete both folders once the numbers are noted.
```

- **A reason is known only when this archive has it noted:** you gave the area under `older whose`, or Records Room found the ID number itself. When Cabinet's list is empty in that place, that is a difference like any other.
- **What waited for your word** has `waits:` and the name of the thing you were asked about in place of an area in Cabinet's list, such as `waits:session/903`. The comparison looks up here what you said of that. With an area, it has to lie in exactly that one. What you left behind has to be missing here, and reads `left behind there, by the person's word`, with its number. When it lies here all the same, that is a difference. Without a word yet it reads `missing here, because nobody has said yet whose they are`.
- **A field without a column** that differs reads `with another title, folder or other field`.
- **When nothing differs but for a known reason,** it says `Nothing else differs.` That never stands there when something could not be read, or when what is kept apart was not compared.
- **It says what it did not compare.** Of some days the first line is `Only the days from 2026-08-24 to 2026-08-31, without the last.`, then `412 things here have no time, so they stand outside this comparison.`, and at the end `Nothing else differs on these days.` An agent's lists end here too with the sentence about what is kept apart, whether there is any or not.
- **It compares only whole lists.** Otherwise it says `Nothing was compared.` and why: `These lists are missing:` or `These lists are not as they were written:`, with `things.tsv of the older archive` below it, `No list holds a thing.` or `Both folders are the same one.` Without `lists.tsv` nobody knows whether the others are whole, so it counts as a missing list.
- **Its exit code** is 0 when nothing differs but for a known reason, 1 when something else differs or could not be read, and 2 when nothing was compared. It is 3 when nothing else differs and what is kept apart was not compared, so the comparison of an agent never ends with 0.

**The lists that you write name what is kept apart,** by its name in Cabinet, its size and its checksum. No word stands there, but a short text can be guessed from the last two. Cabinet's own lists name it too, and so does `differences.tsv`. An agent that runs under your name can open them.

- **Where they lie:** on the store's own computer alone, where such an agent could open the archive too, in a folder of their own in your home folder. They open for your account only. Never put them in a repository, a Workspace, a folder that a cloud holds, or one that you share.
- **You compare them yourself,** in a terminal of your own. What an agent reads of them stands in its conversation from then on.
- **They go after the comparison,** and its last line reminds you. Write its numbers on the sheet described below and delete both folders. Whoever looks again writes the lists anew.

## When Cabinet may go

No command says so. Somebody goes through this list with you, such as an agent on harbor, and writes beside each line who looked, when, and what they saw. The sheet lies in your Workspace.

| | What has to hold | What shows it |
|---|---|---|
| 1 | Nothing is missing here, and nothing differs | The lists of both, written after the last thing came into Cabinet. `things.tsv` is the same, but for what you said under `older whose`: the areas that you gave, and what you left behind. `forgotten.tsv` is the same, so nothing that you had forgotten came back, as far as Cabinet still knows it. Each difference in `writers.tsv` stands in `otherwise.tsv`, and you have seen each kind of reason. A message that Cabinet had as yours and that is not yours here needs your yes |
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
| `conversation` | that there was one | `program`, `conversation`, `computer`, `folder`, `title`, and `of`, the conversation of the agent that started this one |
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

- **`area`** says whose it is, because nobody can tell from a folder any more. Without it the thing waits under `older whose`. Of such a conversation the program offers only the `conversation`, and holds back its lines, rows and files. A project of T3 waits as its `row`, which holds its folder.
- **An `id`** names one thing in the whole older archive, whatever its kind. It holds no folder and no title, because an agent reads it under `older whose`.
- **What the person said under `older whose`** stands in each `kept`, all of it each time, so the program need not note it: `"areas": { "session/881": "Studio", "session/902": "Halden", "session/903": null }`. From then on the program offers such a thing with its `area` under its old number, and what it held back under new ones behind the last. `null` means that it stays behind, and nothing of it is offered. Before the first yes there is no `areas`.
- **`who`** is what the older archive took it for, `typed`, `pasted`, `answering`, `spoken`, `an agent`, `a program` or `nobody`, and `who_by` how it knew: from the `line`, from `t3`, or by a `guess`. It counts only where neither the line nor the row says it. `a program` counts also against a line that looks typed, because a prompt that a script sent in a terminal looks the same. The person by a `guess` stands as `probably the person`.
- **An answer** that the older archive had stands as `the person, answering`, like one from Front Desk. A signature that came with it is kept as it came, and nothing here reads it.
- **`sum`** is the checksum of the thing's own bytes, as the older archive noted it when the thing came in. When it does not fit, the thing comes in all the same, and the person reads that it was damaged before. Where none was noted, the field is left out.
- **`"apart": true`** marks what it kept away from agents. It goes apart here too. So does what was moved into such a part later. That is not forgotten, even when its raw file went at the time.
- **What it does not know** it leaves out, and never guesses, such as the computer. **What it cut** it marks with `"cut": true`.
- **What the person had it forget** is what their orders there say, and not what is gone. The program hands over what the older archive still knows of it. Of some things only a number may be left, because the raw file went with its checksum. Then that number is the `id`. A copy of a thing without a checksum could come in from another folder, so `older` says how many there are. Words of it that still lie in the raw files or the index are never offered.
- **Which text of a file is the present one,** it says from what it works with and not from its raw records, because those may not note that a file went back to an earlier text. Such a file is offered once more with that text, as its newest `version`. In the same way `ends` of a meeting that was cut shorter is the end it has now.
- **What was taken back there** while both stand, such as a message that somebody removed in Teams, is offered once more, `withdrawn`. What the person has it forget meanwhile comes as one more `forgotten`.

**Rows for the search by meaning** may come along when they were made with the same model file, so that nobody counts them again: `numbers { "after": 0 }` gives each `row` with `text` and `model`, the checksums of its text and of the file.

**For the comparison** it writes its four lists of "The comparison" and their `lists.tsv` itself, read anew from its disk and not from its notes, and without Records Room.

- The fields of a line are parted by a tab. The lines are sorted by their bytes, and no list has a head. A time is in UTC, `2025-05-04T15:02:11Z`. A field that is not known is empty.
- `who` has the words that stand above. Records Room writes `guess` for `probably the person`, so these messages show in the comparison too.
- **A file that hangs on a thing** has a line of its own in `things.tsv`, such as the attachment of a mail. Its name there is that of the thing, then `/file/` and the SHA-256 of the file's name in UTF-8, because that name can be the person's words. Size and checksum are those of the file, the older keys and the last column stay empty, and all else is as in the line of the thing. What that line counts already, its `words` or its `original`, gets no second one. When a thing has `words` beside its `original`, the `words` get one under that name, also when they came as a field. Two files of one thing never have the same name: the second is offered as `floor plan.png (2)`.
- **What waits for the person's word** has `waits:` and the `id` of the thing that they are asked about in place of an area, such as `waits:session/903`. It stands so on that thing and on every line, file, row and version that hangs on it, whatever the person says later. So these lists are made once and need no word. The area is never empty.
- **A conversation** has an empty size and an empty checksum. Its title and its folder count in the last column.
- **The last column of `things.tsv`** is the SHA-256 of the thing as it was offered, but without `at`, which is only its number, and without `area`, `was`, `words`, `original` and `files`, which count elsewhere. It stands in hex, without `sha256:` before it. The thing is written as JSON in UTF-8, without blanks, and with the keys sorted at each level. A field that is not known is left out. Both sides build the object anew with its keys in the order of JavaScript's `sort()` and write it with `JSON.stringify`. That puts keys such as `"12"` first in any case, and a program in another language has to do the same.
- **`lists.tsv`** has a line for each of the four: the name of the file, how many lines it has, and the checksum of its bytes. The program deletes it before it changes a list, and writes it when all of them are whole.

```
line	session/881/line/14	newest	Studio	2025-05-04T15:02:11Z		1204	sha256:9b1f…	c-20418	3fd0…   (things.tsv)
mail	mail/2207/file/5e0c…	newest	Halden	2025-12-09T13:50:00Z		48200	sha256:41aa…		
conversation	session/412	newest	Halden						77c1…
line	session/881/line/14	typed                                                                (writers.tsv)
file	import/12/page/3	sha256:41c0…                                                         (forgotten.tsv)
cabinet.db, table lines	4118204	offered                                                          (places.tsv)
tmp	12	left behind	half-written files
things.tsv	4237691	sha256:d4e8…                                                      (lists.tsv)
```

- **Every table and every folder** stands in `places.tsv`, also one that the program does not know. That one is `left behind` until the person agrees to it.
