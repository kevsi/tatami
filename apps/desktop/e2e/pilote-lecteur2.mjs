/**
 * Pilote — lecteur, 2e passe : rail (mesuré sur `aria-pressed`), plein écran
 * par un **vrai** clic CDP (un `element.click()` JS n'est pas un geste
 * utilisateur, donc `requestFullscreen` est refusé), clavier, changement de
 * chapitre, retour aux chapitres.
 */
import { connecter, pause, jusqua } from './client.mjs';

const session = await connecter();
const { evaluer, envoyer } = session;
const resultats = [];
const noter = (nom, avant, apres, ok) => {
  resultats.push({ nom, verdict: ok ? 'OK' : 'KO', avant, apres });
  console.log(`${ok ? 'OK  ' : 'KO  '} ${nom} | ${JSON.stringify(avant)} -> ${JSON.stringify(apres)}`);
};
const page = () => evaluer(`Number((document.querySelector('.reader-progress')||{}).getAttribute?.('aria-valuenow'))`);
const railOuvert = () => evaluer(`(() => {
  const b = [...document.querySelectorAll('.reader-bar button')].find((x) => /aper[çc]us/i.test(x.getAttribute('aria-label') || ''));
  return b ? b.getAttribute('aria-pressed') === 'true' : null;
})()`);
const rect = (label) => evaluer(`(() => {
  const b = [...document.querySelectorAll('button')].find((x) => (x.getAttribute('aria-label') || x.textContent.trim()) === ${JSON.stringify(label)});
  if (!b) return null;
  const r = b.getBoundingClientRect();
  return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) };
})()`);
const clicReel = async (label) => {
  const p = await rect(label);
  if (!p) return 'absent';
  for (const type of ['mousePressed', 'mouseReleased']) {
    await envoyer('Input.dispatchMouseEvent', { type, x: p.x, y: p.y, button: 'left', clickCount: 1 });
  }
  return `clic(${p.x},${p.y})`;
};
const touche = async (key, code, keyCode) => {
  await envoyer('Input.dispatchKeyEvent', { type: 'keyDown', key, code, windowsVirtualKeyCode: keyCode });
  await envoyer('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: keyCode });
};

if (!(await evaluer(`!!document.querySelector('.reader-bar')`))) {
  console.error('Pas de lecteur ouvert');
  process.exit(1);
}

// 1. rail : bascule mesurée sur l'état ARIA du bouton + nombre de tuiles
const rail0 = await railOuvert();
const tuiles0 = await evaluer(`document.querySelectorAll('.rail-tuile').length`);
await evaluer(`(() => {
  const b = [...document.querySelectorAll('.reader-bar button')].find((x) => /aper[çc]us/i.test(x.getAttribute('aria-label') || ''));
  if (b) b.click();
})()`);
await pause(900);
const rail1 = await railOuvert();
const tuiles1 = await evaluer(`document.querySelectorAll('.rail-tuile').length`);
noter('bascule du rail', { ouvert: rail0, tuiles: tuiles0 }, { ouvert: rail1, tuiles: tuiles1 }, rail0 !== rail1);
// état initial restauré
await evaluer(`(() => {
  const b = [...document.querySelectorAll('.reader-bar button')].find((x) => /aper[çc]us/i.test(x.getAttribute('aria-label') || ''));
  if (b && b.getAttribute('aria-pressed') !== '${rail0}') b.click();
})()`);
await pause(700);

// 2. clavier : flèche droite / gauche = page, flèche bas = défilement
const p0 = await page();
await touche('ArrowRight', 'ArrowRight', 39);
await pause(900);
const p1 = await page();
noter('clavier → page suivante', p0, p1, p1 === p0 + 1);
await touche('ArrowLeft', 'ArrowLeft', 37);
await pause(900);
const p2 = await page();
noter('clavier ← page précédente', p1, p2, p2 === p0);
const scroll0 = await evaluer(`Math.round(scrollY)`);
await touche('ArrowDown', 'ArrowDown', 40);
await pause(700);
const scroll1 = await evaluer(`Math.round(scrollY)`);
noter('clavier ↓ défile (pas de saut de page)', { scroll: scroll0, page: p2 }, { scroll: scroll1, page: await page() }, scroll1 > scroll0);
await evaluer(`scrollTo(0, 0)`);
await pause(600);

// 3. plein écran par clic réel
const fsClic = await clicReel('⤢');
await pause(1200);
const plein = await evaluer(`!!document.fullscreenElement`);
noter(`plein écran (${fsClic})`, false, plein, plein);
if (plein) {
  await touche('Escape', 'Escape', 27);
  await pause(900);
  const sorti = await evaluer(`!!document.fullscreenElement`);
  const encoreLecteur = await evaluer(`!!document.querySelector('.reader-bar')`);
  noter('Échap quitte le plein écran SANS fermer le lecteur', { plein: true }, { plein: sorti, lecteur: encoreLecteur }, !sorti && encoreLecteur);
}

// 4. changement de chapitre par le sélecteur
const c0 = await evaluer(`(document.querySelector('.reader-bar select')||{}).value`);
const c0Titre = await evaluer(`(document.querySelector('.reader-title')||{}).textContent`);
const change = await evaluer(`(() => {
  const s = document.querySelector('.reader-bar select');
  if (!s) return 'absent';
  const opts = [...s.options];
  const i = s.selectedIndex;
  const cible = opts[i + 1] || opts[i - 1];
  if (!cible) return 'une seule option';
  const set = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set;
  set.call(s, cible.value);
  s.dispatchEvent(new Event('change', { bubbles: true }));
  return cible.textContent.trim();
})()`);
await jusqua(evaluer, `(document.querySelector('.reader-title')||{}).textContent !== ${JSON.stringify(c0Titre)}`, {
  delai: 60000,
  quoi: 'le changement de chapitre',
}).catch(() => null);
const c1Titre = await evaluer(`(document.querySelector('.reader-title')||{}).textContent`);
noter(`changement de chapitre (${change})`, c0Titre, c1Titre, c1Titre !== c0Titre);

// 5. Échap ferme le lecteur et ramène aux chapitres
await touche('Escape', 'Escape', 27);
await pause(1200);
const ferme = await evaluer(`!document.querySelector('.reader-bar')`);
const retour = await evaluer(`(document.querySelector('h1')||{}).textContent`);
noter('Échap ferme le lecteur', { lecteur: true }, { lecteur: !ferme, ecran: retour }, ferme);

console.log('\n=== RESUME ===');
for (const r of resultats) console.log(`${r.verdict}\t${r.nom}`);
process.exit(0);
