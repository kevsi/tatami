/**
 * Pilote — téléchargement : seconde tentative, SANS rechargement, observation
 * longue (toasts, erreur affichée, progression). Vise à distinguer :
 *   - le clic n'atteint pas le gestionnaire ;
 *   - download_chapter échoue (message affiché) ;
 *   - download_chapter tourne mais n'écrit rien.
 */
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

let titre = null;
for (let i = 0; i < 3; i++) {
  await evaluer(`(() => { const m = document.querySelector('.manga .manga-open'); if (m) m.click(); })()`);
  await pause(2500);
  const t = await evaluer(`(document.querySelector('h1') || {}).textContent || ''`);
  if (t && t !== 'Catalogues' && t !== 'LELMANGA') { titre = t; break; }
}
await jusqua(evaluer, `document.querySelectorAll('.chapter-cell:not(.squelette-ligne)').length > 0`, { delai: 90000, quoi: 'les chapitres' });
console.log('fiche :', titre);

// Clic sur ↓ du premier chapitre + vérification immédiate de l'appel
const avant = Date.now();
await evaluer(`(() => {
  const cells = [...document.querySelectorAll('.chapter-cell:not(.squelette-ligne)')];
  const dl = cells[0] && [...cells[0].querySelectorAll('button')].find((b) => /télécharger|↓/i.test((b.getAttribute('aria-label') || '') + b.textContent));
  if (dl) dl.click();
})()`);

const debut = Date.now();
let bientot = 0;
while (Date.now() - debut < 90000) {
  await pause(3000);
  bientot += 3;
  const s = await evaluer(`({
    toasts: [...document.querySelectorAll('[role=status], .toast')].map((e) => e.innerText.replace(/\\s+/g, ' ').trim()),
    err: (document.querySelector('.error') || {}).textContent || null,
    dlButtons: [...document.querySelectorAll('.chapter-cell button')].slice(0, 3).map((b) => b.textContent.trim()),
    disabled: !!document.querySelector('.chapter-cell button[disabled]'),
  })`);
  const elapsed = Math.round((Date.now() - debut) / 1000);
  console.log(`+${elapsed}s :`, JSON.stringify(s).slice(0, 300));
  if (s.err) break;
}
console.log('--- fichier après l\'essai (rechargement depuis l\'extérieur pour constater la taille) ---');
process.exit(0);
