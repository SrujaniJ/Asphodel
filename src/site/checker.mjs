// Runs in the browser on every stage page.
// Turns the typed answer into the next stage's URL and checks whether that page exists.
// No answers are stored here or anywhere else in the site.

import { deriveSlug, normalise } from './answer.mjs';

const form = document.getElementById('answer-form');

if (form) {
  const input = document.getElementById('answer');
  const feedback = document.getElementById('feedback');
  const { stage, salt } = document.body.dataset;

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!normalise(input.value)) return;

    feedback.textContent = '...';
    const slug = await deriveSlug(salt, stage, input.value);
    const next = `/s/${slug}/`;

    try {
      // HEAD asks the host whether the page exists without downloading it.
      const res = await fetch(next, { method: 'HEAD', cache: 'no-store' });
      if (res.ok) {
        window.location.assign(next);
        return;
      }
    } catch {
      feedback.textContent = 'Connection problem. Try again.';
      return;
    }
    feedback.textContent = 'Nothing answers to that.';
    input.select();
  });
}
