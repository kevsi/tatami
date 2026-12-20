import { connecter, pause, allerAOnglet } from './client.mjs';
const session = await connecter();
const { evaluer } = session;
await pause(1000);
await allerAOnglet(evaluer, 'Accueil');
await pause(1500);
const r = await evaluer(`(() => {
  const t = (el) => (el.textContent || '').replace(/\\s+/g,' ').trim().slice(0,40);
  const vis = (el) => el.getBoundingClientRect().width > 0;
  return {
    panneaux: [...document.querySelectorAll('.panel,.bande,.section,section')].filter(vis).map(e => ({cls:String(e.className), texte:t(e)})).slice(0,20),
    heads: [...document.querySelectorAll('h2,.band-title,.panel-head')].filter(vis).map(e=>({cls:String(e.className), texte:t(e)})).slice(0,20),
    articles: [...document.querySelectorAll('article')].filter(vis).length,
    liens: [...document.querySelectorAll('.dl-open')].length,
    favoris: [...document.querySelectorAll('.fav-card,.favori,.card')].filter(vis).map(t).slice(0,15),
    classes: [...new Set([...document.querySelectorAll('[class]')].filter(vis).map(e=>String(e.className)))].slice(0,60),
  };
})()`);
console.log(JSON.stringify(r, null, 2));
process.exit(0);
