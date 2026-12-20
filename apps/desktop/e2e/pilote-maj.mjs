/**
 * Pilote — section « Mises à jour » (clic réel) : texte exact après vérification,
 * via l'en-tête <h2> pour ne pas confondre avec d'autres sections.
 */
import { connecter, pause, reinitialiser, allerAOnglet, jusqua } from './client.mjs';

const session = await connecter();
const { evaluer } = session;

const sectionMaj = () =>
  evaluer(`(() => {
    const s = [...document.querySelectorAll('section')].find((x) => {
      const h = x.querySelector('h2');
      return h && h.innerText.trim().toUpperCase() === 'MISES À JOUR';
    });
    if (!s) return null;
    return {
      texte: s.innerText.replace(/\\n/g, ' | '),
      boutons: [...s.querySelectorAll('button')].map((b) => ({ t: b.textContent.trim(), disabled: b.disabled })),
    };
  })()`);

await reinitialiser(session);
await allerAOnglet(evaluer, 'Paramètres');
await jusqua(evaluer, `(() => [...document.querySelectorAll('h2')].some((h) => h.innerText.trim().toUpperCase() === 'MISES À JOUR'))()`, {
  delai: 30000,
  quoi: 'la section mises à jour',
});
await pause(2500);

// Vue d'ensemble (avec la version affichée)
console.log('section :', JSON.stringify(await sectionMaj(), null, 1));

// Clic sur « Rechercher des mises à jour » puis lecture du résultat
const clique = await evaluer(`(() => {
  const s = [...document.querySelectorAll('section')].find((x) => (x.querySelector('h2') || {}).innerText?.trim().toUpperCase() === 'MISES À JOUR');
  if (!s) return 'section introuvable';
  const b = [...s.querySelectorAll('button')].find((x) => x.textContent.trim() === 'Rechercher des mises à jour');
  if (!b) return 'bouton introuvable';
  b.click();
  return 'cliqué';
})()`);
console.log('clic :', clique);
for (const t of [1500, 4000, 8000]) {
  await pause(t);
  const s = await sectionMaj();
  console.log(`+${t} ms :`, JSON.stringify(s));
}
process.exit(0);
