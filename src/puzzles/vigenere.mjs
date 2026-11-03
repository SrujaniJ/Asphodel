// Vigenere cipher generator.
// Letters are shifted by the matching key letter; anything that is not A-Z passes through
// unchanged and does not use up a key letter. Case is preserved. This is the same behaviour
// as CyberChef's "Vigenere Encode/Decode", so players can solve it with standard tools.

function shiftText(text, key, direction) {
  const k = key.toLowerCase().replace(/[^a-z]/g, '');
  if (!k) throw new Error('Vigenere key must contain at least one letter');
  let ki = 0;
  let out = '';
  for (const ch of text) {
    const code = ch.charCodeAt(0);
    const isUpper = code >= 65 && code <= 90;
    const isLower = code >= 97 && code <= 122;
    if (!isUpper && !isLower) {
      out += ch;
      continue;
    }
    const base = isUpper ? 65 : 97;
    const shift = (k.charCodeAt(ki % k.length) - 97) * direction;
    out += String.fromCharCode(((code - base + shift + 26) % 26) + base);
    ki += 1;
  }
  return out;
}

export const encrypt = (plaintext, key) => shiftText(plaintext, key, 1);
export const decrypt = (ciphertext, key) => shiftText(ciphertext, key, -1);

/** Build-time generator: returns the HTML for the puzzle area. */
export function generate(stage, secret, { escapeHtml }) {
  if (!secret.plaintext || !secret.key) {
    throw new Error(`Stage ${stage.id} (vigenere) needs "plaintext" and "key" in secrets.json`);
  }
  const ciphertext = encrypt(secret.plaintext, secret.key);
  return {
    html: `<pre class="cipher">${escapeHtml(ciphertext)}</pre>`,
    files: [],
  };
}
