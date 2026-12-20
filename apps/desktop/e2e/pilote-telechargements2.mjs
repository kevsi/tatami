/**
 * Pilote — Téléchargements, 2e passe :
 *  a) saut de page par le champ `#reader-page` (lecteur hors ligne) ;
 *  b) règle de suppression : un chapitre lu jusqu'à la dernière page ouvre le
 *     dialogue (nommé), un chapitre non terminé affiche un refus explicite.
 * Aucune suppression : les dialogues sont ouverts puis annulés.
 */
import { connecter, pause, reinitialiser, allerAOnglet, jusqua } from './client.mjs';

const session = await connecter();
const { evaluer, envoyer } = session;
const resultats = [];
const noter = (nom, detail, ok) => {
  resultats.push({ nom, verdict: ok ? 'OK' : 'KO', detail });
  console.log(`${ok ? 'OK  ' : 'KO  '} ${nom} | ${JSON.stringify(detail).slice(0, 380)}`);
};
const touche = async (key, code, keyCode) => {
  await envoyer('Input.dispatchKeyEvent', { type: 'keyDown', key, code, windowsVirtualKeyCode: keyCode });
  await envoyer('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: keyCode });
};
const retourTelechargements = async () => {
  await allerAOnglet(evaluer, 'Téléchargements');
  await jusqua(evaluer, `document.querySelectorAll('.dl-card').length > 0`, { delai: 60000, quoi: 'les cartes' });
  await pause(1000);
};

await reinitialiser(session);
await retourTelechargements();

// --- a) saut de page -------------------------------------------------------
await evaluer(`(() => {
  const c = document.querySelector('.dl-card');
  const b = [...c.querySelectorAll('button')].find((x) => x.textContent.trim() === 'Lire');
  if (b) b.click();
})()`);
await jusqua(evaluer, `!!document.querySelector('.reader-bar')`, { delai: 60000, quoi: 'le lecteur' });
await jusqua(evaluer, `[...document.querySelectorAll('img[data-index]')].some((i) => i.complete && i.naturalWidth > 0)`, {
  delai: 60000,
  quoi: 'une page décodée',
});
await pause(1200);

const avant = await evaluer(`({
  page: (document.querySelector('.reader-progress')||{}).getAttribute?.('aria-valuenow'),
  total: (document.querySelector('.reader-progress')||{}).getAttribute?.('aria-valuemax'),
  champ: !!document.querySelector('#reader-page'),
  valeurChamp: (document.querySelector('#reader-page')||{}).value,
})`);
noter('champ de saut de page présent', avant, avant.champ);

const cible = Number(avant.total);
const saisie = await evaluer(`(() => {
  const i = document.querySelector('#reader-page');
  if (!i) return 'absent';
  i.focus();
  const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
  set.call(i, ${JSON.stringify(String(cible))});
  i.dispatchEvent(new Event('input', { bubbles: true }));
  const f = i.closest('form');
  if (f) f.requestSubmit();
  return i.value;
})()`);
await pause(2000);
const apres = await evaluer(`({
  page: (document.querySelector('.reader-progress')||{}).getAttribute?.('aria-valuenow'),
  valeurChamp: (document.querySelector('#reader-page')||{}).value,
})`);
noter(`saut à la page ${cible} par le champ`, { saisie, avant: avant.page, apres }, apres.page === String(cible));

// --- b) position enregistrée = dernière page du chapitre ------------------
// On ferme : le lecteur hors ligne ramène à l'accueil (comportement mesuré).
await touche('Escape', 'Escape', 27);
await pause(1500);
await retourTelechargements();

// Refus explicite pour un webtoon dont aucun chapitre n'est terminé
const refus = await evaluer(`(async () => {
  const cartes = [...document.querySelectorAll('.dl-card')];
  // On prend la 2e carte : la 1re vient d'être lue jusqu'au bout.
  const c = cartes[1] || cartes[0];
  const b = [...c.querySelectorAll('button')].find((x) => /Supprimer le chapitre lu/i.test(x.textContent));
  const avant = [...document.querySelectorAll('[role=status], .toast')].length;
  if (b) b.click();
  await new Promise((r) => setTimeout(r, 1500));
  return {
    titre: c.innerText.split('\\n')[0],
    refus: [...document.querySelectorAll('[role=status], .toast')]
      .map((e) => e.innerText.replace(/\\s+/g, ' ').trim())
      .filter((x) => x && x.length > 3)
      .slice(-2),
    dialogue: !!document.querySelector('dialog[open]'),
    avant,
  };
})()`);
noter('refus quand aucun chapitre n\'est terminé', refus, refus.dialogue === false && refus.refus.length > 0);

// Ouverture du dialogue pour le webtoon lu jusqu'à la dernière page
const ouverture = await evaluer(`(async () => {
  const c = document.querySelector('.dl-card');
  const b = [...c.querySelectorAll('button')].find((x) => /Supprimer le chapitre lu/i.test(x.textContent));
  if (b) b.click();
  await new Promise((r) => setTimeout(r, 1800));
  const d = document.querySelector('dialog[open]');
  return {
    titre: c.innerText.split('\\n')[0],
    dialogue: d ? { texte: d.innerText.replace(/\\n/g, ' | '), boutons: [...d.querySelectorAll('button')].map((x) => x.textContent.trim()) } : null,
  };
})()`);
noter('dialogue quand le chapitre est terminé', ouverture, !!ouverture.dialogue);

// Annuler
const annule = await evaluer(`(() => {
  const d = document.querySelector('dialog[open]');
  if (!d) return 'pas de dialogue';
  const b = [...d.querySelectorAll('button')].find((x) => /Annuler/i.test(x.textContent));
  if (!b) return 'pas d’annulation';
  b.click();
  return 'annulé';
})()`);
await pause(900);
const restant = await evaluer(`document.querySelectorAll('.dl-card').length`);
noter(`annulation (${annule})`, { restant }, annule === 'annulé' && restant === 82);

console.log('\n=== RESUME ===');
for (const x of resultats) console.log(`${x.verdict}\t${x.nom}`);
process.exit(0);
