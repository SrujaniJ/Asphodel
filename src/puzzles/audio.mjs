// Audio stage generator ("audio-spectrogram"). Chains two techniques.
//
// The player gets a short "voicemail": a beep, then hiss. Listening gives nothing useful.
//
// Layer 1, spectrogram. Text is drawn into the sound itself. Each letter of the 5 by 7 font
// (font.mjs) becomes a block of time, and each lit pixel becomes energy in one frequency band.
// Opened in a spectrogram view (Audacity, Sonic Visualiser), the text appears as letters.
// That text gives part of the answer and says where layer 2 is.
//
// Layer 2, sample bits. The WAV is 16-bit stereo. A second message is stored one bit at a time
// in a chosen bit of each sample of one channel, from the first sample on, bytes most
// significant bit first, ending with a zero byte (the same layout as stage 1, moved to sound).
// Bits 0 to 3 change a sample by at most 8 out of 32768, far below the hiss, so it is silent.
// The player reads the bits out with a few lines of Python (the `wave` module) or a similar
// script, using the bit and channel the spectrogram names.
//
// The two channels get different hiss, so subtracting one from the other does not expose the
// hidden bits. Everything is generated from a fixed seed, so builds are repeatable.

import { textColumns, GLYPH_HEIGHT } from './font.mjs';
import { normalise } from '../shared/answer.mjs';

export const SAMPLE_RATE = 22050; // Nyquist 11 kHz: room for the text band, half the file size of 44.1 kHz
const CHANNELS = 2;
const CHANNEL_INDEX = { left: 0, right: 1 };

const BEEP = { start: 0.6, length: 0.45, freq: 1000 }; // voicemail tone, below the text band
const TEXT_START = 1.6; // seconds
const TAIL = 1.0; // seconds of hiss after the text
const COLUMN_SECONDS = 0.09; // time per font column: wide enough to read at default zoom and FFT sizes
const BAND = { low: 2200, high: 7800 }; // text sits here, inside Audacity's default view (0 to 8 kHz)
const TONE_SPACING = 25; // Hz between tones inside a pixel, so each pixel reads as a solid block
const RAMP_SECONDS = 0.004; // fade each pixel in and out so edges do not click and smear
const HISS = 0.012; // background noise level, as a fraction of full scale
const MAX_TEXT = 64;
const SEED = 0x5afe;

function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    // xorshift32, as in lsb.mjs
    s ^= s << 13; s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5; s >>>= 0;
    return s / 0x100000000;
  };
}

/** Check and normalise the layer 2 options. */
export function parseOptions({ bit = 0, channel = 'left' } = {}) {
  if (!Number.isInteger(bit) || bit < 0 || bit > 3) {
    throw new Error(`"bit" must be a whole number from 0 to 3 (got ${JSON.stringify(bit)}). Higher bits become audible.`);
  }
  if (!(channel in CHANNEL_INDEX)) {
    throw new Error(`"channel" must be "left" or "right" (got ${JSON.stringify(channel)})`);
  }
  return { bit, channel: CHANNEL_INDEX[channel] };
}

/** Frequency band of each font row, top row first (highest frequency at the top, as in a spectrogram). */
export function rowBands() {
  const height = (BAND.high - BAND.low) / GLYPH_HEIGHT;
  return Array.from({ length: GLYPH_HEIGHT }, (_, row) => {
    const high = BAND.high - row * height;
    // Leave a small gap between rows so they read as separate pixels
    return { low: high - height + height * 0.1, high: high - height * 0.1 };
  });
}

/** Time span of each text column in seconds. */
export const columnTime = (i) => ({ start: TEXT_START + i * COLUMN_SECONDS, end: TEXT_START + (i + 1) * COLUMN_SECONDS });

/**
 * Draw text into sound. Returns { left, right } as Float64Arrays in the range -1 to 1.
 * Each lit pixel is a cluster of sine tones with random phases filling its band.
 */
