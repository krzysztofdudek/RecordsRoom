import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { after } from 'node:test';
import { placesOn } from '../../../../sim/ports/store/records/places.ts';
import { emptyDisk } from '../../../../sim/ports/store/records/records.ts';
import { placesIn } from '../../../../src/store/records/adapters/places/file.ts';
import type { Places } from '../../../../src/store/records/offers.ts';

/** `open` is a writer's start on the same disk. */
type Side = { open(): Places; spoil(): void };

function contract(side: string, make: () => Side) {
  test(`${side} places: a place stands in each of its areas with the computer that brought it there first, in their order, also after a start`, async () => {
    const at = make();
    const first = at.open();
    assert.deepEqual([await first.of('one'), await first.upTo('a1')], [[], 0]);
    await first.add('a1', [{ sum: 'one', computer: 'kestrel', number: 5 }, { sum: 'two', computer: 'mill', number: 4 }]);
    await first.add('a0', [{ sum: 'one', computer: 'mill', number: 7 }]);
    await first.add('a1', [{ sum: 'one', computer: 'finch', number: 8 }]);
    const again = at.open();
    assert.deepEqual([await again.of('one'), await again.of('two'), await again.upTo('a1'), await again.upTo('a3')], [[{ area: 'a1', computer: 'kestrel' }, { area: 'a0', computer: 'mill' }], [{ area: 'a1', computer: 'mill' }], 8, 0]);
  });
  test(`${side} places: a place from a folder inside an area stands in the area, and how far that folder is done says nothing of the area itself`, async () => {
    const at = make();
    const first = at.open();
    await first.add('a1', [{ sum: 'one', computer: 'kestrel', number: 5 }]);
    await first.add('a1', [{ sum: 'two', computer: 'mill', number: 9 }], 'a1/apart');
    const again = at.open();
    assert.deepEqual([await again.of('two'), await again.upTo('a1'), await again.upTo('a1/apart')], [[{ area: 'a1', computer: 'mill' }], 5, 9]);
  });
  test(`${side} places: what is held is seen by this writer alone, and stands once it is settled`, async () => {
    const at = make();
    const holding = async (places: Places) => {
      await places.hold();
      await places.add('a1', [{ sum: 'one', computer: 'kestrel', number: 5 }]);
      await places.add('a0', [{ sum: 'one', computer: 'mill', number: 7 }]);
      await places.add('a1', [{ sum: 'one', computer: 'finch', number: 8 }]);
    };
    const seen = async (places: Places) => [await places.of('one'), await places.upTo('a1')];
    const all = [[{ area: 'a1', computer: 'kestrel' }, { area: 'a0', computer: 'mill' }], 8];
    const first = at.open();
    await holding(first);
    assert.deepEqual(await seen(first), all);
    const again = at.open();
    assert.deepEqual(await seen(again), [[], 0]);
    await holding(again);
    await again.settle();
    assert.deepEqual(await seen(at.open()), all);
  });
  test(`${side} places: a damaged one starts empty, to be made again from the records`, async () => {
    const at = make();
    await at.open().add('a1', [{ sum: 'one', computer: 'kestrel', number: 5 }]);
    at.spoil();
    assert.deepEqual([await at.open().of('one'), await at.open().upTo('a1')], [[], 0]);
  });
}

contract('simulated', () => {
  const disk = emptyDisk();
  return { open: () => placesOn(disk), spoil: () => { disk.places = { of: new Map(), upTo: new Map() }; } };
});

const scratch = mkdtempSync(join(tmpdir(), 'places-'));
const opened: { close(): void }[] = [];
const shut = () => { for (const one of opened.splice(0)) one.close(); };
after(() => {
  shut();
  rmSync(scratch, { recursive: true, force: true });
});
contract('real', () => {
  const folder = mkdtempSync(join(scratch, 'archive-'));
  return {
    open: () => {
      shut();
      const places = placesIn(folder);
      opened.push(places);
      return places;
    },
    spoil: () => {
      shut();
      writeFileSync(join(folder, 'places.sqlite'), 'no database, but long enough to be read as the head of one.'.repeat(4));
    },
  };
});
