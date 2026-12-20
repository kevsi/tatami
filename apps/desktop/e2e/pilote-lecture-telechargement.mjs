/** Vérification hors ligne du téléchargement : « Ichi The Witch » nouvellement téléchargé. */
import { connecter, pause, allerAOnglet, jusqua } from './client.mjs';

const session = await connecter();
const { evaluer } = session;

await allerAOnglet(evaluer, 'Téléchargements');
await jusqua(evaluer, `[...document.querySelectorAll('.dl-card')].some((c) => c.innerText.startsWith('Ichi The Witch'))`, {
  delai: 60000,
  quoi: 'la carte Ichi The Witch',
});
await pause(1500);

await evaluer(`(() => {
  const c = [...document.querySelectorAll('.dl-card')].find((x) => x.innerText.startsWith('Ichi The Witch'));
  const b = c && [...c.querySelectorAll('button')].find((x) => x.textContent.trim() === 'Lire');
  if (b) b.click();
})()`);
const ouvert = await jusqua(evaluer, `!!document.querySelector('.reader-bar')`, { delai: 60000, quoi: 'le lecteur' })
  .then(() => true)
  .catch(() => false);
if (!ouvert) {
  console.log('RESULTAT: KO (lecteur hors ligne ne s’ouvre pas)');
  process.exit(1);
}
await jusqua(evaluer, `[...document.querySelectorAll('img[data-index]')].some((i) => i.complete && i.naturalWidth > 0)`, {
  delai: 60000,
  quoi: 'la première page décodée',
});
await pause(1200);
const etat = await evaluer(`({
  titre: (document.querySelector('.reader-title') || {}).textContent,
  page: (document.querySelector('.reader-progress') || {}).getAttribute?.('aria-valuenow'),
  total: (document.querySelector('.reader-progress') || {}).getAttribute?.('aria-valuemax'),
  decodees: [...document.querySelectorAll('img[data-index]')].filter((i) => i.complete && i.naturalWidth > 0).length,
  scheme: (document.querySelector('img[data-index]') || {}).getAttribute?.('src')?.split(':')[0],
})`);
console.log('lecture hors ligne :', JSON.stringify(etat, null, 1));
console.log(etat.decodees > 0 && etat.total === '50' ? 'RESULTAT: OK' : 'RESULTAT: KO');
process.exit(0);
