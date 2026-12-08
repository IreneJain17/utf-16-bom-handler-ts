import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  BOM_LE,
  BOM_BE,
  detectBom,
  stripBom,
  addBom,
  convertEndianness,
  decodeWithBom,
  encodeWithBom,
} from '../src/index.js';

// A tiny helper that turns a hex string into the bytes it names.
function hex(s) {
  const clean = s.replace(/\s+/g, '');
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function toHex(bytes) {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

test('BOM constants have the expected bytes', () => {
  assert.equal(toHex(BOM_LE), 'fffe');
  assert.equal(toHex(BOM_BE), 'feff');
});

test('detectBom recognises LE, BE, and nothing', () => {
  assert.equal(detectBom(hex('fffe4100')), 'le');
  assert.equal(detectBom(hex('feff0041')), 'be');
  assert.equal(detectBom(hex('4100')), null);
  assert.equal(detectBom(hex('41')), null);
  assert.equal(detectBom(hex('')), null);
});

test('detectBom rejects non-Uint8Array input', () => {
  assert.throws(() => detectBom([0xff, 0xfe]), TypeError);
  assert.throws(() => detectBom('fffe'), TypeError);
});

test('stripBom removes a leading BOM and leaves the body', () => {
  assert.equal(toHex(stripBom(hex('fffe4100'))), '4100');
  assert.equal(toHex(stripBom(hex('feff0041'))), '0041');
});

test('stripBom copies BOM-less input instead of aliasing it', () => {
  const input = hex('4100');
  const out = stripBom(input);
  assert.equal(toHex(out), '4100');
  assert.notEqual(out, input);
  out[0] = 0x00;
  assert.equal(toHex(input), '4100');
});

test('stripBom on a lone BOM yields empty output', () => {
  assert.equal(stripBom(hex('fffe')).length, 0);
  assert.equal(stripBom(hex('feff')).length, 0);
});

test('addBom prepends the requested BOM', () => {
  assert.equal(toHex(addBom(hex('4100'), 'le')), 'fffe4100');
  assert.equal(toHex(addBom(hex('0041'), 'be')), 'feff0041');
});

test('addBom is idempotent for a matching BOM', () => {
  const once = addBom(hex('4100'), 'le');
  const twice = addBom(once, 'le');
  assert.equal(toHex(twice), 'fffe4100');
  assert.notEqual(twice, once);
});

test('addBom replaces a mismatched BOM rather than stacking it', () => {
  assert.equal(toHex(addBom(hex('fffe4100'), 'be')), 'feff4100');
  assert.equal(toHex(addBom(hex('feff0041'), 'le')), 'fffe0041');
});

test('addBom rejects an unknown endianness', () => {
  assert.throws(() => addBom(hex('4100'), 'mixed'), TypeError);
});

test('convertEndianness swaps byte pairs and rewrites the BOM', () => {
  assert.equal(toHex(convertEndianness(hex('fffe4100'), 'be')), 'feff0041');
  assert.equal(toHex(convertEndianness(hex('feff0041'), 'le')), 'fffe4100');
});

test('convertEndianness adds a BOM when the input had none', () => {
  assert.equal(toHex(convertEndianness(hex('4100'), 'be', 'le')), 'feff0041');
});

test('convertEndianness to the same order keeps the body intact', () => {
  assert.equal(toHex(convertEndianness(hex('fffe4100'), 'le')), 'fffe4100');
});

test('convertEndianness preserves a trailing odd byte', () => {
  assert.equal(toHex(convertEndianness(hex('fffe4100ff'), 'be')), 'feff0041ff');
});

test('convertEndianness rejects bad endianness arguments', () => {
  assert.throws(() => convertEndianness(hex('4100'), 'mixed'), TypeError);
  assert.throws(() => convertEndianness(hex('4100'), 'le', 'mixed'), TypeError);
});

test('decodeWithBom reads LE and BE payloads', () => {
  assert.equal(decodeWithBom(hex('fffe4100')), 'A');
  assert.equal(decodeWithBom(hex('feff0041')), 'A');
});

test('decodeWithBom falls back to the supplied default without a BOM', () => {
  assert.equal(decodeWithBom(hex('4100')), 'A');
  assert.equal(decodeWithBom(hex('0041'), 'be'), 'A');
});

test('decodeWithBom handles a surrogate pair', () => {
  // U+1F600 GRINNING FACE in UTF-16LE: D83D DE00 -> bytes 3d d8 00 de.
  const le = hex('fffe3dd800de');
  assert.equal(decodeWithBom(le), '\u{1F600}');
  const be = hex('feffd83dde00');
  assert.equal(decodeWithBom(be), '\u{1F600}');
});

test('encodeWithBom round-trips through decodeWithBom', () => {
  const text = 'héllo \u{1F600}';
  for (const endianness of ['le', 'be']) {
    const bytes = encodeWithBom(text, endianness);
    assert.equal(detectBom(bytes), endianness);
    assert.equal(decodeWithBom(bytes), text);
  }
});

test('encodeWithBom defaults to little-endian', () => {
  assert.equal(toHex(encodeWithBom('A')), 'fffe4100');
});

test('encodeWithBom rejects non-string input and bad endianness', () => {
  assert.throws(() => encodeWithBom(42), TypeError);
  assert.throws(() => encodeWithBom('A', 'mixed'), TypeError);
});

// End-to-end: a BE document is converted to LE and still decodes to the same
// text. This is the operation the library exists for.
test('end-to-end: BE to LE conversion preserves the text', () => {
  const original = 'Grüße';
  const be = encodeWithBom(original, 'be');
  const le = convertEndianness(be, 'le');
  assert.equal(detectBom(le), 'le');
  assert.equal(decodeWithBom(le), original);
});
