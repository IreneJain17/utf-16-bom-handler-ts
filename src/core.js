// Core implementation for utf-16-bom-handler-ts.
//
// Design decision: this library works on raw bytes (Uint8Array) rather than
// on JavaScript strings, because a BOM is a byte-level concept. A JS string
// has already lost the byte order information by the time you have one.
//
// We support UTF-16LE and UTF-16BE only. UTF-8 BOMs are deliberately out of
// scope: mixing the two would make `detectBom` ambiguous and the brief asks
// for UTF-16 handling specifically.

/** The UTF-16 little-endian byte order mark: FF FE. */
export const BOM_LE = Uint8Array.from([0xff, 0xfe]);

/** The UTF-16 big-endian byte order mark: FE FF. */
export const BOM_BE = Uint8Array.from([0xfe, 0xff]);

/**
 * Detect a UTF-16 BOM at the start of a byte sequence.
 *
 * Returns one of `'le'`, `'be'`, or `null` when there is no BOM. A sequence
 * shorter than two bytes can never carry a BOM, so it returns `null`.
 *
 * @param {Uint8Array} bytes
 * @returns {'le' | 'be' | null}
 */
export function detectBom(bytes) {
  if (!(bytes instanceof Uint8Array)) {
    throw new TypeError('detectBom expects a Uint8Array');
  }
  if (bytes.length < 2) {
    return null;
  }
  if (bytes[0] === 0xff && bytes[1] === 0xfe) {
    return 'le';
  }
  if (bytes[0] === 0xfe && bytes[1] === 0xff) {
    return 'be';
  }
  return null;
}

/**
 * Remove a leading UTF-16 BOM, if present.
 *
 * Returns a fresh Uint8Array. When there is no BOM the input is copied so
 * callers cannot accidentally mutate a shared buffer through the result.
 *
 * @param {Uint8Array} bytes
 * @returns {Uint8Array}
 */
export function stripBom(bytes) {
  if (!(bytes instanceof Uint8Array)) {
    throw new TypeError('stripBom expects a Uint8Array');
  }
  const bom = detectBom(bytes);
  if (bom === null) {
    return bytes.slice();
  }
  return bytes.slice(2);
}

/**
 * Prepend the UTF-16 BOM for the requested endianness.
 *
 * If the input already starts with the matching BOM it is returned as a copy
 * unchanged, so `addBom(addBom(x, 'le'), 'le')` is idempotent. If it starts
 * with the *opposite* BOM, that BOM is replaced rather than stacked: two BOMs
 * in a row is never valid UTF-16.
 *
 * @param {Uint8Array} bytes
 * @param {'le' | 'be'} endianness
 * @returns {Uint8Array}
 */
export function addBom(bytes, endianness) {
  if (!(bytes instanceof Uint8Array)) {
    throw new TypeError('addBom expects a Uint8Array');
  }
  if (endianness !== 'le' && endianness !== 'be') {
    throw new TypeError("addBom endianness must be 'le' or 'be'");
  }
  const bom = endianness === 'le' ? BOM_LE : BOM_BE;
  const existing = detectBom(bytes);
  if (existing === endianness) {
    return bytes.slice();
  }
  const body = existing === null ? bytes : bytes.slice(2);
  const out = new Uint8Array(body.length + 2);
  out.set(bom, 0);
  out.set(body, 2);
  return out;
}

/**
 * Convert a UTF-16 byte sequence between little-endian and big-endian.
 *
 * The BOM, if present, is updated to match the new endianness. A byte
 * sequence with no BOM is treated as already being in `from` order. An odd
 * trailing byte is preserved as-is: it is not valid UTF-16, but silently
 * dropping it would corrupt the payload for callers who are doing their own
 * framing.
 *
 * @param {Uint8Array} bytes
 * @param {'le' | 'be'} to
 * @param {'le' | 'be'} [from] Defaults to the detected BOM, or 'le' when absent.
 * @returns {Uint8Array}
 */
export function convertEndianness(bytes, to, from) {
  if (!(bytes instanceof Uint8Array)) {
    throw new TypeError('convertEndianness expects a Uint8Array');
  }
  if (to !== 'le' && to !== 'be') {
    throw new TypeError("convertEndianness target must be 'le' or 'be'");
  }
  if (from !== undefined && from !== 'le' && from !== 'be') {
    throw new TypeError("convertEndianness source must be 'le' or 'be'");
  }

  const detected = detectBom(bytes);
  const source = from === undefined ? (detected === null ? 'le' : detected) : from;
  const body = detected === null ? bytes : bytes.slice(2);

  const out = new Uint8Array(body.length + 2);
  const bom = to === 'le' ? BOM_LE : BOM_BE;
  out.set(bom, 0);

  if (source === to) {
    out.set(body, 2);
    return out;
  }

  const even = body.length - (body.length % 2);
  for (let i = 0; i < even; i += 2) {
    out[2 + i] = body[i + 1];
    out[2 + i + 1] = body[i];
  }
  // Preserve a trailing odd byte untouched rather than dropping it.
  if (even !== body.length) {
    out[2 + even] = body[even];
  }
  return out;
}

/**
 * Decode a UTF-16 byte sequence to a JavaScript string.
 *
 * The BOM is used to pick the byte order. Without a BOM the `defaultEndianness`
 * argument decides; it defaults to `'le'`, which is the overwhelmingly common
 * case for files produced on x86 and for the WHATWG `TextDecoder` default.
 *
 * @param {Uint8Array} bytes
 * @param {'le' | 'be'} [defaultEndianness]
 * @returns {string}
 */
export function decodeWithBom(bytes, defaultEndianness = 'le') {
  if (!(bytes instanceof Uint8Array)) {
    throw new TypeError('decodeWithBom expects a Uint8Array');
  }
  if (defaultEndianness !== 'le' && defaultEndianness !== 'be') {
    throw new TypeError("decodeWithBom defaultEndianness must be 'le' or 'be'");
  }
  const detected = detectBom(bytes);
  const endianness = detected === null ? defaultEndianness : detected;
  const body = detected === null ? bytes : bytes.slice(2);
  return new TextDecoder(endianness === 'le' ? 'utf-16le' : 'utf-16be').decode(body);
}

/**
 * Encode a JavaScript string as UTF-16 bytes with a BOM.
 *
 * Always emits a BOM: the whole point of this helper is to produce output
 * that is self-describing. Use `TextEncoder` directly if you want BOM-less
 * output.
 *
 * @param {string} text
 * @param {'le' | 'be'} [endianness]
 * @returns {Uint8Array}
 */
export function encodeWithBom(text, endianness = 'le') {
  if (typeof text !== 'string') {
    throw new TypeError('encodeWithBom expects a string');
  }
  if (endianness !== 'le' && endianness !== 'be') {
    throw new TypeError("encodeWithBom endianness must be 'le' or 'be'");
  }
  // TextEncoder only emits UTF-8, so build the UTF-16 bytes by hand. This
  // keeps the library dependency-free and gives us exact control over the
  // BOM and the surrogate-pair handling.
  const body = new Uint8Array(text.length * 2);
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (endianness === 'le') {
      body[i * 2] = code & 0xff;
      body[i * 2 + 1] = (code >> 8) & 0xff;
    } else {
      body[i * 2] = (code >> 8) & 0xff;
      body[i * 2 + 1] = code & 0xff;
    }
  }
  const bom = endianness === 'le' ? BOM_LE : BOM_BE;
  const out = new Uint8Array(body.length + 2);
  out.set(bom, 0);
  out.set(body, 2);
  return out;
}
