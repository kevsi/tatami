/** Prépare un lecteur en ligne ouvert (LELMANGA, fiche 0, chapitre 1). */
import { connecter, pause, reinitialiser, ouvrirCatalogue, choisirLangue, ouvrirSource, ouvrirFiche, jusqua } from './client.mjs';

const session = await connecter();
const { evaluer } = session;
await pause(600);
await reinitialiser(session);
await ouvrirCatalogue(session);
// `.lang-tile` existe avant son texte : attendre que la tuile FR soit peuplée.
await jusqua(evaluer, `[...document.querySelectorAll('.lang-tile')].some((x) => /^FR\\b/.test(x.innerText.trim()))`, {
  delai: 60000,
  quoi: 'la tuile FR peuplée',
});
await choisirLangue(session, 'FR');
if (!(await ouvrirSource(session, 'LELMANGA'))) throw new Error('source LELMANGA absente');
const entete = await (async () => {
  // Un clic juste après l'arrivée de la grille peut être avalé (hydratation) :
  // on clique, on vérifie que la fiche a changé d'écran, sinon on recommence.
  for (let i = 0; i < 6; i++) {
    await evaluer(`(() => {
      const m = [...document.querySelectorAll('.manga .manga-open')][0];
      if (m) m.click();
    })()`);
    await pause(2500);
    const ouvert = await evaluer(`(() => {
      const h = (document.querySelector('h1') || {}).textContent || '';
      return h && h !== 'LELMANGA' && h !== 'Catalogues';
    })()`);
    if (ouvert) break;
  }
  await jusqua(evaluer, `document.querySelectorAll('.chapter-cell:not(.squelette-ligne)').length > 0`, {
    delai: 90000,
    quoi: 'les vrais chapitres de la fiche',
  });
  return evaluer(`(document.querySelector('.page-head')||{}).innerText || ''`);
})();
console.log('fiche:', entete.split('\n').slice(0, 3).join(' | '));
const clic = await evaluer(`(() => {
  const b = [...document.querySelectorAll('.chapter-open')][0];
  if (!b) return false;
  b.click();
  return true;
})()`);
if (!clic) throw new Error('pas de bouton .chapter-open');
await jusqua(evaluer, `!!document.querySelector('.reader-bar')`, { delai: 90000, quoi: 'le lecteur' });
await jusqua(evaluer, `[...document.querySelectorAll('img[data-index]')].filter((i) => i.complete && i.naturalWidth > 0).length > 0`, {
  delai: 90000,
  quoi: 'la première page décodée',
});
await pause(1200);
console.log('lecteur prêt:', await evaluer(`(document.querySelector('.reader-title')||{}).textContent`));
process.exit(0);
