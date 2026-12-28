import type { World } from '../world.ts';

/** Two projects of Halden and one of Studio in T3 on Lena Brandt's laptop. */
export const THREADS: World = {
  firstDay: '2026-12-15T08:30:00.000Z',
  seed: '9',
  computers: {
    kestrel: {
      keys: ['kestrel', 'mill'],
      cards: {
        'Halden.json': { area: 1, name: 'Halden', agents_on: ['this computer', 'mill'], recognise: { folders: ['/work/returns', '/work/audit'] } },
        'Studio.json': { area: 1, name: 'Studio', agents_on: ['this computer', 'mill'], recognise: { folders: ['/work/studio'] } },
      },
    },
  },
};
/** The moves of the first day. In them stand the things that easily get the wrong writer, or an answer that somebody loses. */
export const PROJECTS: [string, string, string][] = [['returns', '/work/returns', 'Returns'], ['audit', '/work/audit', 'Audit'], ['studio', '/work/studio', 'Studio']];
/** What the person wrote about a passage of an agent, as T3 puts it into the message. A space is a plus there. */
export const QUOTATION = '[the agent](t3-citation:one/answer?text=The+pilot+starts+on+Monday.&comment=Too+early,+the+shelves+are+empty.)';
export const LONG_AGO = '2026-12-01T10:00:00.000Z';
export const FIRST_DAY: unknown[][] = [
  ['thread', 'one', 'returns', 'The pilot'],
  ['turn', 'one', 'run-1', 'running'],
  ['says', 'one', 'asks', 'When does the pilot start?'],
  ['says', 'one', 'answer', 'The pilot starts on Monday.', { role: 'assistant', createdBy: 'agent', creationSource: 'provider' }],
  ['entry', 'one', 'answer-entry', 'assistant_message', { messageId: 'answer', text: 'The pilot starts on Monday.' }],
  // Written while the agent worked, so it stands in the same turn.
  ['says', 'one', 'meanwhile', 'And count the forklifts.', { creationSource: 'mobile' }],
  ['says', 'one', 'quotes', `${QUOTATION} Move it to Friday.`],
  ['entry', 'one', 'box', 'user_input_request', { questions: [{ id: 'when', question: 'Which week suits the harbour?', options: [{ label: 'The last one', description: 'before the holidays' }] }], questionAnswer: { answers: { 'Which week suits the harbour?': 'The second, after the inventory.' } } }],
  ['turn', 'one', 'run-1', 'completed'],
  // A thread that moved here from mill, whose original stands in the archive, and another one whose original does not.
  ['thread', 'copy', 'returns', 'The scanners'],
  ['says', 'copy', 'copied', 'The scanners need new batteries.', { run: null, creationSource: 'server', at: LONG_AGO }],
  ['thread', 'orphan', 'returns', 'The labels'],
  ['says', 'orphan', 'alone', 'The labels fade in the sun.', { run: null, creationSource: 'server', at: LONG_AGO }],
];
