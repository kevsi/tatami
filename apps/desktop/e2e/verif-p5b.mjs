/** Vérif P5 corrigée : deux clics rapides → un seul .toast inséré. */
import { connecter, pause, reinitialiser, allerAOnglet, jusqua } from './client.mjs';

const session = await connecter();
const { evaluer } = session;

await reinitialiser(session);
await allerAOnglet(evaluer, 'Téléchargements');
await jusqua(evaluer, `document.querySelectorAll('.dl-card').length > 0`, { delai: 60000, quoi: 'les cartes' });
await pause(1500);

await evaluer(`(() => {
  const b = [...document.querySelectorAll('button')].find((x) => /Supprimer le chapitre lu/i.test(x.textContent));
  if (b) { b.click(); b.click(); }
})()`);
await pause(600);
const r = await evaluer(`(() => {
  const leaf = [...document.querySelectorAll('.toast')].map((e) => e.innerText.replace(/\\s+/g, ' ').trim());
  return { leaf, count: leaf.length, doublons: leaf.length - new Set(leaf).size };
})()`);
console.log(JSON.stringify(r, null, 1));
console.log(r.count === 1 && r.doublons === 0 ? 'RESULTAT: OK' : 'RESULTAT: KO');
process.exit(0);
