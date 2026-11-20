// Web header stage generator.
//
// The stage page shows nothing useful. Its source holds an HTML comment pointing to a hidden
// path under the stage folder. That path serves a near-empty page, but the HTTP response carries
// a custom header whose value is the stage message wrapped in several encoding layers (see
// layers.mjs). The player finds the path in the page source, opens it, reads the header in the
// browser's dev tools (Network tab) or with `curl -I`, then peels the layers in CyberChef.
//
// Static hosts cannot run code, so the header is set through the `_headers` file that Cloudflare
// Pages and Netlify read. The generator returns a header rule and the build adds it to that file.
// `scripts/serve.mjs` reads the same file so local testing behaves like the host.

import { encodeLayers } from './layers.mjs';
import { normalise } from '../shared/answer.mjs';

const DEFAULT_HEADER = 'X-Trace';

// Headers the site already sets, or that the browser or host treat specially. Reusing one would
// merge with or break the existing value.
const RESERVED_HEADERS = [
  'content-security-policy', 'x-content-type-options', 'referrer-policy', 'x-robots-tag',
  'content-type', 'content-length', 'cache-control', 'set-cookie', 'location', 'link',
];

// Cloudflare Pages allows 2,000 characters per `_headers` line. Leave room for the name.
const MAX_VALUE_LENGTH = 1800;

const HIDDEN_PAGE = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex, nofollow">
  <title>.</title>
  <link rel="stylesheet" href="/assets/style.css">
</head>
<body>
  <main>
    <p class="flavour">Not here. Look closer.</p>
  </main>
</body>
</html>
`;

/** Check the stage settings. Returns the cleaned values or throws with a plain message. */
export function parseSettings(secret) {
  const { path, hidden, layers, header = DEFAULT_HEADER, comment = '{path}/' } = secret;
  if (!hidden) throw new Error('needs "hidden" (the message to put in the header)');
  if (typeof path !== 'string' || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(path)) {
    throw new Error('needs "path": lowercase letters, digits and single hyphens, such as "trace-route"');
  }
  if (!Array.isArray(layers) || layers.length === 0) {
    throw new Error('needs "layers": a list of encodings such as ["xor:key", "base64", "hex"]');
  }
  if (typeof header !== 'string' || !/^[A-Za-z0-9-]+$/.test(header) || RESERVED_HEADERS.includes(header.toLowerCase())) {
    throw new Error(`"header" must be a custom header name such as "${DEFAULT_HEADER}" (got ${JSON.stringify(header)})`);
  }
  if (typeof comment !== 'string' || !comment.includes('{path}') || /--|>/.test(comment)) {
    throw new Error('"comment" must contain "{path}" and must not contain "--" or ">"');
  }
  return { path, hidden, layers, header, comment };
}

/** Build-time generator: returns puzzle HTML, the hidden page, and the header rule. */
export function generate(stage, secret) {
  let settings;
  let value;
  try {
    settings = parseSettings(secret);
    value = encodeLayers(settings.hidden, settings.layers);
  } catch (err) {
    throw new Error(`Stage ${stage.id} (web-header): ${err.message}`);
  }
  const fail = (msg) => { throw new Error(`Stage ${stage.id} (web-header): ${msg}`); };

  if (!/^[\x21-\x7e]([\x20-\x7e]*[\x21-\x7e])?$/.test(value)) {
    fail('the last layer must give printable text. End with base64, base32 or hex.');
  }
  if (value.length > MAX_VALUE_LENGTH) {
    fail(`header value is ${value.length} characters, the limit is ${MAX_VALUE_LENGTH}. Shorten "hidden" or use fewer layers.`);
  }
  const answer = normalise(secret.answer ?? '');
  if (answer && normalise(value).includes(answer)) {
    fail('the answer is still readable in the header. Add a layer that hides it.');
  }

  const { path, header, comment } = settings;
  return {
    // Not HTML-escaped: entities are not decoded inside comments. parseSettings already
    // blocks "--" and ">", which are the only ways to break out of a comment.
    html: `<!-- ${comment.replaceAll('{path}', path)} -->`,
    files: [{ name: `${path}/index.html`, data: HIDDEN_PAGE }],
    headers: [{ path: `${path}/*`, headers: { [header]: value } }],
  };
}
