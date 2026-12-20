import { connecter, pause, reinitialiser, ouvrirCatalogue } from './client.mjs';
const session = await connecter();
const { evaluer } = session;
await pause(1000);
await reinitialiser(session);
await ouvrirCatalogue(session);
const r = await evaluer(`(() => {
  const tiles = [...document.querySelectorAll('.lang-tile')];
  return {
    n: tiles.length,
    textes: tiles.map(x => JSON.stringify(x.innerText)),
    h1: [...document.querySelectorAll('h1')].map(x=>x.textContent.trim()),
    sources: document.querySelectorAll('.slot button.card').length,
    mangas: document.querySelectorAll('.manga').length,
    fiche: !!document.querySelector('.page-head'),
  };
})()`);
console.log(JSON.stringify(r, null, 2));
process.exit(0);
