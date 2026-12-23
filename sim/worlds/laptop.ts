import type { World } from '../world.ts';

export const LAPTOP: World = {
  firstDay: '2026-12-15T08:30:00.000Z',
  seed: '7',
  computers: {
    kestrel: {
      keys: ['kestrel', 'mill'],
      cards: {
        'Halden.json': { area: 1, name: 'Halden', agents_on: ['this computer'] },
        'Studio.json': { area: 1, name: 'Studio', agents_on: ['this computer'] },
      },
    },
  },
};
