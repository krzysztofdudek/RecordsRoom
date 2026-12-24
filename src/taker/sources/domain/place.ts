/** Which conversation a file belongs to, by its way from the folder of all of them: `<project>/<conversation>.jsonl`, and for an agent that it sent out `<project>/<conversation>/subagents/<agent>.jsonl`. The project is left out, for a conversation may go to another folder. */
export function placeOf(way: string[]) {
  const [conversation = '', ...more] = (way.length > 1 ? way.slice(1) : way).join('/').replace(/\.jsonl$/, '').split('/');
  return { conversation, place: [conversation, ...more].join('/') };
}
