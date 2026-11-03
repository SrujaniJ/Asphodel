// Least significant bit (LSB) image steganography generator.
//
// Each pixel has red, green and blue values from 0 to 255. Changing the lowest bit of each
// value changes the colour by at most 1 out of 255, which the eye cannot see. We store the
// message one bit at a time in those lowest bits, in the order R, G, B of pixel 0, then pixel 1,
// and so on, left to right, top to bottom. Bytes are written most significant bit first and the
// message ends with a zero byte. This is the layout zsteg scans as "b1,rgb,lsb,xy", so the
// stage should be solvable with a standard tool. Confirm with zsteg before launch (test plan).

import { PNG } from 'pngjs';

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

function messageBits(message) {
  const bytes = [...new TextEncoder().encode(message), 0]; // zero byte marks the end
  const bits = [];
  for (const byte of bytes) {
    for (let b = 7; b >= 0; b--) bits.push((byte >> b) & 1);
  }
  return bits;
}

/** Hide a message in the image. Mutates and returns the PNG. */
export function embed(png, message) {
  const bits = messageBits(message);
  const capacity = png.width * png.height * 3;
  if (bits.length > capacity) {
    throw new Error(`Message needs ${bits.length} bits but image only holds ${capacity}`);
  }
  let bit = 0;
  for (let p = 0; p < png.width * png.height && bit < bits.length; p++) {
    for (let c = 0; c < 3 && bit < bits.length; c++) {
      const i = p * 4 + c;
      png.data[i] = (png.data[i] & 0xfe) | bits[bit++];
    }
  }
  return png;
}

/** Read a hidden message back out (used in tests, and the way a player's tool would). */
export function extract(png) {
  const bytes = [];
  let current = 0;
  let count = 0;
  for (let p = 0; p < png.width * png.height; p++) {
    for (let c = 0; c < 3; c++) {
      current = (current << 1) | (png.data[p * 4 + c] & 1);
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
  const png = embed(makeCover(480, 320, 3301), secret.hidden);
  const fileName = 'signal.png';
  return {
    html: `<img class="puzzle-image" src="${escapeHtml(fileName)}" width="480" height="320" alt="A dark, grainy image">`,
    files: [{ name: fileName, data: PNG.sync.write(png) }],
  };
}
