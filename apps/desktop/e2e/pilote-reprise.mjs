/**
 * Pilote — reprise de lecture : avancer à la page 6, fermer, rouvrir par
 * « Reprendre » et vérifier que la position est conservée (et réappliquée).
 */
import { connecter, pause, jusqua, reinitialiser, allerAOnglet } from './client.mjs';

const session = await connecter();
const { evaluer } = session;
const resultats = [];
const noter = (nom, detail, ok) => {
  resultats.push({ nom, verdict: ok ? 'OK' : 'KO', detail });
  console.log(`${ok ? 'OK  ' : 'KO  '} ${nom} | ${JSON.stringify(detail)}`);
};
const lirePos = () => evaluer(`({
  page: Number((document.querySelector('.reader-progress')||{}).getAttribute?.('aria-valuenow')),
  titre: (document.querySelector('.reader-title')||{}).textContent,
})`);

await reinitialiser(session);
await allerAOnglet(evaluer, 'Accueil');
await jusqua(evaluer, `document.querySelectorAll('.dl-card').length > 0`, { delai: 30000, quoi: 'les cartes récentes' });
await pause(800);

// Ouvrir la première reprise
await evaluer(`(() => {
  const b = [...document.querySelectorAll('button')].find((x) => /Reprendre|Continuer/i.test(x.textContent));
  if (b) b.click();
})()`);
await jusqua(evaluer, `!!document.querySelector('.reader-bar')`, { delai: 90000, quoi: 'le lecteur' });
await jusqua(evaluer, `[...document.querySelectorAll('img[data-index]')].some((i) => i.complete && i.naturalWidth > 0)`, { delai: 60000, quoi: 'une page décodée' });
await pause(1000);
const dep = await lirePos();

// Aller à la page 6 par le rail (clic sur une tuile)
const clic = await evaluer(`(() => {
  const t = document.querySelectorAll('.rail-tuile');
  const cible = [...t].find((x) => x.getAttribute('aria-label') === 'Aller à la page 6');
  if (!cible) return 'absent';
  cible.click();
  return 'clique';
})()`);
await pause(1500);
const posee = await lirePos();
noter(`position posée (${clic})`, { depart: dep.page, posee: posee.page }, posee.page === 6);

// Fermer le lecteur (sauvegarde de la progression)
await evaluer(`(() => { const b = document.querySelector('.reader-bar .btn-ghost'); if (b) b.click(); })()`);
await pause(2000);

// Rouvrir par « Reprendre » depuis l'accueil
await allerAOnglet(evaluer, 'Accueil');
await jusqua(evaluer, `document.querySelectorAll('.dl-card').length > 0`, { delai: 30000, quoi: 'les cartes récentes' });
await pause(1200);
const libelle = await evaluer(`(() => {
  const b = [...document.querySelectorAll('button')].find((x) => /Reprendre/i.test(x.textContent));
  return b ? b.textContent.trim() : null;
})()`);
await evaluer(`(() => { const b = [...document.querySelectorAll('button')].find((x) => /Reprendre/i.test(x.textContent)); if (b) b.click(); })()`);
await jusqua(evaluer, `!!document.querySelector('.reader-bar')`, { delai: 90000, quoi: 'le lecteur rouvert' });
await jusqua(evaluer, `[...document.querySelectorAll('img[data-index]')].some((i) => i.complete && i.naturalWidth > 0)`, { delai: 60000, quoi: 'une page décodée' });
await pause(1200);
const reprise = await lirePos();
noter(`reprise après fermeture (« ${libelle} »)`, { attendu: 6, reprise }, reprise.page === 6);

// Échap pour fermer proprement
await evaluer(`window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`);
await pause(1000);
console.log('\n=== RESUME ===');
for (const x of resultats) console.log(`${x.verdict}\t${x.nom}`);
process.exit(0);
