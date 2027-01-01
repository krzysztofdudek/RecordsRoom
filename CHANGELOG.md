# Changelog

## 0.3.0 (2027-01-01)

### Before you upgrade

- This version can make the PNG pictures that your agents' tools looked at smaller, also those that are in the archive already, and delete their originals for good. It does so only after you say yes: `echo smaller > ~/.oma/records-room/config/pictures.txt` on the computer of the archive. Without that all pictures stay as they came. A nightly copy keeps an original that was there when it was made, until the next good one. A new picture is usually made smaller before any copy has it, and then nobody can bring its original back.
- An older release does not know the smaller pictures. After `sh install --back --older` they stay where they are, and no copy that the older release makes has them. After a while such a copy takes the place of the last one of 0.3.0, and then the smaller pictures lie in the archive alone. So go back only for a short time, and do not type `records open copies accept` meanwhile.

### Added

- With that yes, a PNG that an agent's tool looked at becomes a WebP of quality 80, with the same width, height and transparency. It is a little less sharp, and its colours may differ by a shade.
- A picture that you gave stays as it came, also when an agent looked at the same one. When you give one that was made smaller before, its original comes in again.
- An answer says below the agent's step when a picture was made smaller, with its size now and before.

### Changed

- `npm ci` has to run before `node install/pack.mjs`, because a release now holds the package that makes pictures smaller.

### Fixed

- An answer says `[picture, gone before it was fetched]` below your message when a picture that you gave was gone before Records Room could fetch it. It used to say nothing.
- A nightly copy that lacks something now waits for your yes until what was missing is there again. The copy of a later night could take the place of the good one without your yes, once newer things made up the count, and the only copy of what was lost was gone.
- A nightly copy no longer says that it lacks something when a file only moved to what is kept apart.

### For the agent that updates

- **Why:** an earlier build keeps running until the installer of this release is run.
- **Do:** get the source of 0.3.0 with Git, type `npm ci` in it, pack it with Node 24 or later from nodejs.org (`node install/pack.mjs <new folder>`), then type `sh <new folder>/install`. Do the computer of the archive first. Ask the person whether the pictures may be made smaller, because their originals are deleted for good. When they say yes, type `echo smaller > ~/.oma/records-room/config/pictures.txt` there. Without a yes type nothing.
- **Only when:** the computer already has a build of Records Room.
- **Restarts:** the installer restarts the services of Records Room itself.
- **Check:** `records check` does not begin with `Broken.`, and its last line names `Records Room 0.3.0`.

## 0.2.3 (2027-01-01)

### Changed

- Once a nightly copy that was read back holds what a computer brought, that computer deletes its own copy of it, to free disk space: the fetched files, and the rows of T3 that T3 on that computer still has.

### For the agent that updates

- **Why:** an earlier build keeps running until the installer of this release is run.
- **Do:** get the source of 0.2.3 with Git, pack it with Node 24 or later from nodejs.org (`node install/pack.mjs <new folder>`), then type `sh <new folder>/install`. Do the computer of the archive first.
- **Only when:** the computer already has a build of Records Room.
- **Restarts:** the installer restarts the services of Records Room itself.
- **Check:** `records check` does not begin with `Broken.`, and its last line names `Records Room 0.2.3`.

## 0.2.2 (2026-12-30)

### Changed

- A computer that is away, however long, is only away. An answer of its area still begins with `Looked through` and says below that the computer is away. After three days it used to become `Looked at part`, exit code 3, with `Nothing has come from ... and it should have`.
- While the computer of the archive is away, `records check` says `Works.`, since when it has not answered and how much waits. It says `Waits for a person.` only when the room for what waits has run out, or at this rate will run out within three days. It used to say so after three days, also with room to spare.
- While the Ollama that counts new texts is away, an answer says up to when the search by meaning reaches and still begins with `Looked through`. It used to say `Looked at part` once a text had waited for an hour.

### Fixed

- A computer that went away before it had brought everything, or while its T3 could not be read, no longer makes answers say `Looked at part`, as long as another computer of that area is known to have brought everything. The line about it says that what was said there may not all be here, and no longer that only what came later is missing.

### For the agent that updates

- **Why:** an earlier build keeps running until the installer of this release is run.
- **Do:** get the source of 0.2.2 with Git, pack it with Node 24 or later from nodejs.org (`node install/pack.mjs <new folder>`), then type `sh <new folder>/install`. Do the computer of the archive first.
- **Only when:** the computer already has a build of Records Room.
- **Restarts:** the installer restarts the services of Records Room itself.
- **Check:** `records check` does not begin with `Broken.`, and its last line names `Records Room 0.2.2`.

## 0.2.1 (2026-12-30)

### Fixed

- `records check` no longer says that T3 cuts long results and names no file for the rest when those results came in whole, as T3 0.1.18 hands over some of more than 30,000 characters.

### For the agent that updates

- **Why:** an earlier build keeps running until the installer of this release is run.
- **Do:** get the source of 0.2.1 with Git, pack it with Node 24 or later from nodejs.org (`node install/pack.mjs <new folder>`), then type `sh <new folder>/install`. Do the computer of the archive first.
- **Only when:** the computer already has a build of Records Room.
- **Restarts:** the installer restarts the services of Records Room itself.
- **Check:** `records check` does not begin with `Broken.`, and its last line names `Records Room 0.2.1`.

## 0.2.0 (2026-12-30)

### Added

- `records open meaning at <address> <model>` has new texts counted for the search by meaning by an Ollama on another computer, such as one with a graphics card. It shows what goes there and asks for your passphrase. `records open meaning here` goes back.
- `records check` on the computer of the archive, and `records open`, say where new texts are counted, when that Ollama last answered and how many texts wait.

