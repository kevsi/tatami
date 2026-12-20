/** Pilote — vue source : filtrage par genre/tags ; réversible (sélèction effacée à la fin). */
import { connecter, pause, reinitialiser, ouvrirCatalogue, choisirLangue, ouvrirSource, jusqua } from './client.mjs';

const session = await connecter();
const { evaluer } = session;

await reinitialiser(session);
await ouvrirCatalogue(session);
await jusqua(evaluer, `[...document.querySelectorAll('.lang-tile')].some((x) => /^FR\\b/.test(x.innerText.trim()))`, {
  delai: 60000,
  quoi: 'tuile FR',
});
await choisirLangue(session, 'FR');
if (!(await ouvrirSource(session, 'LELMANGA'))) throw new Error('LELMANGA absente');
await jusqua(evaluer, `document.querySelectorAll('.manga').length > 0`, { delai: 60000, quoi: 'la grille' });
await pause(1500);

const initial = await evaluer(`document.querySelectorAll('.manga').length`);
const tags = await evaluer(`(() => {
  const chips = [...document.querySelectorAll('.chips .chip:not(.chip-clear):not(.chip-more)')];
  return chips.map((c) => ({ label: c.textContent.trim(), pressed: c.getAttribute('aria-pressed') }));
})()`);
const total = await evaluer(`document.querySelectorAll('.manga').length`);
console.log('cartes initiales :', initial, '| tags :', JSON.stringify(tags.slice(0, 12)));

if (tags.length === 0) {
  console.log('RESULTAT: OK (cette source n’annonce aucun filtre de genre)');
  process.exit(0);
}
const cible = tags[0];
await evaluer(`(() => { const b = [...document.querySelectorAll('.chips .chip:not(.chip-clear):not(.chip-more)')].find((x) => x.textContent.trim() === ${JSON.stringify(cible.label)}); if (b) b.click(); })()`);
await pause(3000);
const apres = await evaluer(`({ cartes: document.querySelectorAll('.manga').length, pressed: [...document.querySelectorAll('.chips .chip:not(.chip-clear)')].find((x) => x.textContent.trim() === ${JSON.stringify(cible.label)})?.getAttribute('aria-pressed') })`);
console.log('après tag :', JSON.stringify(apres));
console.log('RESULTAT: tag appliqué ->', apres.cartes);

// effacer
await evaluer(`(() => { const b = [...document.querySelectorAll('.chips .chip-clear')].find((x) => true) || [...document.querySelectorAll('.chips .chip:not(.chip-clear)')].find((x) => x.getAttribute('aria-pressed') === 'true'); if (b) b.click(); })()`);
await pause(2200);
const restaure = await evaluer(`document.querySelectorAll('.manga').length`);
console.log('après effacement :', restaure);
process.exit(0);
