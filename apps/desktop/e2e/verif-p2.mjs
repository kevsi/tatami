/** Vérif P2 : Échap depuis le lecteur hors ligne ramène à Téléchargements. */
import { connecter, pause, reinitialiser, allerAOnglet, jusqua } from './client.mjs';

const session = await connecter();
const { evaluer, envoyer } = session;
const touche = async (key, code, keyCode) => {
  await envoyer('Input.dispatchKeyEvent', { type: 'keyDown', key, code, windowsVirtualKeyCode: keyCode });
  await envoyer('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: keyCode });
};

await reinitialiser(session);
await allerAOnglet(evaluer, 'Téléchargements');
await jusqua(evaluer, `[...document.querySelectorAll('.dl-card')].some((c) => c.innerText.startsWith('Ichi The Witch'))`, {
  delai: 60000,
  quoi: 'la carte Ichi The Witch',
});
await pause(1500);
const avant = await evaluer(`document.querySelectorAll('.dl-card').length`);
console.log('cartes Téléchargements :', avant);

await evaluer(`(() => {
  const c = [...document.querySelectorAll('.dl-card')].find((x) => x.innerText.startsWith('Ichi The Witch'));
  const b = c && [...c.querySelectorAll('button')].find((x) => x.textContent.trim() === 'Lire');
  if (b) b.click();
})()`);
await jusqua(evaluer, `!!document.querySelector('.reader-bar')`, { delai: 60000, quoi: 'le lecteur hors ligne' });
await jusqua(evaluer, `[...document.querySelectorAll('img[data-index]')].some((i) => i.complete && i.naturalWidth > 0)`, {
  delai: 60000,
  quoi: 'une page décodée',
});
await pause(1200);
console.log('lecteur ouvert, page :', await evaluer(`(document.querySelector('.reader-progress')||{}).getAttribute?.('aria-valuenow')`));

await touche('Escape', 'Escape', 27);
await pause(1500);
const retour = await evaluer(`({ h1: document.querySelector('h1')?.textContent,
  onglet: document.querySelector('[role=tab][aria-selected=true]')?.textContent,
  cartes: document.querySelectorAll('.dl-card').length,
  ichi: (() => { const c=[...document.querySelectorAll('.dl-card')].find(x=>x.innerText.startsWith('Ichi The Witch')); return c?c.innerText.split('\\n').slice(0,2).join(' | '):null; })(),
})`);
console.log('retour :', JSON.stringify(retour, null, 1));
process.exit(0);
