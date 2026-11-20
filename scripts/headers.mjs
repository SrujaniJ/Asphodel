// Reads and writes the `_headers` file format used by Cloudflare Pages and Netlify.
//
//   /path/pattern
//     Header-Name: value
//
// A line that starts at column 0 is a URL pattern. The indented lines under it are headers for
// every URL that matches. `*` matches any run of characters, including none, so "/a/*" matches
// "/a/" and "/a/b/c". Lines starting with # are comments.
//
// The build uses formatRules() to add stage-specific rules. The local server uses parseHeaders()
// and headersFor() so `npm run serve` sends the same headers the real host would.

/** Parse `_headers` text into [{ pattern, headers: [[name, value], ...] }]. */
export function parseHeaders(text) {
  const rules = [];
  let current = null;
  for (const raw of text.split(/\r?\n/)) {
    if (!raw.trim() || raw.trim().startsWith('#')) continue;
    if (!/^\s/.test(raw)) {
      current = { pattern: raw.trim(), headers: [] };
      rules.push(current);
      continue;
    }
    const line = raw.trim();
    const colon = line.indexOf(':');
    if (!current || colon < 1) throw new Error(`Bad line in _headers: "${line}"`);
    current.headers.push([line.slice(0, colon).trim(), line.slice(colon + 1).trim()]);
  }
  return rules;
}

function patternToRegExp(pattern) {
  const escaped = pattern.split('*').map((part) => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&'));
  return new RegExp(`^${escaped.join('.*')}$`);
}

/**
 * Headers for one URL path. When several rules set the same header, the values are joined
 * with ", ", which is what Cloudflare Pages does.
 */
export function headersFor(rules, urlPath) {
  const out = {};
  for (const rule of rules) {
    if (!patternToRegExp(rule.pattern).test(urlPath)) continue;
    for (const [name, value] of rule.headers) {
      const key = Object.keys(out).find((k) => k.toLowerCase() === name.toLowerCase()) ?? name;
      out[key] = out[key] ? `${out[key]}, ${value}` : value;
    }
  }
  return out;
}

/** Turn [{ pattern, headers: { name: value } }] into `_headers` text. */
export function formatRules(rules) {
  return rules
    .map(({ pattern, headers }) => [pattern, ...Object.entries(headers).map(([n, v]) => `  ${n}: ${v}`)].join('\n'))
    .join('\n\n');
}
