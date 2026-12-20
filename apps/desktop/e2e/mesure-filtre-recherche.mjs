/**
 * Mesure directe : la commande `latest` (grille du catalogue) filtre-t-elle
 * KOMIKINDO_LIVE / MIHENTAI sous SUGGESTIVE, contrairement à la recherche ?
 */
import { connecter, pause, reinitialiser, allerAOnglet, jusqua } from './client.mjs';

const session = await connecter();
const { evaluer } = session;

await reinitialiser(session);
await allerAOnglet(evaluer, 'Accueil');
await jusqua(evaluer, `!!document.querySelector('h1')`, { delai: 30000, quoi: 'le démarrage' });

const appel = (source, contentRating, query = '') =>
  evaluer(`window.__TAURI_INTERNALS__.invoke('latest', { source: ${JSON.stringify(source)}, offset: 0, limit: 12, query: ${JSON.stringify(query)}, tags: [], contentRating: ${JSON.stringify(contentRating)}, timeoutSecs: 60 })`);

for (const source of ['KOMIKINDO_LIVE', 'MIHENTAI']) {
  for (const rating of ['SUGGESTIVE', 'SAFE', 'ALL', '']) {
    try {
      const r = await appel(source, rating);
      const list = r.list ?? [];
      console.log(source, String(rating || '(vide)').padEnd(10), '->', list.length, 'éléments |', list.slice(0, 5).map((m) => `${m.titleSliced ?? ''}`).join(' ; '));
    } catch (e) {
      console.log(source, String(rating).padEnd(10), '-> ERREUR', String(e).slice(0, 80));
    }
  }
}
process.exit(0);
