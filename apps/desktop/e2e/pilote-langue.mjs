/**
 * Pilote — langue de l'interface (FR <-> EN) : bascule, rechargement (la
 * préférence est en `localStorage[tatami.lang]`), restauration FR.
 */
import { connecter, pause, reinitialiser, allerAOnglet, jusqua } from './client.mjs';

const session = await connecter();
const { evaluer } = session;
const resultats = [];
const noter = (nom, detail, ok) => {
  resultats.push({ nom, verdict: ok ? 'OK' : 'KO', detail });
  console.log(`${ok ? 'OK  ' : 'KO  '} ${nom} | ${JSON.stringify(detail)}`);
};
const lire = () =>
  evaluer(`({
    lang: localStorage.getItem('tatami.lang'),
    h1: (document.querySelector('h1') || {}).textContent,
    nav: [...document.querySelectorAll('nav button, nav a, nav [role=tab]')].map((e) => e.textContent.trim()).slice(0, 4),
  })`);

await reinitialiser(session);
await allerAOnglet(evaluer, 'Paramètres');
await jusqua(evaluer, `document.querySelectorAll('section').length > 5`, { delai: 60000, quoi: 'les réglages' });
await pause(2000);

const depart = await lire();
noter('langue initiale', depart, depart.lang === null || depart.lang === 'fr');

const changer = (valeur) =>
  evaluer(`(() => {
    const s = [...document.querySelectorAll('select')].find((x) => [...x.options].some((o) => /Français|Française|English/i.test(o.textContent)));
    if (!s) return 'select introuvable';
    const set = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set;
    set.call(s, ${JSON.stringify(valeur)});
    s.dispatchEvent(new Event('change', { bubbles: true }));
    return s.value;
  })()`);

const en = await changer('en');
await pause(2500);
const e1 = await lire();
noter('passage en anglais', { choisi: en, ...e1 }, e1.h1 === 'Settings' && e1.lang === 'en');

// Rechargement : la préférence doit survivre
await evaluer(`location.reload()`);
await pause(6000);
await jusqua(evaluer, `document.querySelectorAll('section').length > 5`, { delai: 60000, quoi: 'les réglages' }).catch(() => null);
await allerAOnglet(evaluer, 'Paramètres');
await jusqua(evaluer, `document.querySelectorAll('section').length > 5`, { delai: 30000, quoi: 'les réglages' }).catch(() => null);
await pause(1000);
const e2 = await lire();
noter('anglais conservé après rechargement', e2, e2.h1 === 'Settings' && e2.lang === 'en');

// Retour au français
const fr = await changer('fr');
await pause(2500);
const f1 = await lire();
noter('retour au français', { choisi: fr, ...f1 }, f1.h1 === 'Paramètres' && f1.lang === 'fr');

await evaluer(`location.reload()`);
await pause(6000);
const f2 = await lire();
noter('français conservé après rechargement', f2, f2.h1 === 'Paramètres');

console.log('\n=== RESUME ===');
for (const x of resultats) console.log(`${x.verdict}\t${x.nom}`);
process.exit(0);
