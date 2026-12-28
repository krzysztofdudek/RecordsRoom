/** Another program that put down a file to say how it is started, by the name of that file. `older`: all its things are an older archive's, and it is `called` so where a person or an agent reads of it. */
export type Tool = { name: string; older: boolean; called?: string };
/** What is asked of a tool, in the words of docs/handing-over.md. `areas`: in which area each thing of an older archive belongs that had none, as the person said, or null for what stays there. */
export type Call =
  | { call: 'items'; after: number; most: number }
  | { call: 'file'; from: string; id: string; version: number; name: string; after: number }
  | { call: 'kept'; store: string; here: number; safe: number; later: number[]; unreadable: number[]; deleted: []; done: []; areas?: Record<string, string | null> };
/** The other programs on this computer that hand something over. */
export type SourceTools = {
  /** `unread`: so many of the files cannot be read as one. */
  all(): Promise<{ tools: Tool[]; unread: number }>;
  /** Starts the tool when it does not run, and gives what it answers, which nobody has vouched for. `broken`: it did not start, ended, said nothing for a minute, or said what is no answer. The next call starts it anew. One call at a time. */
  ask(tool: string, call: Call): Promise<unknown>;
  /** Ends each tool that runs. */
  end(): Promise<void>;
};
