import { connecter, pause, reinitialiser, ouvrirCatalogue, jusqua, ouvrirSource, ouvrirFiche } from './client.mjs';
const session = await connecter();
const { evaluer } = session;
await pause(1000);
await reinitialiser(session);
await ouvrirCatalogue(session);
await jusqua(evaluer, `[...document.querySelectorAll('.lang-tile')].some(x => /^FR\\b/.test(x.innerText.trim()))`, { delai: 60000, quoi: 'la tuile FR peuplée' });
const click = await evaluer(`(function(){ const t=[...document.querySelectorAll('.lang-tile')].find(x=>/^FR\\b/.test(x.innerText.trim())); if(!t) return false; t.click(); return true; })()`);
console.log('clic FR:', click);
await jusqua(evaluer, `document.querySelectorAll('.slot button.card').length > 0`, { delai: 60000, quoi: 'les sources FR' });
console.log('sources:', await evaluer(`document.querySelectorAll('.slot button.card').length`));
const src = await ouvrirSource(session, 'LELMANGA');
console.log('source LELMANGA:', src);
const entete = await ouvrirFiche(session, 0);
console.log('entete:', entete.split('\n').slice(0, 6).join(' | '));
const r = await evaluer(`(() => {
  const t = (el) => (el.textContent || '').replace(/\\s+/g,' ').trim().slice(0,70);
  const vis = (el) => el.getBoundingClientRect().width > 0;
  return {
    h1: [...document.querySelectorAll('h1')].map(t),
    boutons: [...document.querySelectorAll('button')].filter(vis).map(b=>({texte:t(b),label:b.getAttribute('aria-label'),pressed:b.getAttribute('aria-pressed'),cls:String(b.className)})).slice(0,40),
    champs: [...document.querySelectorAll('input,select')].filter(vis).map(i=>({type:i.type,label:i.getAttribute('aria-label'),ph:i.placeholder,val:i.value})),
    chapitres: document.querySelectorAll('.chapter-cell:not(.squelette-ligne)').length,
    premieres: [...document.querySelectorAll('.chapter-cell:not(.squelette-ligne)')].slice(0,3).map(t),
    panneaux: [...document.querySelectorAll('.panel')].filter(vis).map(e=>t(e)).slice(0,6),
  };
})()`);
console.log(JSON.stringify(r, null, 2));
process.exit(0);
