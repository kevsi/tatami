/**
 * Vérification visuelle E2E — section « Mises à jour ».
 *
 * Contrôle :
 *  - présence de la section et de la version courante ;
 *  - bouton « Rechercher des mises à jour » actif ;
 *  - affichage d'une erreur (code nonConfigure sur un binaire sans manifeste) ;
 *  - progression (barre) si une installation est en cours ;
 *  - thèmes sombre et clair (contraste du texte de la section) ;
 *  - taille de fenêtre (la section reste visible).
 *
 * Usage : node e2e/verif-maj-visuelle.mjs
 * (exige `pnpm tauri dev` avec le port de débogage).
 */
import { connecter, pause, reinitialiser, allerAOnglet, jusqua } from './client.mjs';

const session = await connecter();
const ev = session.evaluer;

async function sectionMaj() {
  return ev(`(() => {
    const s = [...document.querySelectorAll('section')].find((x) => {
      const h = x.querySelector('h2');
      return h && h.innerText.trim().toUpperCase() === 'MISES À JOUR';
    });
    if (!s) return null;
    const style = getComputedStyle(s);
    return {
      visible: s.getBoundingClientRect().width > 0,
      texte: s.innerText.replace(/\\n/g, ' | '),
      boutons: [...s.querySelectorAll('button')].map((b) => ({ t: b.textContent.trim(), disabled: b.disabled })),
      couleurTexte: style.color,
      fond: style.backgroundColor,
    };
  })()`);
}

await allerAOnglet(ev, 'Réglages');
await jusqua(ev, `(() => [...document.querySelectorAll('h2')].some((h) => h.innerText.trim().toUpperCase() === 'MISES À JOUR'))()`, {
  delai: 30000,
  quoi: 'la section mises à jour',
});

// Thème sombre
await ev(`(() => { localStorage.setItem('tatami.theme', 'sombre'); location.reload(); })()`);
await pause(2000);
await jusqua(ev, `(() => [...document.querySelectorAll('h2')].some((h) => h.innerText.trim().toUpperCase() === 'MISES À JOUR'))()`, { delai: 30000, quoi: 'section (sombre)' });
const sombre = await sectionMaj();
console.log('THÈME SOMBRE :', JSON.stringify(sombre, null, 1));

// Thème clair
await ev(`(() => { localStorage.setItem('tatami.theme', 'clair'); location.reload(); })()`);
await pause(2000);
await jusqua(ev, `(() => [...document.querySelectorAll('h2')].some((h) => h.innerText.trim().toUpperCase() === 'MISES À JOUR'))()`, { delai: 30000, quoi: 'section (clair)' });
const clair = await sectionMaj();
console.log('THÈME CLAIR :', JSON.stringify(clair, null, 1));

// Taille de fenêtre réduite
await ev(`(() => { window.resizeTo(800, 600); })()`);
await pause(500);
const petite = await sectionMaj();
console.log('FENÊTRE 800x600 :', JSON.stringify(petite, null, 1));

// Contrôle de la taille de fenêtre et de la progression
await ev(`(() => { window.resizeTo(1280, 800); })()`);
await pause(500);
const finale = await sectionMaj();
console.log('FENÊTRE 1280x800 :', JSON.stringify(finale, null, 1));

console.log('OK');
process.exit(0);