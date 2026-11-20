// Layered encodings for the web header stage.
//
// A message is passed through a list of layers in order, and the player peels them off in
// reverse. Every layer matches a standard CyberChef operation, so the stage is solvable with
// free tools:
//
//   layer        what it does                           CyberChef operation to undo it
//   base64       standard alphabet, with padding        From Base64
//   base32       RFC 4648 alphabet, with padding        From Base32
//   hex          lowercase hex, no spaces               From Hex
//   reverse      reverses the byte order                Reverse (by Byte)
//   rot:N        shifts A-Z and a-z by N (1 to 25)      ROT13 with amount 26 - N
//   xor:KEY      XOR with the UTF-8 bytes of KEY        XOR (key as UTF8)
//
// All layers work on bytes (Node Buffers). Only the final output has to be printable, because
// it goes into an HTTP header.

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

function base32Encode(buf) {
  let out = '';
  let bits = 0;
  let value = 0;
  for (const byte of buf) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  while (out.length % 8 !== 0) out += '=';
  return Buffer.from(out, 'ascii');
}

function base32Decode(buf) {
  const text = buf.toString('ascii').replace(/=+$/, '');
  const bytes = [];
  let bits = 0;
  let value = 0;
  for (const ch of text) {
    const index = BASE32_ALPHABET.indexOf(ch);
    if (index < 0) throw new Error(`Not base32: "${ch}"`);
    value = (value << 5) | index;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

function rot(buf, n) {
  return Buffer.from(Uint8Array.from(buf, (b) => {
    if (b >= 65 && b <= 90) return ((b - 65 + n) % 26) + 65;
    if (b >= 97 && b <= 122) return ((b - 97 + n) % 26) + 97;
    return b;
  }));
}

function xor(buf, key) {
  const k = Buffer.from(key, 'utf8');
  return Buffer.from(Uint8Array.from(buf, (b, i) => b ^ k[i % k.length]));
}

/**
 * Turn a layer name such as "base64", "rot:7" or "xor:moth" into an { encode, decode } pair.
 * Throws a clear error for anything it does not recognise.
 */
export function parseLayer(layer) {
  if (typeof layer !== 'string') throw new Error(`Layer must be a string (got ${JSON.stringify(layer)})`);
  const [name, ...rest] = layer.split(':');
  const arg = rest.join(':');
  switch (name) {
    case 'base64':
      return { encode: (b) => Buffer.from(b.toString('base64'), 'ascii'), decode: (b) => Buffer.from(b.toString('ascii'), 'base64') };
    case 'base32':
      return { encode: base32Encode, decode: base32Decode };
    case 'hex':
      return { encode: (b) => Buffer.from(b.toString('hex'), 'ascii'), decode: (b) => Buffer.from(b.toString('ascii'), 'hex') };
    case 'reverse':
      return { encode: (b) => Buffer.from(b).reverse(), decode: (b) => Buffer.from(b).reverse() };
    case 'rot': {
      const n = Number(arg);
      if (!/^\d+$/.test(arg) || n < 1 || n > 25) throw new Error(`Layer "${layer}": rot amount must be a whole number from 1 to 25`);
      return { encode: (b) => rot(b, n), decode: (b) => rot(b, 26 - n) };
    }
    case 'xor':
      if (!arg) throw new Error(`Layer "${layer}": xor needs a key, such as "xor:moth"`);
      return { encode: (b) => xor(b, arg), decode: (b) => xor(b, arg) };
    default:
      throw new Error(`Unknown layer "${layer}". Use base64, base32, hex, reverse, rot:N or xor:KEY`);
  }
}

/** Apply the layers in order. Returns the final value as a string. */
export function encodeLayers(message, layers) {
  let data = Buffer.from(message, 'utf8');
  for (const layer of layers) data = parseLayer(layer).encode(data);
  return data.toString('latin1');
}

/** Peel the layers off in reverse order, the way a player would. */
export function decodeLayers(value, layers) {
  let data = Buffer.from(value, 'latin1');
  for (const layer of [...layers].reverse()) data = parseLayer(layer).decode(data);
  return data.toString('utf8');
}
