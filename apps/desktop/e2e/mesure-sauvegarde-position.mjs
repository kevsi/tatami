/** Mesure : la position est-elle enregistrée à la fermeture du lecteur ? */
import { connecter, pause, jusqua, reinitialiser, allerAOnglet } from './client.mjs';

const session = await connecter();
const { evaluer } = session;

const recent = () =>
  evaluer(`(async () => {
    const r = await window.__TAURI_INTERNALS__.invoke('list_recent', { limit: 5 });
    return (r.items ?? r).slice(0, 3).map((e) => ({ titre: e.title ?? e.titre, chap: e.chapter_title, page: e.page_index ?? e.pageIndex, at: e.read_at ?? e.readAt }));
  })()`);

await reinitialiser(session);
await allerAOnglet(evaluer, 'Accueil');
await jusqua(evaluer, `document.querySelectorAll('.dl-card').length > 0`, { delai: 30000, quoi: 'les cartes' });
await pause(800);
console.log('AVANT :', JSON.stringify(await recent()));

// Ouvrir la première carte
await evaluer(`(() => { const b = document.querySelector('.dl-card button.btn-primary') || [...document.querySelectorAll('.dl-card button')].find((x) => /Reprendre/i.test(x.innerText)); if (b) b.click(); })()`);
await jusqua(evaluer, `!!document.querySelector('.reader-bar')`, { delai: 90000, quoi: 'le lecteur' });
await jusqua(evaluer, `[...document.querySelectorAll('img[data-index]')].some((i) => i.complete && i.naturalWidth > 0)`, { delai: 60000, quoi: 'une page' });
await pause(1000);

// Page 6 par le rail
await evaluer(`(() => { const t = [...document.querySelectorAll('.rail-tuile')].find((x) => x.getAttribute('aria-label') === 'Aller à la page 6'); if (t) t.click(); })()`);
await pause(1500);
console.log('lecteur :', await evaluer(`(document.querySelector('.reader-progress')||{}).getAttribute?.('aria-valuenow')`));
console.log('PENDANT :', JSON.stringify(await recent()));

// Fermer
await evaluer(`(() => { const b = document.querySelector('.reader-bar .btn-ghost'); if (b) b.click(); })()`);
await pause(2500);
console.log('APRES fermeture :', JSON.stringify(await recent()));

// Relire la carte de l'accueil
await allerAOnglet(evaluer, 'Accueil');
await pause(1500);
console.log('carte :', await evaluer(`(document.querySelector('.dl-card')||{}).innerText?.replace(/\\n/g, ' | ')`));
process.exit(0);
