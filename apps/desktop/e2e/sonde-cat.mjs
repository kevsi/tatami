import { connecter, pause, allerAOnglet } from './client.mjs';
const session = await connecter();
const { evaluer } = session;
await pause(1000);
await allerAOnglet(evaluer, 'Catalogues');
await pause(2000);
const r = await evaluer(`(() => {
  const t = (el) => (el.textContent || '').replace(/\\s+/g,' ').trim().slice(0,50);
  return {
    langTiles: [...document.querySelectorAll('.lang-tile')].map(t),
    sources: document.querySelectorAll('.slot button.card').length,
    mangas: document.querySelectorAll('.manga').length,
    h1: [...document.querySelectorAll('h1')].map(t),
    chips: [...document.querySelectorAll('.chip')].map(c=>({t:t(c),on:c.className.includes('on')})),
    retour: [...document.querySelectorAll('button')].map(t).filter(x=>x&&x.length<40).slice(0,20),
  };
})()`);
console.log(JSON.stringify(r, null, 2));
process.exit(0);
