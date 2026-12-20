/** Pilote — fiche : pagination « Afficher plus » des chapitres. */
import { connecter, pause, reinitialiser, ouvrirCatalogue, choisirLangue, ouvrirSource, jusqua } from './client.mjs';

const session = await connecter();
const { evaluer } = session;

await reinitialiser(session);
await ouvrirCatalogue(session);
await jusqua(evaluer, `[...document.querySelectorAll('.lang-tile')].some((x) => /^FR\\b/.test(x.innerText.trim()))`, {
  delai: 60000,
  quoi: 'la tuile FR peuplée',
});
await choisirLangue(session, 'FR');
if (!(await ouvrirSource(session, 'LELMANGA'))) throw new Error('LELMANGA absente');
await jusqua(evaluer, `document.querySelectorAll('.manga').length > 0`, { delai: 60000, quoi: 'la grille' });

// Poste sur la première fiche (clic retry)
let titre = null;
for (let i = 0; i < 5; i++) {
  await evaluer(`(() => { const m = document.querySelector('.manga .manga-open'); if (m) m.click(); })()`);
  await pause(2500);
  const t = await evaluer(`(document.querySelector('h1') || {}).textContent || ''`);
  if (t && t !== 'Catalogues' && t !== 'LELMANGA') { titre = t; break; }
}
console.log('fiche :', titre);
await jusqua(evaluer, `document.querySelectorAll('.chapter-cell:not(.squelette-ligne)').length > 0`, { delai: 90000, quoi: 'les chapitres' });
const compter = () => evaluer(`document.querySelectorAll('.chapter-cell:not(.squelette-ligne)').length`);
const bouton = () => evaluer(`(() => {
  const b = [...document.querySelectorAll('button')].find((x) => /Afficher plus/i.test(x.textContent));
  return b ? { texte: b.textContent.trim(), disabled: b.disabled } : null;
})()`);
const a = await compter();
const b0 = await bouton();
console.log('chapitres affichés :', a, '| bouton :', JSON.stringify(b0));
if (b0) {
  await evaluer(`(() => { const b = [...document.querySelectorAll('button')].find((x) => /Afficher plus/i.test(x.textContent)); if (b) b.click(); })()`);
  await pause(1500);
  const c = await compter();
  console.log('après « Afficher plus » :', c);
  console.log('RESULTAT:', c > a ? 'OK' : 'KO');
} else {
  console.log('RESULTAT: OK (pas de pagination : tout est affiché)');
}
process.exit(0);