export function synthesise(text) {
  const columns = textColumns(text);
  const total = Math.ceil((TEXT_START + columns.length * COLUMN_SECONDS + TAIL) * SAMPLE_RATE);
  const tone = new Float64Array(total);
  const rand = rng(SEED);

  // Tones for each row: a list of { freq, phase }
  const rows = rowBands().map(({ low, high }) => {
    const tones = [];
    for (let f = low; f <= high; f += TONE_SPACING) tones.push({ freq: f, phase: rand() * 2 * Math.PI });
    return tones;
  });
  const tonesPerColumn = rows.reduce((n, r) => n + r.length, 0);
  const amp = 0.6 / Math.sqrt(tonesPerColumn); // random phases add like noise: keeps peaks in range

  const colLen = Math.round(COLUMN_SECONDS * SAMPLE_RATE);
  const ramp = Math.round(RAMP_SECONDS * SAMPLE_RATE);
  const start0 = Math.round(TEXT_START * SAMPLE_RATE);

  rows.forEach((tones, row) => {
    // Envelope for this row: 1 where the pixel is lit, 0 where not, with short fades between
    const env = new Float64Array(total);
    columns.forEach((col, c) => {
      if (!col[row]) return;
      const a = start0 + c * colLen;
      for (let i = a; i < a + colLen; i++) env[i] = 1;
    });
    // Smooth the edges with a moving average of length `ramp`
    let sum = 0;
    const smooth = new Float64Array(total);
    for (let i = 0; i < total; i++) {
      sum += env[i] - (i >= ramp ? env[i - ramp] : 0);
      smooth[i] = sum / ramp;
    }
    for (const { freq, phase } of tones) {
      // Rotate a phasor instead of calling sin() for every sample: same result, much faster
      const step = (2 * Math.PI * freq) / SAMPLE_RATE;
      const cs = Math.cos(step);
      const sn = Math.sin(step);
      let re = Math.cos(phase);
      let im = Math.sin(phase);
      for (let i = 0; i < total; i++) {
        if (smooth[i] !== 0) tone[i] += amp * smooth[i] * im;
        const r = re * cs - im * sn;
        im = re * sn + im * cs;
        re = r;
      }
    }
  });

  // Voicemail beep, with a short fade in and out
  const b0 = Math.round(BEEP.start * SAMPLE_RATE);
  const bLen = Math.round(BEEP.length * SAMPLE_RATE);
  for (let i = 0; i < bLen; i++) {
    const fade = Math.min(1, i / ramp, (bLen - i) / ramp);
    tone[b0 + i] += 0.3 * fade * Math.sin((2 * Math.PI * BEEP.freq * i) / SAMPLE_RATE);
  }

  // Different hiss on each channel
  const left = new Float64Array(total);
  const right = new Float64Array(total);
  const noise = () => (rand() + rand() + rand() - 1.5) * 2 * HISS; // roughly Gaussian
  for (let i = 0; i < total; i++) {
    left[i] = tone[i] + noise();
    right[i] = tone[i] + noise();
  }
  return { left, right };
}

/** Convert -1..1 floats to 16-bit integers, scaled so the loudest sample sits at 90% of full scale. */
export function toPcm({ left, right }) {
  let peak = 0;
  for (let i = 0; i < left.length; i++) peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]));
  const scale = (0.9 * 32767) / (peak || 1);
  const pcm = [new Int16Array(left.length), new Int16Array(right.length)];
  for (let i = 0; i < left.length; i++) {
    pcm[0][i] = Math.round(left[i] * scale);
    pcm[1][i] = Math.round(right[i] * scale);
  }
  return pcm;
}

function messageBits(message) {
  const bytes = [...new TextEncoder().encode(message), 0];
  const bits = [];
  for (const byte of bytes) for (let b = 7; b >= 0; b--) bits.push((byte >> b) & 1);
  return bits;
}

/** Hide a message in one bit of one channel. Mutates and returns pcm. */
export function embed(pcm, message, options) {
  const { bit, channel } = parseOptions(options);
  const bits = messageBits(message);
  const samples = pcm[channel];
  if (bits.length > samples.length) throw new Error(`message needs ${bits.length} samples but the audio has ${samples.length}`);
  const mask = 1 << bit;
  for (let i = 0; i < bits.length; i++) samples[i] = (samples[i] & ~mask) | (bits[i] << bit);
  return pcm;
}

/** Read the message back (used in tests, and what a player's script does). */
export function extract(pcm, options) {
  const { bit, channel } = parseOptions(options);
  const samples = pcm[channel];
  const bytes = [];
  let current = 0;
  for (let i = 0; i < samples.length; i++) {
    current = (current << 1) | ((samples[i] >> bit) & 1);
    if (i % 8 === 7) {
      if (current === 0) return new TextDecoder().decode(new Uint8Array(bytes));
      bytes.push(current);
      current = 0;
    }
  }
  throw new Error('No end marker found');
}

