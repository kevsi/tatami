import { connecter, pause, allerAOnglet } from './client.mjs';
const session = await connecter();
const { evaluer } = session;
await pause(800);
await allerAOnglet(evaluer, 'Paramètres');
await pause(1500);
const lignes = await evaluer(`(() => {
  const t=(e)=>(e.textContent||'').replace(/\\s+/g,' ').trim().slice(0,60);
  const v=(e)=>e.getBoundingClientRect().width>0;
  return {
    boutons: [...document.querySelectorAll('button')].filter(v).map(b=>t(b)+' || '+b.getAttribute('aria-label')+' || '+String(b.className)),
    selection: [...document.querySelectorAll('select')].filter(v).map(s=>(s.getAttribute('aria-label')||'')+' = '+s.value+' ['+[...s.options].map(o=>o.value).join(',')+']'),
    cases: [...document.querySelectorAll('input[type=checkbox]')].filter(v).map((c,i)=>'#'+i+' '+(c.parentElement?.innerText||'').replace(/\\s+/g,' ').slice(0,40)+' = '+c.checked),
    versions: [...document.querySelectorAll('*')].filter(e=>/v?\\d+\\.\\d+\\.\\d+/.test(e.textContent||'') && e.children.length===0).map(t).slice(0,10),
  };
})()`);
for (const b of lignes.boutons) console.log('BTN ' + b);
for (const s of lignes.selection) console.log('SEL ' + s);
for (const c of lignes.cases) console.log('CHK ' + c);
for (const v of lignes.versions) console.log('VER ' + v);
process.exit(0);
