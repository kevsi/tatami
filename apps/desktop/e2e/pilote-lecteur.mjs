/**
 * Pilote — lecteur : navigation, zoom, rail, plein écran, signet.
 * N'écrit rien de destructif : lit l'état avant/après chaque action.
 */
import { connecter, pause, jusqua } from './client.mjs';

const session = await connecter();
const { evaluer, envoyer } = session;

const etat = async () =>
  evaluer(`(() => {
    const t = (s) => document.querySelector(s);
    const pages = [...document.querySelectorAll('img[data-index]')];
    const pagesSrc = pages.filter((i) => i.getAttribute('src'));
    const decodees = pages.filter((i) => i.complete && i.naturalWidth > 0);
    const actif = document.querySelector('.rail-tuile.active');
    return {
      titre: (t('.reader-title') || {}).textContent,
      page: (t('.reader-progress') || {}).getAttribute?.('aria-valuenow'),
      total: (t('.reader-progress') || {}).getAttribute?.('aria-valuemax'),
      mounted: pages.length,
      avecSrc: pagesSrc.length,
      decodees: decodees.length,
      bandeScroll: Math.round(scrollY || 0),
      railActive: actif ? actif.textContent.trim() : null,
      railVisible: !!t('.rail'),
      zoom: (t('.zoom') || {}).textContent,
      signet: (() => {
        const b = [...document.querySelectorAll('.reader-bar .seg-btn')].find((x) => /ig[n]?et/i.test(x.textContent));
        return b ? { texte: b.textContent.trim(), pressed: b.getAttribute('aria-pressed') } : null;
      })(),
      plein: !!document.fullscreenElement,
    };
  })()`);

const clicLabel = async (label) => evaluer(`(() => {
  const b = [...document.querySelectorAll('button')].find((x) => x.getAttribute('aria-label') === ${JSON.stringify(label)});
  if (!b) return 'absent';
  b.click();
  return 'clic';
})()`);

const resultats = [];
const noter = (nom, avant, apres, verdict) => {
  resultats.push({ nom, verdict, avant, apres });
  console.log(`${verdict === 'OK' ? 'OK  ' : 'KO  '} ${nom} | ${JSON.stringify(avant)} -> ${JSON.stringify(apres)}`);
};

// Lecteur ouvert ?
if (!(await evaluer(`!!document.querySelector('.reader-bar')`))) {
  console.error('Pas de lecteur ouvert');
  process.exit(1);
}

const e0 = await etat();
console.log('initial', JSON.stringify(e0));

// 1. page suivante
await clicLabel('Page suivante');
await pause(900);
const e1 = await etat();
noter('page suivante', { page: e0.page, rail: e0.railActive }, { page: e1.page, rail: e1.railActive }, e1.page !== e0.page ? 'OK' : 'KO');

// 2. page précédente
await clicLabel('Page précédente');
await pause(900);
const e2 = await etat();
noter('page précédente', { page: e1.page }, { page: e2.page }, e2.page === e0.page ? 'OK' : 'KO');

// 3. rail : cliquer tuile 5
const clicRail = await evaluer(`(() => {
  const t = [...document.querySelectorAll('.rail-tuile')].find((x) => x.getAttribute('aria-label') === 'Aller à la page 5');
  if (!t) return 'absent';
  t.click();
  return 'clic';
})()`);
await pause(1200);
const e3 = await etat();
noter(`rail -> page 5 (${clicRail})`, { page: e2.page, rail: e2.railActive }, { page: e3.page, rail: e3.railActive }, e3.page === '5' ? 'OK' : 'KO');

// 4. zoom : curseur
const zoomAvant = await evaluer(`document.querySelector('.zoom-range, input[type=range]')?.value`);
const zoomChange = await evaluer(`(() => {
  const r = [...document.querySelectorAll('input[type=range]')].find((i) => i.max === '200' || /zoom/i.test(i.getAttribute('aria-label') || ''));
  if (!r) return 'absent';
  const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
  set.call(r, '150');
  r.dispatchEvent(new Event('input', { bubbles: true }));
  r.dispatchEvent(new Event('change', { bubbles: true }));
  return 'valeur=' + r.value;
})()`);
await pause(1200);
const e4 = await etat();
noter(`zoom 100->150 (${zoomChange})`, { zoom: e3.zoom, range: zoomAvant }, { zoom: e4.zoom }, e4.zoom === '150%' ? 'OK' : 'KO');
// remettre
await evaluer(`(() => {
  const r = [...document.querySelectorAll('input[type=range]')].find((i) => i.max === '200' || /zoom/i.test(i.getAttribute('aria-label') || ''));
  if (!r) return 'absent';
  const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
  set.call(r, '100');
  r.dispatchEvent(new Event('input', { bubbles: true }));
  return 'remis';
})()`);
await pause(800);

// 5. toggle rail
const e5a = await etat();
const toggleRail = await evaluer(`(() => {
  const b = [...document.querySelectorAll('button')].find((x) => /aper[çc]us/i.test(x.getAttribute('aria-label') || ''));
  if (!b) return 'absent';
  b.click();
  return b.getAttribute('aria-label');
})()`);
await pause(700);
const e5 = await etat();
noter(`masquer rail (${toggleRail})`, { visible: e5a.railVisible }, { visible: e5.railVisible }, e5a.railVisible !== e5.railVisible ? 'OK' : 'KO');
// remettre
await evaluer(`(() => {
  const b = [...document.querySelectorAll('button')].find((x) => /aper[çc]us/i.test(x.getAttribute('aria-label') || ''));
  if (b) b.click();
})()`);
await pause(700);

// 6. signet
const e6a = await etat();
const sb = await evaluer(`(() => {
  const b = [...document.querySelectorAll('.reader-bar .seg-btn')].find((x) => /ignet/i.test(x.textContent));
  if (!b) return 'absent';
  b.click();
  return 'clic';
})()`);
await pause(1200);
const e6 = await etat();
noter(`signet (${sb})`, e6a.signet, e6.signet, e6a.signet && e6.signet && e6a.signet.pressed !== e6.signet.pressed ? 'OK' : 'KO');
// remettre
await evaluer(`(() => {
  const b = [...document.querySelectorAll('.reader-bar .seg-btn')].find((x) => /ignet/i.test(x.textContent));
  if (b) b.click();
})()`);
await pause(1000);

// 7. plein écran (nécessite un geste utilisateur : mesurer l'appel seulement)
const plein = await evaluer(`(async () => {
  const b = [...document.querySelectorAll('.reader-bar .seg-btn')].find((x) => x.textContent.trim() === '⤢');
  if (!b) return 'absent';
  b.click();
  await new Promise((r) => setTimeout(r, 600));
  return !!document.fullscreenElement ? 'plein' : 'refuse(pas de geste)';
})()`);
await pause(500);
const e7 = await etat();
noter(`plein écran (${plein})`, { plein: false }, { plein: e7.plein }, e7.plein ? 'OK' : 'KO-geste');

// 8. chapitre précédent/suivant via select
const e8a = await etat();
const nbOptions = await evaluer(`document.querySelectorAll('.reader-bar select option').length`);
noter('sélecteur de chapitres', { titre: e8a.titre }, { options: nbOptions }, nbOptions > 1 ? 'OK' : 'KO');

// 9. revenir au début
await clicLabel('Revenir au début du chapitre');
await pause(1000);
const e9 = await etat();
noter('retour au début', { page: e8a.page }, { page: e9.page }, e9.page === '1' ? 'OK' : 'KO');

console.log('\n=== RESUME ===');
console.log(JSON.stringify(resultats, null, 1));
process.exit(0);
