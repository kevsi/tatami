/** Capture écran de la recherche globale vers pieces-jointes (temps long). */
import { connecter, pause, reinitialiser, ouvrirCatalogue, jusqua } from './client.mjs';
import { execSync } from 'node:child_process';

const session = await connecter();
const { evaluer } = session;
const DEST = 'C:\\Users\\alexanders\\Documents\\Obsidian Vault\\Tatami\\pieces-jointes\\tatami-recherche.png';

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
const nb = await evaluer(`document.querySelectorAll('.manga').length`);
const resume = await evaluer(`[...document.querySelectorAll('.note')].map((e) => e.innerText.replace(/\\s+/g,' ').trim()).slice(0,2)`);
console.log('cartes :', nb, '| résumé :', JSON.stringify(resume));
execSync(`node e2e/capture.mjs "${DEST}"`, { cwd: process.cwd(), stdio: 'inherit' });
process.exit(0);
