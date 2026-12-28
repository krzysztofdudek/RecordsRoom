import { placesIn } from './lib/places.mjs';

export const check = ({ files: [file] }) => placesIn(file)
  .map(({ line, what }) => ({ line, message: `${what} could be somebody's; write a name of the invented world, example.com, or /home/alice` }));
