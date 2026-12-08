# utf-16-bom-handler-ts

Detect, add, and remove UTF-16 byte order marks, and convert text between UTF-16LE and UTF-16BE.

```js
import {
  detectBom,
  stripBom,
  addBom,
  convertEndianness,
  decodeWithBom,
  encodeWithBom,
} from 'utf-16-bom-handler-ts';

// Bytes from somewhere: FF FE 41 00 is a little-endian "A" with a BOM.
const withBom = Uint8Array.from([0xff, 0xfe, 0x41, 0x00]);

detectBom(withBom);          // 'le'
stripBom(withBom);           // Uint8Array [0x41, 0x00]
addBom(stripBom(withBom), 'be'); // Uint8Array [0xfe, 0xff, 0x00, 0x41]
convertEndianness(withBom, 'be'); // Uint8Array [0xfe, 0xff, 0x00, 0x41]

decodeWithBom(withBom);      // 'A'
encodeWithBom('A', 'be');    // Uint8Array [0xfe, 0xff, 0x00, 0x41]
```

## Why this exists

A BOM is a byte-level thing. By the time you hold a JavaScript string the byte
order has already been decided, so any library that operates on strings cannot
help you when you are staring at a `Uint8Array` read from a file or a socket and
do not know whether it is little-endian or big-endian. This library works on
bytes and nothing else.

The trade-off: it handles UTF-16 only. UTF-8 BOMs (`EF BB BF`) are deliberately
out of scope, because accepting them here would make `detectBom` ambiguous about
what a match means and would quietly mix two encodings in one API. If you need
UTF-8 BOM handling, this is not the library for it.

## The awkward edge

An odd number of body bytes is not valid UTF-16. `convertEndianness` preserves
the trailing byte untouched rather than dropping it, because silently losing a
byte is harder to debug than keeping one that is obviously wrong. Similarly,
`addBom` replaces an existing BOM of the opposite order instead of stacking a
second one: two BOMs in a row is never valid.

## API

- `BOM_LE` — `Uint8Array` `[0xff, 0xfe]`.
- `BOM_BE` — `Uint8Array` `[0xfe, 0xff]`.
- `detectBom(bytes)` — returns `'le'`, `'be'`, or `null`.
- `stripBom(bytes)` — returns a fresh `Uint8Array` without a leading BOM.
- `addBom(bytes, endianness)` — returns a fresh `Uint8Array` with exactly one BOM.
- `convertEndianness(bytes, to, from?)` — swaps byte pairs and rewrites the BOM. `from` defaults to the detected BOM, or `'le'` when there is none.
- `decodeWithBom(bytes, defaultEndianness?)` — decodes to a string; defaults to `'le'` without a BOM.
- `encodeWithBom(text, endianness?)` — encodes a string to UTF-16 bytes with a BOM; defaults to `'le'`.

All functions throw `TypeError` on the wrong argument type or an endianness
other than `'le'` or `'be'`.
