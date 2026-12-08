// Public entry point for utf-16-bom-handler-ts.
//
// Everything re-exported here is part of the supported surface. Keep this
// file thin: the real logic lives in core.js so that tests can import the
// implementation without pulling in the package root.

export {
  BOM_LE,
  BOM_BE,
  detectBom,
  stripBom,
  addBom,
  convertEndianness,
  decodeWithBom,
  encodeWithBom,
} from './core.js';
