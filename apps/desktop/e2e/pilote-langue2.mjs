/**
 * Pilote — langue, 2e passe : vérifie la persistance d'EN après rechargement,
 * puis restaure FR et vérifie sa persistance. (Français-safe : les onglets sont
 * repérés par la structure, pas par leur libellé.)
 */
import { connecter, pause, jusqua } from './client.mjs';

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
  })`);
const allerSurReglages = async () =>
  evaluer(`(() => {
    const b = [...document.querySelectorAll('nav button, nav [role=tab]')].find((x) =>
      /Settings|Paramètres/.test(x.textContent));
    if (!b) return 'onglet introuvable';
    b.click();
    return 'onglet ' + b.textContent.trim();
  })()`);
const choisir = (valeur) =>
  evaluer(`(() => {
    const s = [...document.querySelectorAll('select')].find((x) =>
      [...x.options].some((o) => /Français|English/i.test(o.textContent)));
    if (!s) return 'select introuvable';
    const set = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set;
    set.call(s, ${JSON.stringify(valeur)});
    s.dispatchEvent(new Event('change', { bubbles: true }));
    return s.value;
  })()`);

// État actuel : FR
await pause(1500);
console.log('départ :', JSON.stringify(await lire()));

// FR -> EN + vérifier, rechargement, re-vérifier
const allerARendu = await allerSurReglages();
await jusqua(evaluer, `(document.querySelector('h1')||{}).textContent === 'Paramètres'`, { delai: 30000, quoi: 'les réglages (FR)' }).catch(() => null);
const en = await choisir('en');
await pause(2500);
const e1 = await lire();
noter('FR -> EN', { aller: allerARendu, choisi: en, ...e1 }, e1.lang === 'en' && e1.h1 === 'Settings');
await evaluer(`location.reload()`);
await pause(6000);
const apres = await lire();
{
  noter('EN conservé après rechargement', apres, apres.lang === 'en' && apres.h1 === 'Home');
}
await allerSurReglages();
await pause(1200);

// EN -> FR + rechargement + re-vérifier
const fr = await choisir('fr');
await pause(2500);
const f1 = await lire();
noter('EN -> FR', { choisi: fr, ...f1 }, f1.lang === 'fr' && f1.h1 === 'Paramètres');
await evaluer(`location.reload()`);
await pause(6000);
const f2 = await lire();
noter('FR conservé après rechargement', f2, f2.lang === 'fr' && f2.h1 === 'Accueil');

console.log('\n=== RESUME ===');
for (const x of resultats) console.log(`${x.verdict}\t${x.nom}`);
process.exit(0);
