/**
 * Reproduction ciblée : la carte « Continuer la lecture » de l'accueil est-elle
 * rafraîchie après la fermeture du lecteur **sans changer d'onglet** ?
 *
 * Aucune action intermédiaire : on lit la carte, on ouvre par « Reprendre », on
 * pose une page, on ferme, et on relit la carte immédiatement puis 3 s après.
 * La position en base est lue en même temps (elle est écrite par page tournée).
 */
import { connecter, pause, jusqua } from './client.mjs';

const session = await connecter();
const { evaluer } = session;

const db = () =>
  evaluer(`(async () => {
    const r = await window.__TAURI_INTERNALS__.invoke('list_recent', { limit: 3 });
    const e = (r.items ?? r)[0];
    return { page_index: e.page_index, read_at: e.read_at };
  })()`);
const carte = () => evaluer(`(document.querySelector('.dl-card') || {}).innerText?.replace(/\\n/g, ' | ')`);
const page = () => evaluer(`(document.querySelector('.reader-progress')||{}).getAttribute?.('aria-valuenow')`);

await evaluer(`location.reload()`);
await pause(5000);
await jusqua(evaluer, `document.querySelectorAll('.dl-card').length > 0`, { delai: 30000, quoi: 'les cartes' });
await pause(1200);

console.log('1. carte avant   :', JSON.stringify(await carte()));
console.log('   base avant    :', JSON.stringify(await db()));

await evaluer(`(() => {
  const c = document.querySelector('.dl-card');
  const b = [...c.querySelectorAll('button')].find((x) => /Reprendre/.test(x.innerText));
  if (b) b.click();
})()`);
await jusqua(evaluer, `!!document.querySelector('.reader-bar')`, { delai: 90000, quoi: 'le lecteur' });
await jusqua(evaluer, `[...document.querySelectorAll('img[data-index]')].some((i) => i.complete && i.naturalWidth > 0)`, {
  delai: 60000,
  quoi: 'une page décodée',
});
await pause(1200);
console.log('2. page ouverte  :', await page());

// Poser la page 9 par le rail
const clique = await evaluer(`(() => {
  const t = [...document.querySelectorAll('.rail-tuile')].find((x) => x.getAttribute('aria-label') === 'Aller à la page 9');
  if (!t) return 'absent';
  t.click();
  return 'ok';
})()`);
await pause(2000);
console.log('3. page posée    :', clique, '->', await page(), '| base', JSON.stringify(await db()));

// Fermer par « ← Chapitres »
await evaluer(`(() => { const b = document.querySelector('.reader-bar .btn-ghost'); if (b) b.click(); })()`);
await pause(1200);
console.log('4. carte +1,2 s  :', JSON.stringify(await carte()));
console.log('   base +1,2 s   :', JSON.stringify(await db()));
await pause(3000);
console.log('5. carte +4,2 s  :', JSON.stringify(await carte()));

// Rouvrir par « Reprendre » et regarder où on atterrit
await evaluer(`(() => {
  const c = document.querySelector('.dl-card');
  const b = [...c.querySelectorAll('button')].find((x) => /Reprendre/.test(x.innerText));
  if (b) b.click();
})()`);
await jusqua(evaluer, `!!document.querySelector('.reader-bar')`, { delai: 90000, quoi: 'le lecteur rouvert' });
await pause(2500);
console.log('6. page rouverte :', await page(), '(attendu 9)');
console.log('   base après    :', JSON.stringify(await db()));
process.exit(0);
