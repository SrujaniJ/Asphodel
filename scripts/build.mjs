// Build script: turns content/stages.json + content/secrets.json into a static site in dist/.
//
// Usage:
//   node scripts/build.mjs                         (uses content/secrets.json, writes dist/)
//   node scripts/build.mjs --secrets <file> --out <dir>
//
// Stage 0 is written to <out>/index.html.
// Stage N (N >= 1) is written to <out>/s/<slug>/index.html, where slug is derived from the
// answer to stage N-1. Answers themselves are never written to <out>.

import { readFile, writeFile, mkdir, rm, copyFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { deriveSlug, normalise } from '../src/shared/answer.mjs';
import * as vigenere from '../src/puzzles/vigenere.mjs';
import * as lsb from '../src/puzzles/lsb.mjs';
import * as webheader from '../src/puzzles/webheader.mjs';
import * as pgp from '../src/puzzles/pgp.mjs';
import * as audio from '../src/puzzles/audio.mjs';
import * as bookcipher from '../src/puzzles/bookcipher.mjs';
import { formatRules } from './headers.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// Registry of puzzle generators. Adding a new stage type = add a module and one line here.
export const GENERATORS = {
  vigenere: vigenere.generate,
  'lsb-image': lsb.generate,
  'web-header': webheader.generate,
  'pgp-verify': pgp.generate,
  'audio-spectrogram': audio.generate,
  'book-cipher': bookcipher.generate,
};

export function escapeHtml(text) {
  return String(text)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

/** Check stage definitions and secrets before generating anything. Returns warnings. */
export function validate(config, secrets) {
  const errors = [];
  const warnings = [];
  const { stages } = config;

  if (!config.siteSalt) errors.push('stages.json is missing "siteSalt"');
  if (!Array.isArray(stages) || stages.length < 2) {
    errors.push('stages.json needs at least one puzzle stage and a finale');
  } else {
    const ids = new Set();
    stages.forEach((stage, i) => {
      if (!stage.id) errors.push(`Stage at position ${i} has no "id"`);
      if (ids.has(stage.id)) errors.push(`Duplicate stage id "${stage.id}"`);
      ids.add(stage.id);

      const isLast = i === stages.length - 1;
      if (isLast) {
        if (stage.type !== 'finale') errors.push('The last stage must have type "finale"');
        return;
      }
      if (stage.type === 'finale') errors.push(`Only the last stage can be the finale (found at ${stage.id})`);
      else if (!GENERATORS[stage.type]) errors.push(`Stage ${stage.id} has unknown type "${stage.type}"`);

      const secret = secrets[stage.id];
      if (!secret || !secret.answer) {
        errors.push(`secrets.json has no "answer" for stage ${stage.id}`);
      } else {
        if (!normalise(secret.answer)) errors.push(`Answer for ${stage.id} is empty after normalising`);
        const words = secret.answer.trim().split(/\s+/).length;
        if (words < 3) warnings.push(`Answer for ${stage.id} has ${words} word(s). Use 3+ uncommon words to resist brute force (threat T5).`);
      }
    });
  }

  if (errors.length) {
    const err = new Error('Build stopped:\n  - ' + errors.join('\n  - '));
    err.validationErrors = errors;
    throw err;
  }
  return warnings;
}

function renderPage(template, { stage, config, puzzleHtml, isFinale, isFirst }) {
  const form = isFinale
    ? ''
    : `<form id="answer-form" autocomplete="off">
      <label for="answer">Answer</label>
      <div class="row">
        <input id="answer" name="answer" type="text" spellcheck="false" required>
        <button type="submit">Submit</button>
      </div>
      <p id="feedback" role="status" aria-live="polite"></p>
    </form>`;

  // Optional site-wide notice (such as "this is a preview"), shown on the landing page only
  const notice = isFirst && config.notice ? `<p class="notice">${escapeHtml(config.notice)}</p>` : '';

  return template
    .replaceAll('{{NOTICE}}', notice)
    .replaceAll('{{TITLE}}', escapeHtml(stage.title ?? ''))
    .replaceAll('{{FLAVOUR}}', escapeHtml(stage.flavour ?? ''))
    .replaceAll('{{STAGE_ID}}', escapeHtml(stage.id))
    .replaceAll('{{SITE_SALT}}', escapeHtml(config.siteSalt))
    .replaceAll('{{PUZZLE}}', puzzleHtml)
    .replaceAll('{{FORM}}', form);
}

/** Main build. Returns { pages: [{ stageId, dir }], warnings }. */
export async function build({
  stagesPath = path.join(ROOT, 'content/stages.json'),
  secretsPath = path.join(ROOT, 'content/secrets.json'),
  outDir = path.join(ROOT, 'dist'),
} = {}) {
  if (!existsSync(secretsPath)) {
    throw new Error(`Secrets file not found at ${secretsPath}. Copy content/secrets.example.json to content/secrets.json and fill it in.`);
  }
  const config = JSON.parse(await readFile(stagesPath, 'utf8'));
  const secrets = JSON.parse(await readFile(secretsPath, 'utf8'));
  const warnings = validate(config, secrets);

  const template = await readFile(path.join(ROOT, 'src/site/stage.html'), 'utf8');

  await rm(outDir, { recursive: true, force: true });
  await mkdir(path.join(outDir, 'assets'), { recursive: true });

  const pages = [];
  const headerRules = []; // stage-specific rules, added to _headers after the site-wide ones
  let dir = outDir; // stage 0 lives at the site root

  for (let i = 0; i < config.stages.length; i++) {
    const stage = config.stages[i];
    const isFinale = stage.type === 'finale';
    const secret = secrets[stage.id] ?? {};

    let puzzleHtml = '';
    let files = [];
    let headers = [];
    let clues = [];
    if (!isFinale) {
      ({ html: puzzleHtml, files = [], headers = [], clues = [] } = await GENERATORS[stage.type](stage, secret, { escapeHtml, rootDir: ROOT }));
    }
    // A generator can list text the previous stage must give the player (such as a key ID).
    // Spaces and colons are ignored, so "ABCD EF01" and "abcd:ef01" both count.
    if (i > 0 && clues.length) {
      const prev = config.stages[i - 1].id;
      const squash = (t) => t.replace(/[\s:]/g, '').toUpperCase();
      const prevText = squash(JSON.stringify(secrets[prev] ?? {}));
      for (const clue of clues) {
        if (!prevText.includes(squash(clue))) {
          warnings.push(`Stage ${stage.id} needs a clue in ${prev}: ${prev}'s secrets do not mention ${clue}. Without it the stage cannot be solved.`);
        }
      }
    }

    await mkdir(dir, { recursive: true });
    await writeFile(path.join(dir, 'index.html'), renderPage(template, { stage, config, puzzleHtml, isFinale, isFirst: i === 0 }));
    for (const file of files) {
      // A file name may include folders, such as "hidden/index.html"
      const target = path.join(dir, file.name);
      await mkdir(path.dirname(target), { recursive: true });
      await writeFile(target, file.data);
    }
    // Header rule paths are relative to the stage folder. Turn them into site URLs.
    const urlBase = '/' + path.relative(outDir, dir).split(path.sep).filter(Boolean).map((p) => p + '/').join('');
    for (const rule of headers) headerRules.push({ pattern: urlBase + rule.path, headers: rule.headers });
    pages.push({ stageId: stage.id, dir: path.relative(outDir, dir) || '.' });

    if (!isFinale) {
      const slug = await deriveSlug(config.siteSalt, stage.id, secret.answer);
      dir = path.join(outDir, 's', slug);
    }
  }

  // Static assets shared by every page
  await copyFile(path.join(ROOT, 'src/site/style.css'), path.join(outDir, 'assets/style.css'));
  await copyFile(path.join(ROOT, 'src/site/checker.mjs'), path.join(outDir, 'assets/checker.mjs'));
  await copyFile(path.join(ROOT, 'src/shared/answer.mjs'), path.join(outDir, 'assets/answer.mjs'));
  await copyFile(path.join(ROOT, 'src/site/404.html'), path.join(outDir, '404.html'));

  // _headers = site-wide rules from src/site/_headers, then one rule per stage that asked for one
  const baseHeaders = (await readFile(path.join(ROOT, 'src/site/_headers'), 'utf8')).trimEnd();
  const extra = headerRules.length ? '\n\n' + formatRules(headerRules) : '';
  await writeFile(path.join(outDir, '_headers'), baseHeaders + extra + '\n');
  await writeFile(path.join(outDir, 'robots.txt'), 'User-agent: *\nDisallow: /s/\n');

  return { pages, warnings };
}

// Run when called directly from the command line
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const opt = (name) => {
    const i = args.indexOf(name);
    return i >= 0 ? path.resolve(args[i + 1]) : undefined;
  };
  try {
    const { pages, warnings } = await build({ secretsPath: opt('--secrets'), outDir: opt('--out') });
    for (const w of warnings) console.warn(`warning: ${w}`);
    for (const p of pages) console.log(`built ${p.stageId.padEnd(8)} -> ${p.dir}`);
  } catch (err) {
    console.error(err.message);
    process.exit(1);
  }
}
