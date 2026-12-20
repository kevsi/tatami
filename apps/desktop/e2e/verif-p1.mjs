/** Vérif P1 : fermer le lecteur DEPUIS l'accueil recharge le shelf — réouverture exacte. */
import { connecter, pause, jusqua } from './client.mjs';

const session = await connecter();
const { evaluer } = session;
const db = () =>
  evaluer(`(async () => {
    const r = await window.__TAURI_INTERNALS__.invoke('list_recent', { limit: 3 });
    return (r.items ?? r)[0];
  })()`);
const carte = () =>
  evaluer(`(document.querySelector('.dl-card') || {}).innerText?.replace(/\\n/g, ' | ')`);
const page = () => evaluer(`(document.querySelector('.reader-progress')||{}).getAttribute?.('aria-valuenow')`);

await evaluer(`location.reload()`);
await pause(5000);
await jusqua(evaluer, `document.querySelectorAll('.dl-card').length > 0`, { delai: 30000, quoi: 'les cartes' });
await pause(1000);

console.log('1. carte avant  :', JSON.stringify(await carte()));
console.log('   base avant   :', JSON.stringify((await db())?.page_index));

// Reprendre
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
console.log('2. page ouverte :', await page());

// Aller page 9
await evaluer(`(() => { const t = [...document.querySelectorAll('.rail-tuile')].find((x) => x.getAttribute('aria-label') === 'Aller à la page 9'); if (t) t.click(); })()`);
await pause(2000);
console.log('3. page posée   :', await page(), '| base', JSON.stringify((await db())?.page_index));

// Fermer
await evaluer(`(() => { const b = document.querySelector('.reader-bar .btn-ghost'); if (b) b.click(); })()`);
await pause(2500);
console.log('4. carte après fermeture (sans reload) :', JSON.stringify(await carte()));
console.log('   base après fermeture                :', JSON.stringify((await db())?.page_index));

// Reprendre
await evaluer(`(() => {
  const c = document.querySelector('.dl-card');
  const b = [...c.querySelectorAll('button')].find((x) => /Reprendre/.test(x.innerText));
  if (b) b.click();
})()`);
await jusqua(evaluer, `!!document.querySelector('.reader-bar')`, { delai: 90000, quoi: 'le lecteur rouvert' });
await pause(2500);
console.log('5. page rouverte :', await page(), '(attendu 9)');
console.log('   base finale   :', JSON.stringify((await db())?.page_index), '(attendu 8)');
process.exit(0);
