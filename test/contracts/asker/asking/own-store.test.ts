import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { after } from 'node:test';
import { ownStoreOn, type StoreFile } from '../../../../sim/ports/asker/asking/own-store.ts';
import { ownStoreIn } from '../../../../src/asker/asking/adapters/own-store/file.ts';
import type { OwnStore } from '../../../../src/asker/asking/ports/own-store.ts';

const [ITS, OTHER] = ['one', 'another one'].map((text) => `-----BEGIN CERTIFICATE-----\n${Buffer.from(text).toString('base64')}\n-----END CERTIFICATE-----\n`) as [string, string];

/** `lays`: the store of this computer puts its certificate there at its first start. */
function contract(side: string, make: () => { own: OwnStore; lays(certificate: string): void; names(archive: string, isThere: boolean): OwnStore }) {
  test(`${side} own-store: before a computer has joined there is none, and beside a store of its own it is that one`, async () => {
    const { own, lays } = make();
    assert.equal(await own.read(), undefined);
    lays(ITS);
    assert.deepEqual(await own.read(), { certificate: ITS });
  });
  test(`${side} own-store: the named folder of its own archive is missed when it is not there, and that of another store is not`, async () => {
    const { own, lays, names } = make();
    const archive = join(scratch, `${side}-archive`);
    assert.equal(await names(archive, false).gone(), undefined);
    lays(ITS);
    assert.deepEqual([await names(archive, false).gone(), await names(archive, true).gone()], [archive, undefined]);
    await own.join({ on: 'harbor', host: 'harbor.example', port: 7373, certificate: OTHER });
    assert.equal(await names(archive, false).gone(), undefined);
  });
  test(`${side} own-store: the one that was joined last counts, with its name, its address and its key`, async () => {
    const { own, lays } = make();
    lays(ITS);
    for (const to of [
      { on: 'harbor', host: 'harbor.example', port: 7373, certificate: OTHER },
      { on: 'the old harbor', host: '192.0.2.7', port: 7400, certificate: ITS },
      { on: 'harbor', host: '2001:db8::7', port: 7373, certificate: OTHER },
    ]) {
      await own.join(to);
      assert.deepEqual(await own.read(), to);
    }
  });
}
contract('simulated', () => {
  const file: StoreFile = {};
  return {
    own: ownStoreOn(file), lays: (certificate) => { file.text = certificate; },
    names: (archive, isThere) => {
      if (isThere) delete file.away;
      else file.away = archive;
      return ownStoreOn(file);
    },
  };
});

const scratch = mkdtempSync(join(tmpdir(), 'own-store-'));
after(() => rmSync(scratch, { recursive: true, force: true }));
const real = () => {
  const folder = mkdtempSync(join(scratch, 'home-'));
  return {
    folder, own: ownStoreIn(folder), lays: (certificate: string) => writeFileSync(join(folder, 'store.pem'), certificate),
    names: (archive: string, isThere: boolean) => {
      rmSync(archive, { recursive: true, force: true });
      if (isThere) mkdirSync(archive);
      if (isThere) writeFileSync(join(archive, 'key.pem'), 'a key');
      return ownStoreIn(folder, archive);
    },
  };
};
contract('real', real);

test('real own-store: only its owner reads it, and what a stop left half written is in nobody\'s way', async () => {
  const { folder, own } = real();
  writeFileSync(join(folder, 'store.pem.new'), 'half of a much longer one that somebody left there', { mode: 0o600 });
  await own.join({ on: 'harbor', host: 'harbor.example', port: 7373, certificate: ITS });
  assert.deepEqual([readdirSync(folder), statSync(join(folder, 'store.pem')).mode & 0o777, (await own.read())?.certificate], [['store.pem'], 0o600, ITS]);
});
