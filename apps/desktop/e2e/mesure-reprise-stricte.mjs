/**
 * Mesure stricte de la reprise : pose la page 7, ferme, **recharge** (donc la
 * liste de l'accueil est relue depuis SQLite), puis lit la carte et l'écran
 * rouvert par « Reprendre ». Aucune action intermédiaire qui écrive la position.
 */
import { connecter, pause, jusqua } from './client.mjs';

const session = await connecter();
const { evaluer, envoyer } = session;
const db = () =>
  evaluer(`(async () => {
    const r = await window.__TAURI_INTERNALS__.invoke('list_recent', { limit: 3 });
    const e = (r.items ?? r)[0];
    return { titre: e.title, page_index: e.page_index, read_at: e.read_at };
  })()`);

// 1. Ouvrir le lecteur depuis l'accueil
if (await evaluer(`!!document.querySelector('.reader-bar')`)) {
  await evaluer(`(() => { const b = document.querySelector('.reader-bar .btn-ghost'); if (b) b.click(); })()`);
  await pause(1500);
}
await evaluer(`location.reload()`);
await pause(5000);
await jusqua(evaluer, `document.querySelectorAll('.dl-card').length > 0`, { delai: 30000, quoi: 'les cartes' });
const carteAvant = await evaluer(`(document.querySelector('.dl-card')||{}).innerText?.replace(/\\n/g, ' | ')`);
console.log('carte avant :', JSON.stringify(carteAvant));
console.log('db avant   :', JSON.stringify(await db()));

await evaluer(`(() => { const c = document.querySelector('.dl-card'); const b = [...c.querySelectorAll('button')].find((x) => /Reprendre/.test(x.innerText)); if (b) b.click(); })()`);
await jusqua(evaluer, `!!document.querySelector('.reader-bar')`, { delai: 90000, quoi: 'le lecteur' });
await jusqua(evaluer, `[...document.querySelectorAll('img[data-index]')].some((i) => i.complete && i.naturalWidth > 0)`, { delai: 60000, quoi: 'une page' });
await pause(1200);

// 2. Aller page 7 par le rail
const clic = await evaluer(`(() => { const t = [...document.querySelectorAll('.rail-tuile')].find((x) => x.getAttribute('aria-label') === 'Aller à la page 7'); if (!t) return 'absent'; t.click(); return 'ok'; })()`);
await pause(1800);
console.log('rail page 7 :', clic, '| lecteur =', await evaluer(`(document.querySelector('.reader-progress')||{}).getAttribute?.('aria-valuenow')`));
console.log('db pendant :', JSON.stringify(await db()));

// 3. Fermer, puis recharger (liste de l'accueil relue depuis la base)
await evaluer(`(() => { const b = document.querySelector('.reader-bar .btn-ghost'); if (b) b.click(); })()`);
await pause(2500);
console.log('db après fermeture :', JSON.stringify(await db()));
await evaluer(`location.reload()`);
await pause(5000);
await jusqua(evaluer, `document.querySelectorAll('.dl-card').length > 0`, { delai: 30000, quoi: 'les cartes' });
const carte = await evaluer(`(document.querySelector('.dl-card')||{}).innerText?.replace(/\\n/g, ' | ')`);
console.log('carte après reload :', JSON.stringify(carte));
console.log('db après reload   :', JSON.stringify(await db()));

// 4. Reprendre
await evaluer(`(() => { const c = document.querySelector('.dl-card'); const b = [...c.querySelectorAll('button')].find((x) => /Reprendre/.test(x.innerText)); if (b) b.click(); })()`);
await jusqua(evaluer, `!!document.querySelector('.reader-bar')`, { delai: 90000, quoi: 'le lecteur' });
await pause(2500);
const page = await evaluer(`(document.querySelector('.reader-progress')||{}).getAttribute?.('aria-valuenow')`);
console.log('page rouverte :', page, '(attendu 7)');
process.exit(0);
