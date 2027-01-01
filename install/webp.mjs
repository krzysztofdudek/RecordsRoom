// `@jsquash/webp`, which makes the pictures smaller that agents looked at. Of it only the still encoder and decoder go into a
// release, with their licences, under `node_modules/`, where Node looks for them.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const NAME = 'node_modules/@jsquash/webp';
/** Of 2.1.0. */
/** @type {Record<string, string>} */
const SUMS = {
  'package.json': 'beb96097e94736500ccda9f1f37dff87e8ccca09e74bb105e3e1c1ff1a9d8c7e',
  LICENSE: '8c3690b09c168f196446cf5904332023bbc15eb92b6a7cee470ac829e6a65d20',
  'codec/LICENSE.codec.md': 'e293d1dddc9785200b1f58a4f5293543cf8566d9e0b8a3c02fad955035b19f42',
  'codec.js': 'b67199eeb36a18243ec9e981e757026e2fa1d7fb48eda2b41f8889f8d56224d1',
  'meta.js': 'bc34d9832efee0915572e56759853280723f225f5d24649b920dd995ec819a62',
  'read-wasm.node.js': '39d64381e576ab28621b42cb2d6efdb01d84699642ce8d34652a6a002df36dd4',
  'encode.node.js': 'd50dc0d15f800c2820c8aa120d1c01798c7994aadffdca4f0c3df138c79ff27f',
  'encode.core.js': 'f603e32fe893455e00830edb079765964490a3d28ed9f3b838451ecf033578ef',
  'decode.node.js': '1c632a1e6b9c0d3caa994e5c1ca82318f6385c0b2d154152b1fbcc6c3c3a9643',
  'decode.core.js': '6fd0ba62b332e65de51ffa05defadc6cc934090913a3c5b340d7da14d51b8e26',
  'codec/enc/webp_enc_simd.js': '343fe30473ac610bee8bfb03a21dcad859cb52a994919b194c57d63897910bd4',
  'codec/enc/webp_enc_simd.wasm': '819793ce8a11cee0de45defbf99d9282422c5799a76679fe7dd6ced0ec57b707',
  'codec/dec/webp_dec.js': '7d8cfc7ceab0de89b30cb6b944182d9af8972f16710b428e7bd673a4d0b9c62a',
  'codec/dec/webp_dec.wasm': '4388e441309a00b42a0417f3a95565566c7b1c28abace597de3ed85267ced7c3',
};

/** Puts it into the release, out of what `npm ci` laid beside the sources. Says why not, or nothing.
 * @param {string} root @param {string} folder */
export function layWebp(root, folder) {
  const from = join(root, NAME);
  if (!Object.keys(SUMS).every((name) => existsSync(join(from, name)))) return 'The package that makes pictures smaller is not here. Type npm ci in this folder, then pack again.';
  for (const [name, sum] of Object.entries(SUMS)) {
    const bytes = readFileSync(join(from, name));
    if (createHash('sha256').update(bytes).digest('hex') !== sum) return `${NAME}/${name} is not the file that this release needs. Type npm ci in this folder, then pack again.`;
    const to = join(folder, NAME, name);
    mkdirSync(dirname(to), { recursive: true });
    writeFileSync(to, bytes);
  }
  return undefined;
}
