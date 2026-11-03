// Bit-plane image steganography generator.
//
// Each pixel has red, green and blue values from 0 to 255, and each value is 8 bits. A "bit
// plane" is one of those bit positions across the whole image: plane 0 is the lowest bit of
// every value, plane 7 the highest. We store the message one bit at a time in a chosen plane
// of chosen channels, in pixel order left to right, top to bottom. Bytes are written most
// significant bit first and the message ends with a zero byte.
//
// The defaults (plane 0, channels "rgb") give classic LSB, which zsteg finds instantly. A stage
// can pick a higher plane and a single channel instead. zsteg's automatic scan only tries the
// lowest N bits together, so it misses a lone higher plane, but the message is still readable
// with standard tools: CyberChef "Extract LSB" (set the colour and the bit) or StegSolve
// "Data Extract" (tick one bit of one channel). The clue saying which plane and channel to use
// comes from an earlier stage. Confirm with those tools before launch (test plan).

import { PNG } from 'pngjs';

const CHANNEL_INDEX = { r: 0, g: 1, b: 2 };

// Seed for the stage cover image. Any number works; changing it changes the image.
// 0x5afe reads as "safe", a nod to the theme. Do not use Cicada's number (see docs/08-narrative.md).
const COVER_SEED = 0x5afe;

/** Make a cover image procedurally so no copyrighted or external image is needed. */
export function makeCover(width, height, seed = 1) {
  const png = new PNG({ width, height });
  let s = seed >>> 0;
  const rand = () => {
    // xorshift32: small, deterministic pseudo-random generator so builds are reproducible
    s ^= s << 13; s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5; s >>>= 0;
    return s / 0x100000000;
  };
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const t = y / height;
      const grain = rand() * 24;
      png.data[i] = Math.round(20 + 30 * t + grain);      // dark, slightly warm gradient
      png.data[i + 1] = Math.round(18 + 22 * t + grain);
      png.data[i + 2] = Math.round(26 + 40 * (1 - t) + grain);
      png.data[i + 3] = 255;
    }
  }
  return png;
}

/**
 * Check and normalise the plane and channel options.
 * Returns { bit, offsets } where offsets are byte positions within a pixel (0 = red).
 */
export function parseOptions({ bit = 0, channels = 'rgb' } = {}) {
  if (!Number.isInteger(bit) || bit < 0 || bit > 7) {
    throw new Error(`Bit plane must be a whole number from 0 to 7 (got ${JSON.stringify(bit)})`);
  }
  if (typeof channels !== 'string' || !/^[rgb]{1,3}$/.test(channels) || new Set(channels).size !== channels.length) {
    throw new Error(`Channels must be some of "r", "g", "b" with no repeats, such as "b" or "rgb" (got ${JSON.stringify(channels)})`);
  }
  return { bit, offsets: [...channels].map((c) => CHANNEL_INDEX[c]) };
}

function messageBits(message) {
  const bytes = [...new TextEncoder().encode(message), 0]; // zero byte marks the end
  const bits = [];
  for (const byte of bytes) {
    for (let b = 7; b >= 0; b--) bits.push((byte >> b) & 1);
  }
  return bits;
}

/** Hide a message in the image. Mutates and returns the PNG. */
export function embed(png, message, options) {
  const { bit, offsets } = parseOptions(options);
  const bits = messageBits(message);
  const capacity = png.width * png.height * offsets.length;
  if (bits.length > capacity) {
    throw new Error(`Message needs ${bits.length} bits but image only holds ${capacity}`);
  }
  const mask = 1 << bit;
  let n = 0;
  for (let p = 0; p < png.width * png.height && n < bits.length; p++) {
    for (const c of offsets) {
      if (n >= bits.length) break;
      const i = p * 4 + c;
      png.data[i] = (png.data[i] & ~mask) | (bits[n++] << bit);
    }
  }
  return png;
}

/** Read a hidden message back out (used in tests, and the way a player's tool would). */
export function extract(png, options) {
  const { bit, offsets } = parseOptions(options);
  const bytes = [];
  let current = 0;
  let count = 0;
  for (let p = 0; p < png.width * png.height; p++) {
    for (const c of offsets) {
      current = (current << 1) | ((png.data[p * 4 + c] >> bit) & 1);
      count += 1;
      if (count === 8) {
        if (current === 0) return new TextDecoder().decode(new Uint8Array(bytes));
        bytes.push(current);
        current = 0;
        count = 0;
      }
    }
  }
  throw new Error('No end marker found');
}

/** Build-time generator: returns puzzle HTML plus the PNG file to write. */
export function generate(stage, secret, { escapeHtml }) {
  if (!secret.hidden) {
    throw new Error(`Stage ${stage.id} (lsb-image) needs "hidden" in secrets.json`);
  }
  let options;
  try {
    options = { bit: secret.bit ?? 0, channels: secret.channels ?? 'rgb' };
    parseOptions(options);
  } catch (err) {
    throw new Error(`Stage ${stage.id} (lsb-image): ${err.message}`);
  }
  const png = embed(makeCover(480, 320, COVER_SEED), secret.hidden, options);
  const fileName = 'signal.png';
  return {
    html: `<img class="puzzle-image" src="${escapeHtml(fileName)}" width="480" height="320" alt="A dark, grainy image">`,
    files: [{ name: fileName, data: PNG.sync.write(png) }],
  };
}