/** Write a standard PCM WAV file (RIFF, 16-bit, interleaved stereo). */
export function writeWav(pcm) {
  const frames = pcm[0].length;
  const dataBytes = frames * CHANNELS * 2;
  const buf = Buffer.alloc(44 + dataBytes);
  buf.write('RIFF', 0, 'ascii');
  buf.writeUInt32LE(36 + dataBytes, 4);
  buf.write('WAVE', 8, 'ascii');
  buf.write('fmt ', 12, 'ascii');
  buf.writeUInt32LE(16, 16); // fmt chunk size
  buf.writeUInt16LE(1, 20); // PCM
  buf.writeUInt16LE(CHANNELS, 22);
  buf.writeUInt32LE(SAMPLE_RATE, 24);
  buf.writeUInt32LE(SAMPLE_RATE * CHANNELS * 2, 28); // bytes per second
  buf.writeUInt16LE(CHANNELS * 2, 32); // bytes per frame
  buf.writeUInt16LE(16, 34); // bits per sample
  buf.write('data', 36, 'ascii');
  buf.writeUInt32LE(dataBytes, 40);
  let o = 44;
  for (let i = 0; i < frames; i++) {
    buf.writeInt16LE(pcm[0][i], o);
    buf.writeInt16LE(pcm[1][i], o + 2);
    o += 4;
  }
  return buf;
}

/** Read a WAV written by writeWav back into two Int16Arrays (tests use this). */
export function readWav(buf) {
  if (buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WAVE') throw new Error('not a WAV file');
  let o = 12;
  let fmt = null;
  while (o + 8 <= buf.length) {
    const id = buf.toString('ascii', o, o + 4);
    const size = buf.readUInt32LE(o + 4);
    if (id === 'fmt ') {
      fmt = { channels: buf.readUInt16LE(o + 10), rate: buf.readUInt32LE(o + 12), bits: buf.readUInt16LE(o + 22) };
    } else if (id === 'data') {
      if (!fmt || fmt.channels !== 2 || fmt.bits !== 16) throw new Error('expected 16-bit stereo');
      const frames = size / 4;
      const pcm = [new Int16Array(frames), new Int16Array(frames)];
      for (let i = 0; i < frames; i++) {
        pcm[0][i] = buf.readInt16LE(o + 8 + i * 4);
        pcm[1][i] = buf.readInt16LE(o + 10 + i * 4);
      }
      return { rate: fmt.rate, pcm };
    }
    o += 8 + size + (size % 2);
  }
  throw new Error('no data chunk');
}

/** Build-time generator: returns the puzzle HTML and the WAV file. */
export function generate(stage, secret, { escapeHtml }) {
  const fail = (msg) => { throw new Error(`Stage ${stage.id} (audio-spectrogram): ${msg}`); };
  const { spectrogram, hidden } = secret;
  if (typeof spectrogram !== 'string' || !spectrogram.trim() || /[\r\n]/.test(spectrogram)) {
    fail('needs "spectrogram": one line of text to draw into the sound');
  }
  if (spectrogram.length > MAX_TEXT) fail(`"spectrogram" is ${spectrogram.length} characters, the limit is ${MAX_TEXT}`);
  if (!hidden) fail('needs "hidden" (the message in the sample bits)');
  let options;
  try {
    options = { bit: secret.bit ?? 0, channel: secret.channel ?? 'left' };
    parseOptions(options);
  } catch (err) { fail(err.message); }

  // If the whole answer is in the spectrogram, layer 2 can be skipped
  const answer = normalise(secret.answer ?? '');
  if (answer && normalise(spectrogram).includes(answer)) {
    fail('the whole answer is readable in the spectrogram. Put part of it in "hidden" so both layers are needed.');
  }

  let pcm;
  try {
    pcm = toPcm(synthesise(spectrogram));
    embed(pcm, hidden, options);
  } catch (err) { fail(err.message); }

  const fileName = 'voicemail.wav';
  return {
    html: `<audio class="puzzle-audio" controls preload="none" src="${escapeHtml(fileName)}"></audio>\n      <p><a href="${escapeHtml(fileName)}" download>${escapeHtml(fileName)}</a></p>`,
    files: [{ name: fileName, data: writeWav(pcm) }],
  };
}
