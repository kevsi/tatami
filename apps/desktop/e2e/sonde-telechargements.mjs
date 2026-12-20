/** Sonde du DOM de l'onglet Téléchargements (lecture seule). */
import { connecter, pause, reinitialiser, allerAOnglet, jusqua } from './client.mjs';

const session = await connecter();
const { evaluer } = session;

await reinitialiser(session);
await allerAOnglet(evaluer, 'Téléchargements');
await jusqua(evaluer, `document.querySelectorAll('.dl-card').length > 0`, { delai: 60000, quoi: 'les cartes de téléchargement' }).catch(() => null);
await pause(2000);

const etat = await evaluer(`(() => {
  const t = (e) => (e.textContent || '').replace(/\\s+/g, ' ').trim();
  const cartes = [...document.querySelectorAll('.dl-card')];
  return {
    h1: [...document.querySelectorAll('h1')].map(t),
    cartes: cartes.length,
    premiere: cartes.slice(0, 3).map((c) => ({
      texte: t(c).slice(0, 160),
      boutons: [...c.querySelectorAll('button')].map((b) => ({ t: t(b).slice(0, 30), label: b.getAttribute('aria-label'), disabled: b.disabled })),
      select: c.querySelectorAll('select').length,
      inputs: [...c.querySelectorAll('input')].map((i) => ({ type: i.type, checked: i.checked })),
    })),
    boutonsPage: [...document.querySelectorAll('main button, .app button')]
      .map((b) => t(b).slice(0, 40))
      .filter((x) => x && !/Reprendre|Oublier|Lire/.test(x))
      .slice(0, 25),
    sections: [...document.querySelectorAll('section')].map((s) => String(s.className)).slice(0, 15),
    vide: !!document.querySelector('.vide, .empty, [class*=vide]'),
  };
})()`);
console.log(JSON.stringify(etat, null, 1));
process.exit(0);
