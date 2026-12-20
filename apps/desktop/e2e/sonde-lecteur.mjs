import { connecter, pause, jusqua } from './client.mjs';
const session = await connecter();
const { evaluer } = session;
const clic = await evaluer(`(function(){ const b=[...document.querySelectorAll('.chapter-open')][0]; if(!b) return false; b.click(); return true; })()`);
console.log('clic chapitre:', clic);
await jusqua(evaluer, `!!document.querySelector('.reader-bar')`, { delai: 90000, quoi: 'le lecteur' });
await pause(4000);
const r = await evaluer(`(() => {
  const t=(e)=>(e.textContent||'').replace(/\\s+/g,' ').trim().slice(0,60);
  const v=(e)=>e.getBoundingClientRect().width>0;
  return {
    titre: (document.querySelector('.reader-title')||{}).innerText,
    prog: (document.querySelector('.reader-progress')||{}).getAttribute && {
      now: document.querySelector('.reader-progress').getAttribute('aria-valuenow'),
      max: document.querySelector('.reader-progress').getAttribute('aria-valuemax'),
    },
    pages: document.querySelectorAll('img[data-index]').length,
    decodees: [...document.querySelectorAll('img[data-index]')].filter(i=>i.complete&&i.naturalWidth>0).length,
    rail: document.querySelectorAll('.rail-tuile').length,
    railInner: (document.querySelector('.rail-inner')||{}).style ? document.querySelector('.rail-inner').style.height : null,
    boutons: [...document.querySelectorAll('button')].filter(v).map(b=>({t:t(b),label:b.getAttribute('aria-label'),pressed:b.getAttribute('aria-pressed'),cls:String(b.className)})).slice(0,30),
    champs: [...document.querySelectorAll('input,select')].filter(v).map(i=>({type:i.type,label:i.getAttribute('aria-label'),val:i.value})),
    horsLigne: !!document.querySelector('.reader-offline'),
    zoom: (document.querySelector('.zoom')||{}).innerText,
  };
})()`);
console.log(JSON.stringify(r, null, 2));
process.exit(0);
