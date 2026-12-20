/**
 * Mesure ciblée : bascule d'une puce « Catalogues affichés ».
 * Échantillonne `aria-pressed` et `localStorage` toutes les 300 ms pendant 6 s
 * après **un seul** clic, puis restaure l'état de départ.
 */
import { connecter, pause } from './client.mjs';

const session = await connecter();
const { evaluer } = session;
const NOM = 'MANGASIGINAGI';

const lire = () =>
  evaluer(`(() => {
    const b = [...document.querySelectorAll('button[aria-pressed]')].find((x) => x.textContent.trim() === ${JSON.stringify(NOM)});
    const brut = localStorage.getItem('tatami.enabledSources');
    let dansListe = null;
    try { dansListe = brut ? JSON.parse(brut).includes(${JSON.stringify(NOM)}) : null; } catch { dansListe = 'illisible'; }
    return { pressed: b ? b.getAttribute('aria-pressed') : null, dansListe, brut: (brut || '').slice(0, 40) };
  })()`);

const depart = await lire();
console.log('départ :', JSON.stringify(depart));

await evaluer(`(() => {
  const b = [...document.querySelectorAll('button[aria-pressed]')].find((x) => x.textContent.trim() === ${JSON.stringify(NOM)});
  if (b) b.click();
})()`);

const echantillons = [];
for (let i = 0; i < 12; i++) {
  await pause(500);
  echantillons.push({ t: (i + 1) * 500, ...(await lire()) });
}
for (const e of echantillons) console.log(`+${e.t} ms :`, JSON.stringify(e));
console.log('fin :', JSON.stringify(await lire()));

// Restauration : on refait un clic si l'état a changé
const fin = await lire();
const cible = depart.pressed === 'true';
if (fin.pressed !== depart.pressed) {
  await evaluer(`(() => {
    const b = [...document.querySelectorAll('button[aria-pressed]')].find((x) => x.textContent.trim() === ${JSON.stringify(NOM)});
    if (b) b.click();
  })()`);
  await pause(2500);
}
console.log('restauré :', JSON.stringify(await lire()), '| attendu pressed =', depart.pressed, '| cible =', cible);
process.exit(0);
