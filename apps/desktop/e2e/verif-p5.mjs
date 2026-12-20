/** Vérif P5 : deux déclenchements (rapprochés) du même toast → un seul affiché. */
import { connecter, pause, reinitialiser, allerAOnglet, jusqua } from './client.mjs';

const session = await connecter();
const { evaluer } = session;

await reinitialiser(session);
await allerAOnglet(evaluer, 'Téléchargements');
await jusqua(evaluer, `document.querySelectorAll('.dl-card').length > 0`, { delai: 60000, quoi: 'les cartes' });
await pause(1500);

// Deux clics rapides sur le même bouton (2 appels prepareNettoyage → 2 setNotice)
const deuxClics = await evaluer(`(() => {
  const b = [...document.querySelectorAll('button')].find((x) => /Supprimer le chapitre lu/i.test(x.textContent));
  if (!b) return 'bouton absent';
  b.click();
  b.click();
  return '2 clics';
})()`);
await pause(400);

const toasts = await evaluer(`[...document.querySelectorAll('[role=status], .toast')].map((e) => e.innerText.replace(/\\s+/g, ' ').trim())`);
console.log('deux clics :', deuxClics);
console.log('toasts :', JSON.stringify(toasts, null, 1));

const doublons = await evaluer(`(() => {
  const parTexte = new Map();
  for (const e of document.querySelectorAll('[role=status], .toast')) {
    const t = e.innerText.replace(/\\s+/g, ' ').trim();
    parTexte.set(t, (parTexte.get(t) ?? 0) + 1);
  }
  return [...parTexte.entries()].filter(([, n]) => n > 1);
})()`);
console.log('doublons :', JSON.stringify(doublons));
console.log(doublons.length === 0 ? 'RESULTAT: OK' : 'RESULTAT: KO');
process.exit(0);
