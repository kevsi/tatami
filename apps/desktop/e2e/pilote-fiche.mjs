/**
 * Pilote — depuis les résultats de recherche : ouvrir une fiche, vérifier les
 * chapitres, revenir, puis mesurer le favori (ajout/retrait, réversible).
 */
import { connecter, pause, jusqua, reinitialiser, ouvrirCatalogue } from './client.mjs';

const session = await connecter();
const { evaluer } = session;
const resultats = [];
const noter = (nom, detail, ok) => {
  resultats.push({ nom, verdict: ok ? 'OK' : 'KO', detail });
  console.log(`${ok ? 'OK  ' : 'KO  '} ${nom} | ${JSON.stringify(detail).slice(0, 300)}`);
};

// Rouvrir une recherche depuis un état propre
await reinitialiser(session);
await ouvrirCatalogue(session);
await jusqua(evaluer, `[...document.querySelectorAll('.lang-tile')].some((x) => /^FR\\b/.test(x.innerText.trim()))`, { delai: 60000, quoi: 'tuile FR' });
await evaluer(`(() => {
  const i = document.querySelector('#recherche-globale-champ');
  const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
  set.call(i, 'one piece');
  i.dispatchEvent(new Event('input', { bubbles: true }));
})()`);
await pause(400);
await evaluer(`(() => { const b = [...document.querySelectorAll('.recherche-globale button')].find((x) => /Rechercher/i.test(x.textContent)); if (b) b.click(); })()`);
const eu = await jusqua(evaluer, `document.querySelectorAll('.manga').length > 0`, { delai: 180000, quoi: 'les résultats' })
  .then(() => true)
  .catch(() => false);
const n = await evaluer(`document.querySelectorAll('.manga').length`);
noter('résultats de recherche', { cartes: n }, eu && n > 0);
const resume = await evaluer(`[...document.querySelectorAll('.note')].map((e) => e.innerText.replace(/\\s+/g,' ').trim()).slice(0, 2)`);
console.log('résumé :', JSON.stringify(resume));

// Ouvrir la fiche du premier résultat (retry : clic avalé pendant l'hydratation)
const cible = await evaluer(`(document.querySelector('.manga .label')||{}).textContent`);
let fiche = null;
for (let i = 0; i < 4; i++) {
  await evaluer(`(() => { const m = document.querySelector('.manga .manga-open'); if (m) m.click(); })()`);
  await pause(2500);
  const t = await evaluer(`(document.querySelector('h1')||{}).textContent`);
  if (t && t !== 'Catalogues') { fiche = t; break; }
}
noter(`ouverture d'une fiche depuis la recherche (${cible})`, { fiche }, !!fiche);

// Chapitres de la fiche (peut échouer : certaines sources répondent 200 puis 504)
const chap = await jusqua(evaluer, `document.querySelectorAll('.chapter-cell:not(.squelette-ligne)').length > 0`, {
  delai: 60000,
  quoi: 'les chapitres',
}).then(() => true).catch(() => false);
const nbChap = await evaluer(`document.querySelectorAll('.chapter-cell:not(.squelette-ligne)').length`);
noter('chapitres de la fiche de recherche', { chapitres: nbChap }, chap && nbChap > 0);

// Favori : ajouter puis retirer (état restauré)
if (fiche) {
  const avant = await evaluer(`(document.querySelector('.fav-toggle')||{}).getAttribute?.('aria-pressed')`);
  await evaluer(`(() => { const b = document.querySelector('.fav-toggle'); if (b) b.click(); })()`);
  await pause(1500);
  const apres = await evaluer(`(document.querySelector('.fav-toggle')||{}).getAttribute?.('aria-pressed')`);
  noter('favori : ajout', { avant, apres }, avant !== apres);
  await evaluer(`(() => { const b = document.querySelector('.fav-toggle'); if (b) b.click(); })()`);
  await pause(1500);
  const retour = await evaluer(`(document.querySelector('.fav-toggle')||{}).getAttribute?.('aria-pressed')`);
  noter('favori : retrait (état restauré)', { apres, retour }, retour === avant);
}

console.log('\n=== RESUME ===');
for (const x of resultats) console.log(`${x.verdict}\t${x.nom}`);
process.exit(0);
