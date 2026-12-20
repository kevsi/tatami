/**
 * Pilote — téléchargement réel d'UN chapitre (« Chapitre 1 » d'« Ichi The Witch »).
 * N'écrit que ce chapitre dans le dossier de téléchargements.
 * Attend la fin de la tâche (avec un plafond large), puis vérifie l'entrée.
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
for (let i = 0; i < 5; i++) {
  await evaluer(`(() => { const m = document.querySelector('.manga .manga-open'); if (m) m.click(); })()`);
  await pause(2500);
  const t = await evaluer(`(document.querySelector('h1') || {}).textContent || ''`);
  if (t && t !== 'Catalogues' && t !== 'LELMANGA') { titre = t; break; }
}
if (!titre) throw new Error('fiche absente');
console.log('fiche :', titre);
await jusqua(evaluer, `document.querySelectorAll('.chapter-cell:not(.squelette-ligne)').length > 0`, { delai: 90000, quoi: 'les chapitres' });

// Bouton de téléchargement du premier chapitre (↓)
const clique = await evaluer(`(() => {
  const cells = [...document.querySelectorAll('.chapter-cell:not(.squelette-ligne)')];
  const first = cells[0];
  if (!first) return 'aucune cellule';
  const dl = [...first.querySelectorAll('button')].find((b) => b.textContent.trim() === '↓' || /télécharger/i.test(b.getAttribute('aria-label') || ''));
  if (!dl) return 'bouton ↓ introuvable: ' + [...first.querySelectorAll('button')].map((b) => b.textContent.trim()).join(',');
  dl.click();
  return { cellule: first.innerText.replace(/\\s+/g, ' ').slice(0, 80) };
})()`);
console.log('clic ↓ :', JSON.stringify(clique));
await pause(2000);

// État initial de la file d'attente (toasts + panneau)
const file = () => evaluer(`(() => ({
  toasts: [...document.querySelectorAll('[role=status], .toast')].map((e) => e.innerText.replace(/\\s+/g, ' ').trim()).slice(0, 3),
  telechargementEnCours: (document.querySelector('.panel.resume') || {}).innerText?.replace(/\\n/g, ' | ').slice(0, 200) || null,
}))()`);
console.log('état après clic :', JSON.stringify(await file()));

// Aller à Téléchargements pour suivre la progression
await jusqua(evaluer, `document.querySelectorAll('nav button, nav [role=tab]').length > 0`, { delai: 10000, quoi: 'la barre de navigation' });
await evaluer(`(() => { const b = [...document.querySelectorAll('nav button, nav [role=tab]')].find((x) => /Téléchargements/i.test(x.textContent)); if (b) b.click(); })()`);
await pause(2500);

const suivi = [];
for (let i = 0; i < 40; i++) {
  const s = await evaluer(`(() => {
    const dl = [...document.querySelectorAll('.dl-card')].find((c) => c.innerText.startsWith(${JSON.stringify(titre)}));
    const file2 = document.querySelector('.panel.resume, .dl-queue, [class*=queue]');
    const progression = [...document.querySelectorAll('.progress, progress')].map((e) => e.getAttribute('aria-valuenow'));
    return {
      carte: dl ? dl.innerText.replace(/\\n/g, ' | ').slice(0, 220) : null,
      queue: file2 ? file2.innerText.replace(/\\n/g, ' | ').slice(0, 240) : null,
      progression,
    };
  })()`);
  suivi.push(s);
  const texte = JSON.stringify(s);
  console.log('t=' + i * 5 + 's :', texte.slice(0, 240));
  const termine = s.carte && /TERMINÉ|Terminé/.test(s.carte);
  if (termine) break;
  await pause(5000);
}
process.exit(0);
