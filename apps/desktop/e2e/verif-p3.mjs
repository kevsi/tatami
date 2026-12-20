/** Vérif P3 : recherche globale → marqueur .card-adult sur les fiches ADULTES. */
import { connecter, pause, reinitialiser, ouvrirCatalogue, jusqua } from './client.mjs';

const session = await connecter();
const { evaluer } = session;

await reinitialiser(session);
await ouvrirCatalogue(session);
await jusqua(evaluer, `[...document.querySelectorAll('.lang-tile')].some((x) => /^FR\\b/.test(x.innerText.trim()))`, {
  delai: 60000,
  quoi: 'tuile FR',
});
await evaluer(`(() => {
  const i = document.querySelector('#recherche-globale-champ');
  const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
  set.call(i, 'one piece');
  i.dispatchEvent(new Event('input', { bubbles: true }));
})()`);
await pause(300);
await evaluer(`(() => {
  const b = [...document.querySelectorAll('.recherche-globale button')].find((x) => /Rechercher/i.test(x.textContent));
  if (b) b.click();
})()`);
await jusqua(evaluer, `document.querySelectorAll('.manga').length > 0`, { delai: 180000, quoi: 'les résultats' });
await pause(3000);

const r = await evaluer(`(() => ({
  cartes: document.querySelectorAll('.manga').length,
  badges: document.querySelectorAll('.card-adult').length,
  badgeTextes: [...document.querySelectorAll('.card-adult')].map((b) => ({ texte: b.textContent.trim(), titre: b.getAttribute('title') })).slice(0, 4),
  premiers: [...document.querySelectorAll('.manga')].slice(0, 8).map((c) => ({
    titre: (c.querySelector('.label') || {}).textContent?.trim(),
    source: (c.querySelector('.recent-line') || {}).textContent?.trim(),
    badge: !!c.querySelector('.card-adult'),
  })),
}))()`);
console.log(JSON.stringify(r, null, 1));
process.exit(0);
