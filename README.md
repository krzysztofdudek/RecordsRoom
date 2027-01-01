# Records Room

Records Room remembers what you and your agents said at work, and finds it again. It is for a person who works with coding agents, on one computer or on several, and does not want to say the same thing twice.

## Install

You need Node 24 or later from nodejs.org to pack it. In a clone of this repository:

```
npm ci
node install/pack.mjs <new folder>
sh <new folder>/install --store     # on the computer that keeps the archive
records open                        # there, yourself: choose a passphrase
```

For another computer to reach the archive, install there with `sh <new folder>/install --store --address <address>`. On the other computer pack and type `sh <new folder>/install`, then do what it prints.

To update, pack the newer release and type `sh <new folder>/install`. From 0.1.1 on, the installer of a release refuses to put it over a newer one, unless you add `--older`. The installer of 0.1.0 does not check. To return to the release you had before the last update:

```
sh ~/.oma/records-room/program/current/install --back
```

The installer ends with one of these codes:

- 0: It works.
- 1: It was not done. The installer says why.
- 3: It is in place and does not work.
- 4: It is in place and waits for you: choose a passphrase, or join.

The plugin for Claude Code:

```
claude plugin marketplace add krzysztofdudek/RecordsRoom
claude plugin install records-room@records-room-marketplace
```

For Codex:

```
codex plugin marketplace add krzysztofdudek/RecordsRoom
codex plugin add records-room@records-room-marketplace
```

For Copilot:

```
copilot plugin marketplace add krzysztofdudek/RecordsRoom
copilot plugin install records-room@records-room-marketplace
```

## Ask

```
records find <word> <word>
records before-you-ask "<your question>" --words <two or three single words of it>
records read <key> --before 5 --after 5
records check
```

A new archive makes the PNG pictures that your agents' tools looked at smaller, and deletes their originals for good. A new picture is usually made smaller before a nightly copy has it. To keep them as they came, delete `~/.oma/records-room/config/pictures.txt` there.

The archive stays on your computers, and on the disks that you name for its copies. New texts can be counted for the search by meaning by an Ollama that you name: `records open meaning at <address> <model>`. Then the texts of every area go there. What an agent reads from it goes to the company whose model that agent uses.

## What it needs

- Linux with systemd on the computer that keeps the archive. Other computers run Linux or macOS.
- T3 0.1.18 or later, where new conversations come from.
- A card for each area of your work, in `~/.oma/areas`, in the form of [House Rules](https://github.com/krzysztofdudek/HouseRules). It says who may bring and read the area. You write it yourself.
- For the search by meaning: OpenSSL 3, libgomp, an x64 or arm64 processor and at least 2 GB of free memory.
- To count new texts on another computer: Ollama there with the model `bge-m3`, at an address in your private network or with https.

## What it does not do yet

- You cannot delete or move a single thing in it, and it cannot drop old things after a time you choose.
- It does not read the words of PDF, Word, PowerPoint or Excel files.
- It does not tell you about a newer release. You update by installing the newer one by hand.
- It does not run on Windows, and a Mac cannot keep the archive.

[docs/design.md](docs/design.md) says what it is meant to do, and much of that is not built. [docs/architecture.md](docs/architecture.md) says what is.
