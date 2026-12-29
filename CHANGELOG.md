# Changelog

## Unreleased

### Added

- `records find` finds the files that an older archive handed over by their words, when they are text. Of a very long one the first 1,000,000 bytes are searched.
- `records read <key> --whole` gives the words of such a file.
- `records read <key> --into <file>` writes a file from the archive into a new file on your computer, also a picture or a PDF.

### Changed

- An answer names the kinds of what could not be read, such as pictures, PDF files or lines of conversations.
- After the update the archive reads again by itself what it could not read before. It begins once nothing from an older archive has come for an hour.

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
- A card with `takes_the_rest` gives its area every conversation that no card claims, so that none waits for you.

### For the agent that updates

- **Why:** an earlier build keeps running until the installer of this release is run, and one that lies in the old folders has to move into `~/.oma/records-room`.
- **Do:** get the source of 0.1.0, pack it with Node 24 or later from nodejs.org (`node install/pack.mjs <new folder>`), then type `sh <new folder>/install`.
- **Only when:** the computer already has a build of Records Room, in `~/.oma/records-room/program` or in `~/.local/lib/records-room`.
- **Restarts:** the installer restarts the services of Records Room itself.
- **Check:** the installer says `Records Room 0.1.0 runs on` with the name of the computer, and `records check` does not begin with `Broken.`
