/** Vider la liste : dialogue ouvert puis **annulé** ; 82 cartes doivent rester. */
import { connecter, pause, allerAOnglet, jusqua } from './client.mjs';

const session = await connecter();
const { evaluer } = session;

await allerAOnglet(evaluer, 'Téléchargements');
await jusqua(evaluer, `document.querySelectorAll('.dl-card').length > 0`, { delai: 60000, quoi: 'les cartes' });
await pause(1500);
const avant = await evaluer(`document.querySelectorAll('.dl-card').length`);
console.log('cartes avant :', avant);

await evaluer(`(() => {
  const b = [...document.querySelectorAll('button')].find((x) => x.textContent.trim() === 'Vider la liste');
  if (b) b.click();
})()`);
await pause(1500);
const dlg = await evaluer(`(() => {
  const d = document.querySelector('dialog[open]');
  return d ? { texte: d.innerText.replace(/\\n/g, ' | '), boutons: [...d.querySelectorAll('button')].map((b) => b.textContent.trim()) } : null;
})()`);
console.log('dialogue :', JSON.stringify(dlg));

const annule = await evaluer(`(() => {
  const d = document.querySelector('dialog[open]');
  if (!d) return 'pas de dialogue';
  const b = [...d.querySelectorAll('button')].find((x) => x.textContent.trim() === 'Annuler');
  if (!b) return 'bouton Annuler introuvable';
  b.click();
  return 'annulé';
})()`);
await pause(1000);
const etat = await evaluer(`({ cartes: document.querySelectorAll('.dl-card').length, dialogue: !!document.querySelector('dialog[open]') })`);
console.log('après :', JSON.stringify(etat), '| attendu 82 cartes, dialogue fermé');
console.log(annule === 'annulé' && etat.cartes === avant && !etat.dialogue ? 'RESULTAT: OK' : 'RESULTAT: KO');
process.exit(0);
