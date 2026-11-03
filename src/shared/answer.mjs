// Shared by the build script (Node.js) and the browser.
// Both environments provide globalThis.crypto.subtle, so one file serves both.
// If this file changes, every stage URL changes, so treat it as stable.

export const SLUG_LENGTH = 24; // hex characters = 96 bits

/**
 * Normalise a player's answer so formatting differences do not matter.
 * "Light, the Door!" and "light the door" both become "lightthedoor".
 */
export function normalise(answer) {
  return String(answer)
    .normalize('NFKD')               // split accented letters into letter + accent mark
    .replace(/[̀-ͯ]/g, '') // drop the accent marks
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');      // keep only letters and digits
}

/**
 * Turn an answer into the folder name of the next stage.
 * slug = first 24 hex chars of SHA-256("<siteSalt>|<stageId>|<normalised answer>")
 */
export async function deriveSlug(siteSalt, stageId, answer) {
  const input = `${siteSalt}|${stageId}|${normalise(answer)}`;
  const bytes = new TextEncoder().encode(input);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  const hex = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
  return hex.slice(0, SLUG_LENGTH);
}
