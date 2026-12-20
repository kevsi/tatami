/** Vérifie que ↓ défile la bande (`.webtoon`) sans changer de page, puis referme. */
import { connecter, pause, jusqua } from './client.mjs';

const session = await connecter();
const { evaluer, envoyer } = session;

const touche = async (key, code, keyCode) => {
  await envoyer('Input.dispatchKeyEvent', { type: 'keyDown', key, code, windowsVirtualKeyCode: keyCode });
  await envoyer('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: keyCode });
};

if (!(await evaluer(`!!document.querySelector('.reader-bar')`))) {
  await evaluer(`(() => { const b = document.querySelector('.chapter-open'); if (b) b.click(); })()`);
  await jusqua(evaluer, `!!document.querySelector('.reader-bar')`, { delai: 90000, quoi: 'le lecteur' });
  await jusqua(evaluer, `[...document.querySelectorAll('img[data-index]')].some((i) => i.complete && i.naturalWidth > 0)`, {
    delai: 90000,
    quoi: 'la première page décodée',
  });
  await pause(1000);
}

const lire = () => evaluer(`(() => {
  const w = document.querySelector('.webtoon');
  return {
    scrollTop: w ? Math.round(w.scrollTop) : null,
    scrollHeight: w ? w.scrollHeight : null,
    clientHeight: w ? w.clientHeight : null,
    page: Number((document.querySelector('.reader-progress')||{}).getAttribute?.('aria-valuenow')),
  };
})()`);

const avant = await lire();
for (let i = 0; i < 3; i++) {
  await touche('ArrowDown', 'ArrowDown', 40);
  await pause(400);
}
await pause(700);
const apres = await lire();
console.log(JSON.stringify({ avant, apres, verdict: apres.scrollTop > avant.scrollTop && apres.page === avant.page ? 'OK' : 'KO' }, null, 2));

// remonter par ↑ et vérifier le retour
for (let i = 0; i < 5; i++) {
  await touche('ArrowUp', 'ArrowUp', 38);
  await pause(300);
}
await pause(600);
console.log('apres ↑ :', JSON.stringify(await lire()));
process.exit(0);
