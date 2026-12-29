---
name: records-room
description: The archive of what was said and written at work. Use it before you ask the person anything, when they
  speak of earlier work ("as last time", "what did we decide", "find where we"), and before you say that earlier
  context is unknown.
---

Before you ask: `records before-you-ask "<your question>" --words <two or three single words of it>`

- Type single words, never a sentence: every word has to stand, so a sentence finds much less.
  Too little? Leave a word out, or take another one that they would have used.
- Under the first heading stands what they said with all of these words. Under the second stands what is close.
  If it does not settle your question, ask.
- It does not say what holds now. The Workspace does.
- When you need a yes, ask for it today, whatever you find here.
- "typed or pasted" may be somebody else's text that they pasted.

Read the first line of each answer.

- "Looked through": it knows up to the time named there, without what "Left out" names.
- "Looked at part": the next line names what is missing.
- "Nobody could look": you know nothing yet.

When you report that there is nothing, say which it was and up to when.

```
records find <word> <word>                    search by single words
records read <key> --before 5 --after 5       a result, and what stands around it
records check                                 how it is on this computer
```

When you pass on what the person said, give the key and the day.

**A fault of Records Room itself.** When it does something else than its texts say, and doing what `records check` advises does not mend it, report it. Ten lines at most: what you did, what happened, what should have happened, the version, the system, and what `records check` says. Replace every name, address, path and key by an invented one.
When a conversation called "Records Room • Lead" is among this person's, send the report there. Otherwise look whether the fault is known (`gh issue list -R krzysztofdudek/RecordsRoom --state all --search "<words>"`, with general words, never a name or a path of the person). When it is not, show the person the exact text, and open the issue only after their yes.
