import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  generate, synthesise, toPcm, embed, extract, writeWav, readWav, rowBands, columnTime, SAMPLE_RATE,
} from '../src/puzzles/audio.mjs';
import { textColumns } from '../src/puzzles/font.mjs';

const stage = { id: 's4' };
const secret = {
  answer: 'pale harbour vigil',
  spectrogram: 'PALE. BIT 1, LEFT.',
  hidden: 'The rest is HARBOUR VIGIL.',
  bit: 1,
  channel: 'left',
};
const esc = { escapeHtml: (s) => s };

/** Power of one frequency over a stretch of samples (Goertzel algorithm). */
function power(samples, from, to, freq) {
  const k = 2 * Math.cos((2 * Math.PI * freq) / SAMPLE_RATE);
  let a = 0;
  let b = 0;
  for (let i = from; i < to; i++) {
    const c = samples[i] + k * a - b;
    b = a;
    a = c;
  }
  return a * a + b * b - k * a * b;
}

/** Average power across a frequency band during one font column. */
function bandPower(samples, column, band) {
  const { start, end } = columnTime(column);
  const from = Math.round((start + 0.01) * SAMPLE_RATE);
  const to = Math.round((end - 0.01) * SAMPLE_RATE);
  let sum = 0;
  let n = 0;
  for (let f = band.low + 20; f < band.high; f += 40) { sum += power(samples, from, to, f); n++; }
  return sum / n;
}

test('the spectrogram shows the font: lit pixels are loud, unlit pixels are quiet', () => {
  const text = 'TL';
  const { left } = synthesise(text);
  const columns = textColumns(text);
  const bands = rowBands();
  let lit = Infinity;
  let dark = 0;
  columns.forEach((col, c) => {
    col.forEach((on, row) => {
      const p = bandPower(left, c, bands[row]);
      if (on) lit = Math.min(lit, p);
      else dark = Math.max(dark, p);
    });
  });
  // The quietest lit pixel is still far louder than the loudest unlit one
  assert.ok(lit > dark * 20, `lit ${lit.toFixed(1)} vs dark ${dark.toFixed(1)}`);
});

test('the top font row is drawn at the highest frequency', () => {
  const bands = rowBands();
  for (let i = 1; i < bands.length; i++) assert.ok(bands[i].high < bands[i - 1].low);
  assert.ok(bands.at(-1).low > 1500, 'text sits above the voicemail beep');
  assert.ok(bands[0].high <= 8000, 'text fits the default 0 to 8 kHz view');
});

test('a WAV file round trips and has the expected format', () => {
  const pcm = [Int16Array.from([0, 1, -1, 32767]), Int16Array.from([-32768, 5, 6, 7])];
  const buf = writeWav(pcm);
  assert.equal(buf.length, 44 + 16);
  assert.equal(buf.readUInt16LE(22), 2, 'stereo');
  assert.equal(buf.readUInt32LE(24), SAMPLE_RATE);
  assert.equal(buf.readUInt16LE(34), 16, '16-bit');
  const back = readWav(buf);
  assert.deepEqual(back.pcm, pcm);
});

test('embed then extract returns the message for every allowed bit and channel', () => {
  for (const channel of ['left', 'right']) {
    for (let bit = 0; bit <= 3; bit++) {
      const pcm = toPcm(synthesise('A'));
      embed(pcm, 'hello there', { bit, channel });
      assert.equal(extract(pcm, { bit, channel }), 'hello there');
    }
  }
});

test('only the chosen bit of the chosen channel changes', () => {
  const before = toPcm(synthesise('A'));
  const after = [before[0].slice(), before[1].slice()];
  embed(after, 'a quiet message', { bit: 2, channel: 'right' });
  assert.deepEqual(after[0], before[0], 'left untouched');
  let changed = 0;
  for (let i = 0; i < before[1].length; i++) {
    const diff = before[1][i] ^ after[1][i];
    assert.ok(diff === 0 || diff === 4, `sample ${i} changed outside bit 2`);
    if (diff) changed++;
  }
  assert.ok(changed > 0);
});

test('the channels differ by more than the hidden bits', () => {
  const [l, r] = toPcm(synthesise('A'));
  let big = 0;
  for (let i = 0; i < l.length; i++) if (Math.abs(l[i] - r[i]) > 16) big++;
  assert.ok(big > l.length / 2, 'subtracting channels does not expose the hidden bits');
});

test('generator returns an audio player and a WAV that holds both layers', () => {
  const out = generate(stage, secret, esc);
  assert.match(out.html, /<audio[^>]+src="voicemail.wav"/);
  assert.deepEqual(out.files.map((f) => f.name), ['voicemail.wav']);
  const { rate, pcm } = readWav(out.files[0].data);
  assert.equal(rate, SAMPLE_RATE);
  assert.equal(extract(pcm, secret), secret.hidden);
});

test('the build is repeatable', () => {
  const a = generate(stage, secret, esc).files[0].data;
  const b = generate(stage, secret, esc).files[0].data;
  assert.ok(a.equals(b));
});

test('bad settings stop the build with the stage named', () => {
  const bad = (change, pattern) => assert.throws(() => generate(stage, { ...secret, ...change }, esc), pattern);
  bad({ spectrogram: '' }, /s4 \(audio-spectrogram\).*needs "spectrogram"/);
  bad({ spectrogram: 'two\nlines' }, /needs "spectrogram"/);
  bad({ spectrogram: 'X'.repeat(65) }, /limit is 64/);
  bad({ spectrogram: 'PALE & BIT 1' }, /cannot draw "&"/);
  bad({ hidden: '' }, /needs "hidden"/);
  bad({ bit: 4 }, /0 to 3/);
  bad({ bit: 1.5 }, /0 to 3/);
  bad({ channel: 'centre' }, /"left" or "right"/);
  bad({ spectrogram: 'PALE HARBOUR VIGIL' }, /whole answer is readable/);
});
