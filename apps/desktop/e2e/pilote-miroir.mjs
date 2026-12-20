/**
 * Pilote — niveau mise à jour de l'application, section « Mises à jour »
 * (clic réel, résultat affiché) + dialogue « Vider la liste » (ouvert puis
 * annulé : ne vide rien).
 */
import { connecter, pause, reinitialiser, allerAOnglet, jusqua } from './client.mjs';

const session = await connecter();
const { evaluer, envoyer } = session;
const resultats = [];
const noter = (nom, detail, ok) => {
  resultats.push({ nom, verdict: ok ? 'OK' : 'KO', detail });
  console.log(`${ok ? 'OK  ' : 'KO  '} ${nom} | ${JSON.stringify(detail).slice(0, 500)}`);
};
const maj = () => evaluer(`(() => {
  const s = [...document.querySelectorAll('section')].find((x) => /Mises à jour/i.test(x.innerText));
  if (!s) return null;
  return { texte: s.innerText.replace(/\\n/g, ' | '), maj: localStorage.getItem('tatami.updater.dernier'), auto: localStorage.getItem('tatami.updater.auto') };
})()`);
const touche = async (key, code, keyCode) => {
  await envoyer('Input.dispatchKeyEvent', { type: 'keyDown', key, code, windowsVirtualKeyCode: keyCode });
  await envoyer('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: keyCode });
};

await reinitialiser(session);
await allerAOnglet(evaluer, 'Paramètres');
await jusqua(evaluer, `document.querySelectorAll('section').length > 5`, { delai: 60000, quoi: 'les réglages' });
await pause(2500);

console.log('avant :', JSON.stringify(await maj()));
await evaluer(`(() => {
  const b = [...document.querySelectorAll('button')].find((x) => /Rechercher des mises à jour/i.test(x.textContent));
  if (b) b.click();
})()`);
for (const t of [1000, 3000, 6000, 10000]) {
  await pause(t === 1000 ? 1000 : 2000);
  const s = await maj();
  console.log(`+${t} ms :`, JSON.stringify(s));
}

// Dialogue « Vider la liste » (annulé)
await allerAOnglet(evaluer, 'Téléchargements');
await jusqua(evaluer, `document.querySelectorAll('.dl-card').length > 0`, { delai: 60000, quoi: 'les cartes' });
await pause(1200);
await evaluer(`(() => {
  const b = [...document.querySelectorAll('button')].find((x) => x.textContent.trim() === 'Vider la liste');
  if (b) b.click();
})()`);
await pause(1500);
const dlg = await evaluer(`(() => {
  const d = document.querySelector('dialog[open]');
  return d ? { texte: d.innerText.replace(/\\n/g, ' | ') , boutons: [...d.querySelectorAll('button')].map((b) => b.textContent.trim()) } : null;
})()`);
noter('dialogue « Vider la liste » ouvert', dlg, !!dlg);
const annule = await evaluer(`(() => {
  const d = document.querySelector('dialog[open]');
  if (!d) return 'pas de dialogue';
  const b = [...d.querySelectorAll('button')].find((x) => /Annuler|Fermer/i.test(x.textContent));
  if (!b) return 'bouton introuvable';
  b.click();
  return 'annulé';
})()`);
await pause(900);
const nb = await evaluer(`document.querySelectorAll('.dl-card').length`);
noter(`annulation (${annule})`, { cartes: nb, dialogue: !!document.querySelector('dialog[open]') }, annule === 'annulé' && !document.querySelector('dialog[open]') && nb === 82);

console.log('\n=== RESUME ===');
for (const x of resultats) console.log(`${x.verdict}\t${x.nom}`);
process.exit(0);
