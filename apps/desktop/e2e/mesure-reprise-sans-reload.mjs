/**
 * Vérifie le scénario utilisateur : fermer le lecteur **sans recharger** et
 * regarder la carte de l'accueil, puis cliquer « Reprendre ».
 * La position en base est lue avant et après le clic (une réouverture à la page 1
 * écrase-t-elle la position enregistrée ?).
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

if (!(await evaluer(`!!document.querySelector('.reader-bar')`))) {
  console.error('prérequis : lecteur ouvert');
  process.exit(1);
}
console.log('db avant fermeture :', JSON.stringify(await db()));
await evaluer(`(() => { const b = document.querySelector('.reader-bar .btn-ghost'); if (b) b.click(); })()`);
await pause(2500);
await jusqua(evaluer, `document.querySelectorAll('.dl-card').length > 0`, { delai: 30000, quoi: 'les cartes' });
const carte = await evaluer(`(document.querySelector('.dl-card')||{}).innerText?.replace(/\\n/g, ' | ')`);
console.log('carte après fermeture (sans reload) :', JSON.stringify(carte));
console.log('db après fermeture :', JSON.stringify(await db()));

await evaluer(`(() => { const c = document.querySelector('.dl-card'); const b = [...c.querySelectorAll('button')].find((x) => /Reprendre/.test(x.innerText)); if (b) b.click(); })()`);
await jusqua(evaluer, `!!document.querySelector('.reader-bar')`, { delai: 90000, quoi: 'le lecteur' });
await pause(2500);
console.log('page rouverte :', await evaluer(`(document.querySelector('.reader-progress')||{}).getAttribute?.('aria-valuenow')`));
console.log('db après réouverture :', JSON.stringify(await db()));
process.exit(0);
