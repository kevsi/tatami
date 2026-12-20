/**
 * Vérifie, pour un résultat de recherche signalé comme adulte dans le libellé,
 * ce que l'application sait réellement du classement (source + fiche).
 */
import { connecter, pause, reinitialiser, ouvrirCatalogue, jusqua } from './client.mjs';

const session = await connecter();
const { evaluer } = session;

await reinitialiser(session);
await ouvrirCatalogue(session);
await jusqua(evaluer, `[...document.querySelectorAll('.lang-tile')].some((x) => /^FR\\b/.test(x.innerText.trim()))`, {
  delai: 60000,
  quoi: 'tuile FR',
});
await evaluer(`(() => {
  const i = document.querySelector('#recherche-globale-champ');
  const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
  set.call(i, 'one piece');
  i.dispatchEvent(new Event('input', { bubbles: true }));
})()`);
await pause(300);
await evaluer(`(() => {
  const b = [...document.querySelectorAll('.recherche-globale button')].find((x) => /Rechercher|lancer/i.test(x.textContent));
  if (b) b.click();
})()`);
await jusqua(evaluer, `document.querySelectorAll('.manga').length > 0`, { delai: 180000, quoi: 'les résultats' });

const cartes = await evaluer(`[...document.querySelectorAll('.manga')].map((c) => ({
  titre: (c.querySelector('.label') || c).innerText.trim().slice(0, 80),
  source: (c.querySelector('.manga-src') || c.querySelector('.source') || {}).textContent || '',
  className: String(c.className),
}))`);
console.log('cartes :', JSON.stringify(cartes, null, 1));

for (const cible of ['Ngintip', 'Mihentai', 'Ngewe']) {
  const idx = cartes.findIndex((c) => c.titre.toLowerCase().includes(cible.toLowerCase()));
  if (idx < 0) { console.log(`« ${cible} » absent des résultats`); continue; }
  const d = await evaluer(`(() => {
    const el = document.querySelectorAll('.manga')[${idx}];
    const b = el && (el.querySelector('.manga-open') || el);
    if (!b) return null;
    const cle = b.getAttribute('aria-label') || b.textContent;
    return { cle: String(cle).slice(0, 120) };
  })()`);
  console.log('carte', idx, JSON.stringify(d));
}

// API directement : quels sont les détails de ces cartes ?
const details = await evaluer(`(async () => {
  const noms = ${JSON.stringify(cartes.map((c) => c.titre))};
  // On relit seulement la première 2 cartes suspectes via details (réseau) — le chrono global protège.
  return noms.slice(0, 8);
})()`);
console.log('lignes :', JSON.stringify(details));
process.exit(0);
