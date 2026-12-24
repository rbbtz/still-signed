const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const S = require('../src/read.js');
const get = (n) => new Uint8Array(fs.readFileSync(path.join(__dirname, '../data', n)));
const names = ['1-master.jpg', '2-color-corrected.jpg', '3-website.jpg', '4-image-service.webp'];

test('the signed master passes all three checks', async () => { const c = (await S.read(get(names[0]))).credentials; assert.equal(c.state, 'valid'); assert.equal(c.signature.ok, true); assert.equal(c.pixels, true); assert.equal(c.signature.signer, 'C2PA Test Signing Cert'); });
test('an edited picture with the old record fails', async () => { const c = (await S.read(get(names[1]))).credentials; assert.equal(c.state, 'broken'); assert.equal(c.signature.ok, true); assert.deepEqual(c.problems, ['The picture was changed after it was signed.']); });
test('one changed byte in the picture is caught', async () => { const b = get(names[0]); b[b.length - 500] ^= 1; assert.equal((await S.read(b)).credentials.pixels, false); });
test('a changed statement is caught', async () => {
  const b = get(names[0]), s = Buffer.from(b).indexOf('digitalCapture', Buffer.from(b).indexOf('c2pa.created')); b[s] = 'D'.charCodeAt(0);
  const c = (await S.read(b)).credentials; assert.equal(c.state, 'broken'); assert.ok(c.problems.some((p) => p.includes('c2pa.actions')));
});
test('a changed signature is caught', async () => {
  const b = get(names[0]), at = Buffer.from(b).lastIndexOf('c2pa.signature'); let i = at; while (!(b[i] === 0x58 && b[i + 1] === 0x40)) i++; b[i + 10] ^= 1;
  assert.equal((await S.read(b)).credentials.signature.ok, false);
});
test('follows each fact to the copy that lost it', async () => {
  const files = []; for (const n of names) files.push({ name: n, record: await S.read(get(n)) });
  const at = Object.fromEntries(S.follow(files).map((r) => [r.key, r.at])); assert.deepEqual(at, { credential: 1, source: 3, creator: 3, credit: 3, copyright: 3 });
});
test('a plain file has no credential and no error', async () => { const r = await S.read(get(names[3])); assert.equal(r.credentials, null); assert.equal(r.type, 'WebP'); });
test('says so when the file is not a picture', async () => { await assert.rejects(S.read(new TextEncoder().encode('hello there, friend')), /not a JPEG/); });
test('reads nested CBOR', () => assert.deepEqual(S.cbor(Uint8Array.from([0xa2, 0x61, 0x61, 0x01, 0x61, 0x62, 0x82, 0x20, 0xf5])), { a: 1, b: [-1, true] }));
test('names AI sources in plain words', () => { assert.equal(S.sourceName('http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia'), 'Made with AI'); assert.equal(S.sourceName(''), ''); });
