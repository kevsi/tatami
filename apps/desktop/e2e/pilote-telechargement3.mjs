/**
 * Pilote — téléchargement réel d'UN chapitre, avec attente longue et SANS
 * rechargement. Fin détectée par : fichier .cbz présent et non vide sur le disque
 * (le toast « Téléchargé : … » est lu en plus).
 */
import { connecter, pause, reinitialiser, ouvrirCatalogue, choisirLangue, ouvrirSource, jusqua } from './client.mjs';
import { statSync, readdirSync } from 'node:fs';

const DEST = 'C:\\Users\\alexanders\\Documents\\Tatami\\LELMANGA\\Ichi The Witch';
const session = await connecter();
const { evaluer } = session;

const existe = () => {
  try {
    const direct = directSync(`${DEST}\\Chapitre 1.cbz`);
    return direct;
  } catch {
    return 0;
  }
};
const directSync = (p) => {
  const s = statSync(p);
  return s.isFile() && s.size > 0 ? s.size : 0;
};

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
console.log('fiche :', titre);
await jusqua(evaluer, `document.querySelectorAll('.chapter-cell:not(.squelette-ligne)').length > 0`, { delai: 90000, quoi: 'les chapitres' });

// Dest. initiale
console.log('taille initiale sur disque :', existe());

const av = await evaluer(`(() => {
  const cells = [...document.querySelectorAll('.chapter-cell:not(.squelette-ligne)')];
  const dl = cells[0] && [...cells[0].querySelectorAll('button')].find((b) => (b.getAttribute('aria-label') || b.textContent).includes('↓') || /télécharger/i.test((b.getAttribute('aria-label') || '') + b.textContent));
  if (!dl) return 'absent';
  dl.click();
  return 'cliqué';
})()`);
console.log('clic ↓ :', av);

const debut = Date.now();
let dernierToast = '';
while (Date.now() - debut < 480000) {
  await pause(4000);
  const taille = existe();
  const s = await evaluer(`[...document.querySelectorAll('[role=status], .toast')].map((e) => e.innerText.replace(/\\s+/g, ' ').trim()).slice(-2)`);
  const toasts = s.join(' || ');
  if (toasts !== dernierToast) {
    console.log(`t=${Math.round((Date.now() - debut) / 1000)}s toasts:`, toasts.slice(0, 180));
    dernierToast = toasts;
  }
  if (taille > 0) {
    console.log(`t=${Math.round((Date.now() - debut) / 1000)}s — FICHIER PRÉSENT, ${taille} octets`);
    break;
  }
}

const final = existe();
console.log('taille finale :', final, 'octets');
const surDisque = (() => {
  try { return readdirSync(DEST); } catch { return []; }
})();
console.log('dossier DEST :', JSON.stringify(surDisque));
const fin = await evaluer(`({
  toasts: [...document.querySelectorAll('[role=status], .toast')].map((e) => e.innerText.replace(/\\s+/g, ' ').trim()).slice(-3),
  err: (document.querySelector('.error') || {}).textContent || null,
})`);
console.log('état final :', JSON.stringify(fin).slice(0, 300));
process.exit(0);
