// Book cipher stage generator ("book-cipher").
//
// The page shows only pairs of numbers, one line per word of the hidden message:
//
//   412:7  88:3  1290:15
//
// Each pair is paragraph:word in a book the page never names. Take that word and keep its
// first letter. The player must work out which book from clues in earlier stages, get the
// same plain text edition, and count. That makes this the hardest stage.
//
// Counting rules (the player has to match them, so they are kept simple and stated here):
//   - Counting starts after the line containing the `start` marker and stops before the line
//     containing the `end` marker. Defaults are the Project Gutenberg markers ("*** START OF"
//     and "*** END OF"). If the file has no marker, the whole file is used.
//   - Paragraphs are blocks of lines separated by blank lines. A chapter heading is a paragraph.
//     Numbered from 1.
//   - Words are separated by spaces or line breaks. Numbered from 1 within each paragraph.
//
// People count words differently when they hit "well-known", "don't", "--" or "1850". So the
// generator only picks a word when every word before it in the paragraph, and the word itself,
// is plain letters (with optional quotes and punctuation around them). For those words every
// sensible counting method gives the same number, so the player's script does not have to
// match ours exactly.
//
// The book file is read at build time from a path in the secrets file. It is never published,
// and the path is kept out of the repository for the real hunt, since the book is the secret.

import { readFile } from 'node:fs/promises';
import path from 'node:path';

const DEFAULT_START = '*** START OF';
const DEFAULT_END = '*** END OF';

// A word with letters only at its core, optionally wrapped in quotes, brackets, underscores
// (Gutenberg's italics) and trailing punctuation.
const CLEAN_WORD = /^[("'‘“_\[]*([A-Za-z]+)[)"'’”_\].,;:!?]*$/;

/** Cut the text down to the part between the markers, with Windows line endings removed. */
export function bodyOf(text, { start = DEFAULT_START, end = DEFAULT_END } = {}) {
  let lines = text.replace(/\r\n?/g, '\n').split('\n');
  const s = lines.findIndex((l) => l.includes(start));
  if (s >= 0) lines = lines.slice(s + 1);
  const e = lines.findIndex((l) => l.includes(end));
  if (e >= 0) lines = lines.slice(0, e);
  return lines;
}

/** Split lines into paragraphs, each a list of words. Index 0 is paragraph 1. */
export function paragraphs(lines) {
  const out = [];
  let current = [];
  for (const line of lines) {
    if (line.trim() === '') {
      if (current.length) out.push(current);
      current = [];
    } else {
      current.push(...line.trim().split(/\s+/));
    }
  }
  if (current.length) out.push(current);
  return out;
}

/**
 * Words safe to use, grouped by first letter: { a: [[p, w], ...], ... } with 1-based numbers.
 * A word is safe when it and every word before it in its paragraph are plain words.
 */
export function candidates(paras) {
  const byLetter = {};
  paras.forEach((words, p) => {
    for (let w = 0; w < words.length; w++) {
      const m = words[w].match(CLEAN_WORD);
      if (!m) break; // everything after an awkward word could be numbered differently
      const letter = m[1][0].toLowerCase();
      (byLetter[letter] ??= []).push([p + 1, w + 1]);
    }
  });
  return byLetter;
}

/** The letter at paragraph:word, as a player would read it. */
export function letterAt(paras, p, w) {
  const word = paras[p - 1]?.[w - 1];
  if (!word) throw new Error(`no word ${p}:${w}`);
  return word.match(/[A-Za-z]/)[0].toLowerCase();
}

function rng(seedText) {
  let s = 2166136261;
  for (const ch of seedText) s = Math.imul(s ^ ch.charCodeAt(0), 16777619) >>> 0; // FNV-1a
  return () => {
    s ^= s << 13; s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5; s >>>= 0;
    return s / 0x100000000;
  };
}

/**
 * Encode a message. Returns one list of [paragraph, word] pairs per word of the message.
 * Letters are picked at random (seeded, so builds repeat) and no position is used twice,
 * so a repeated letter does not repeat a number.
 */
export function encode(message, paras, seed = '') {
  const words = message.toLowerCase().split(/\s+/).map((w) => w.replace(/[^a-z]/g, '')).filter(Boolean);
  const pool = candidates(paras);
  const used = new Set();
  const rand = rng(seed + '|' + message);
  return words.map((word) => [...word].map((letter) => {
    const free = (pool[letter] ?? []).filter(([p, w]) => !used.has(`${p}:${w}`));
    if (!pool[letter]) {
      throw new Error(`the book has no word starting with "${letter}" that can be counted safely. Pick another book or reword "hidden".`);
    }
    if (!free.length) throw new Error(`every safe word starting with "${letter}" is already used. Shorten "hidden".`);
    const pick = free[Math.floor(rand() * free.length)];
    used.add(`${pick[0]}:${pick[1]}`);
    return pick;
  }));
}

/** Decode pairs back into words (tests use this; it is what the player does). */
export const decode = (groups, paras) => groups.map((g) => g.map(([p, w]) => letterAt(paras, p, w)).join(''));

/** Build-time generator: returns the number grid as HTML. Reads the book from disk. */
export async function generate(stage, secret, { escapeHtml, rootDir = '.' }) {
  const fail = (msg) => { throw new Error(`Stage ${stage.id} (book-cipher): ${msg}`); };
  const { hidden, source, start, end } = secret;
  if (!hidden) fail('needs "hidden" (the message to encode)');
  if (/[0-9]/.test(hidden)) fail('"hidden" cannot contain digits. Spell numbers out as words.');
  if (typeof source !== 'string' || !source) fail('needs "source": path to the book as a plain text file, relative to the project folder');

  let text;
  try {
    text = await readFile(path.resolve(rootDir, source), 'utf8');
  } catch (err) {
    fail(`cannot read the book at "${source}" (${err.code ?? err.message})`);
  }
  const paras = paragraphs(bodyOf(text, { start, end }));
  if (paras.length < 20) fail(`the book has only ${paras.length} paragraphs after the markers. Check "start" and "end".`);

  let groups;
  try { groups = encode(hidden, paras, stage.id); } catch (err) { fail(err.message); }

  // Self-check: decoding must give back the message letters
  const expected = hidden.toLowerCase().split(/\s+/).map((w) => w.replace(/[^a-z]/g, '')).filter(Boolean);
  if (decode(groups, paras).join(' ') !== expected.join(' ')) fail('encoding did not round trip. This is a bug.');

  const lines = groups.map((g) => g.map(([p, w]) => `${p}:${w}`).join('  '));
  return {
    html: `<pre class="cipher">${escapeHtml(lines.join('\n'))}</pre>`,
  };
}
