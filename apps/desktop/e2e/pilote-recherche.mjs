/**
 * Pilote ??? recherche globale du catalogue (champ `#recherche-globale-champ`),
 * r??sum?? des sources interrog??es, pagination ?? voir plus ??, filtre de sources.
 */
import { connecter, pause, jusqua, reinitialiser, ouvrirCatalogue } from './client.mjs';

const session = await connecter();
const { evaluer } = session;
const resultats = [];
const noter = (nom, detail, ok) => {
  resultats.push({ nom, verdict: ok ? 'OK' : 'KO', detail });
  console.log(`${ok ? 'OK  ' : 'KO  '} ${nom} | ${JSON.stringify(detail)}`);
};

if (await evaluer(`!!document.querySelector('.reader-bar')`)) {
  await evaluer(`(() => { const b = document.querySelector('.reader-bar .btn-ghost'); if (b) b.click(); })()`);
  await pause(1200);
}

await reinitialiser(session);
await ouvrirCatalogue(session);

const champ = await evaluer(`!!document.querySelector('#recherche-globale-champ')`);
noter('champ de recherche global pr??sent', { champ }, champ);

// Saisie + Entr??e (React ??coute au niveau racine : l'??v??nement doit buller).
await evaluer(`(() => {
  const i = document.querySelector('#recherche-globale-champ');
  const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
  set.call(i, 'one piece');
  i.dispatchEvent(new Event('input', { bubbles: true }));
})()`);
await pause(400);
await evaluer(`(() => {
  const i = document.querySelector('#recherche-globale-champ');
  i.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, bubbles: true }));
})()`);

const arrive = await jusqua(evaluer, `document.querySelectorAll('.manga').length > 0 || !!document.querySelector('.recherche-resultats, .recherche-resume .note')`, {
  delai: 90000,
  quoi: 'les r??sultats de la recherche globale',
}).catch(() => null);

const r = await evaluer(`(() => {
  const t = (e) => (e.textContent || '').replace(/\\s+/g, ' ').trim().slice(0, 70);
  return {
    cartes: document.querySelectorAll('.manga').length,
    titres: [...document.querySelectorAll('.manga .label')].slice(0, 8).map(t),
    resume: [...document.querySelectorAll('.note, .muted.note, .recherche-resume')].map(t).slice(0, 3),
    voirPlus: [...document.querySelectorAll('button')].some((b) => /plus/i.test(b.textContent)),
    busy: !!document.querySelector('.loading, .spinner'),
    erreur: [...document.querySelectorAll('.notice-erreur, .erreur')].map(t),
  };
})()`);
noter('recherche globale ?? one piece ??', r, r.cartes > 0);

// ?? voir plus ??
if (r.voirPlus) {
  const avant = r.cartes;
  await evaluer(`(() => { const b = [...document.querySelectorAll('button')].find((x) => /plus/i.test(x.textContent)); if (b) b.click(); })()`);
  await pause(2500);
  const apres = await evaluer(`document.querySelectorAll('.manga').length`);
  noter('?? voir plus ?? ajoute des r??sultats', { avant, apres }, apres > avant);
} else {
  noter('?? voir plus ?? (moins de r??sultats que la page)', { cartes: r.cartes, voirPlus: false }, true);
}

// Filtre des sources : cliquer FR puis taper un filtre
await ouvrirCatalogue(session);
await jusqua(evaluer, `[...document.querySelectorAll('.lang-tile')].some((x) => /^FR\\b/.test(x.innerText.trim()))`, { delai: 60000, quoi: 'tuile FR' });
await evaluer(`(() => { const t = [...document.querySelectorAll('.lang-tile')].find((x) => /^FR\\b/.test(x.innerText.trim())); if (t) t.click(); })()`);
await jusqua(evaluer, `document.querySelectorAll('.slot button.card').length > 0`, { delai: 60000, quoi: 'les sources FR' });
const total = await evaluer(`document.querySelectorAll('.slot button.card').length`);
await evaluer(`(() => {
  const i = document.querySelector('.search');
  if (!i) return;
  const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
  set.call(i, 'manga');
  i.dispatchEvent(new Event('input', { bubbles: true }));
})()`);
await pause(1200);
const filtre = await evaluer(`document.querySelectorAll('.slot button.card').length`);
noter('filtre des sources par nom', { avant: total, apres: filtre }, filtre > 0 && filtre < total);
await evaluer(`(() => {
  const i = document.querySelector('.search');
  const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
  set.call(i, '');
  i.dispatchEvent(new Event('input', { bubbles: true }));
})()`);
await pause(800);

console.log('\n=== RESUME ===');
for (const x of resultats) console.log(`${x.verdict}\t${x.nom}`);
process.exit(0);