### Changed

- Where the computer of the archive counts new texts for the search by meaning itself, that takes one processor core at most, and on an ordinary day about half of one.
- When `node install/pack.mjs` finds no commit, it says that the build counts as older than one that has a commit.

### For the agent that updates

- **Why:** an earlier build keeps running until the installer of this release is run.
- **Do:** get the source of 0.2.0 with Git, pack it with Node 24 or later from nodejs.org (`node install/pack.mjs <new folder>`), then type `sh <new folder>/install`. Do the computer of the archive first.
- **Only when:** the computer already has a build of Records Room.
- **Restarts:** the installer restarts the services of Records Room itself.
- **Check:** `records check` does not begin with `Broken.`, and its last line names `Records Room 0.2.0`.

## 0.1.1 (2026-12-30)

### Before you upgrade

- `sh install` ends with 0 when Records Room works, 3 when it is in place and does not work, and 4 when it is in place and waits for you, to choose a passphrase or to join. 1 means it was not done. A script that takes every code but 0 for a failure has to accept 4.
- From 0.1.1 on, the installer of a release refuses to put it over a newer one. Add `--older` to put it in all the same. The installer of 0.1.0 does not check.

### Added

- `sh install --back` goes back to the release that was on the computer before the last update. When that release cannot read something, it says what and waits for `--back --older`.
- The last line of `records check` names the commit that the release was packed from.
- `records help` names the filters of `records find`, such as `--who`, `--from` and `--as-of <day>`.

### Changed

- When Records Room does not work or waits for you, the installer ends by showing what `records check` says. It can take two minutes to learn that.
- `node install/pack.mjs` stops on a Node older than 24. When other accounts cannot run your Node, it says so and packs a copy that they can run.
- A question that is also searched by meaning is answered sooner on a large archive. Each program that answers such a question keeps about 55 MB more memory for 400,000 texts.
- The archive starts without reading its registers through after a clean stop. On a large archive that took 7 minutes. The first start after the update still does it once.

### Fixed

- On a busy computer, a session no longer starts with the advice to ask you, when the command of Records Room was only late. The agent is told to type `records check` itself.
- On a busy computer, `records find`, `records read`, `records before-you-ask` and `records check` no longer say after 2 seconds that Records Room does not answer. They wait up to 15 seconds.

### For the agent that updates

- **Why:** an earlier build keeps running until the installer of this release is run.
- **Do:** get the source of 0.1.1 with Git, pack it with Node 24 or later from nodejs.org (`node install/pack.mjs <new folder>`), then type `sh <new folder>/install`. Do the computer of the archive first.
- **Only when:** the computer already has a build of Records Room.
- **Restarts:** the installer restarts the services of Records Room itself.
- **Check:** `records check` does not begin with `Broken.`, and its last line names `Records Room 0.1.1`.

## 0.1.0 (2026-12-29)

The first release of Records Room.

### Added

- The archive gathers what you and your agents say in T3, on each of your computers. It also takes in the conversations that Claude Code keeps there.
- It brings your answers from Front Desk, a page on which agents ask you.
- One computer with Linux keeps the archive. Other computers with Linux or macOS bring to it and ask it, once you let them in with `records computers add`.
- The card of an area says which computers may bring and read that area's words.
- `records find` searches by words, `records read` opens a result with what stands around it, and each answer says first how far it looked.
- `records before-you-ask` shows an agent what you already said, before it asks you again.
- A question is also searched by meaning, with a model that runs on the computer of the archive. That computer fetches the model once from Hugging Face, 1.2 GB. `records open meaning off` switches it off.
- A plugin for Claude Code, Codex and Copilot tells an agent at the start of a session that the archive is there.
- `records collections add` puts a folder of your own into the archive after your yes, and the Workspace of an area is searched too.
- `records check` says whether a computer works, what is broken and what mends it, and what waits for you. It ends with the version and the system, for a report of a fault.
- `records open waiting` lets you say whose the conversations are that no card gives to an area.
- Documents with a Polish or a British ID number are kept apart from what agents read.
- You name a disk or a folder for a nightly copy, and `records open restore` goes back to it.
- Another tool can hand over messages, mails, calendar events and meetings, and they are found like the rest.
- An older archive can hand over what it holds, and `records older whose` gives an area to what has none.
- `records find` finds the files that an older archive handed over by their words, when they are text. Of a very long one the first 1,000,000 bytes are searched.
- `records read <key> --whole` gives the words of such a file.
- `records read <key> --into <file>` writes a file from the archive into a new file on your computer, also a picture or a PDF.
- An answer names the kinds of what could not be read, such as pictures, PDF files or lines of conversations.
- After the update the archive reads again by itself what it could not read before. It begins once nothing from an older archive has come for an hour.
- A card with `takes_the_rest` gives its area every conversation that no card claims, so that none waits for you.

### For the agent that updates

- **Why:** an earlier build keeps running until the installer of this release is run, and one that lies in the old folders has to move into `~/.oma/records-room`.
- **Do:** get the source of 0.1.0, pack it with Node 24 or later from nodejs.org (`node install/pack.mjs <new folder>`), then type `sh <new folder>/install`.
- **Only when:** the computer already has a build of Records Room, in `~/.oma/records-room/program` or in `~/.local/lib/records-room`.
- **Restarts:** the installer restarts the services of Records Room itself.
- **Check:** the installer says `Records Room 0.1.0 runs on` with the name of the computer, and `records check` does not begin with `Broken.`
