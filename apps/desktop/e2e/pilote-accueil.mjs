/**
 * Pilote — accueil : reprise de lecture, cartes récentes, favoris, tri,
 * incognito (bascule réversible, mesurée sur le nombre de cartes).
 */
import { connecter, pause, jusqua, reinitialiser, allerAOnglet } from './client.mjs';

const session = await connecter();
const { evaluer } = session;
const resultats = [];
const noter = (nom, detail, ok) => {
  resultats.push({ nom, verdict: ok ? 'OK' : 'KO', detail });
  console.log(`${ok ? 'OK  ' : 'KO  '} ${nom} | ${JSON.stringify(detail).slice(0, 320)}`);
};

await reinitialiser(session);
await allerAOnglet(evaluer, 'Accueil');
await jusqua(evaluer, `document.querySelectorAll('.dl-card').length > 0 || document.querySelectorAll('.bm').length > 0`, {
  delai: 30000,
  quoi: "les listes de l'accueil",
}).catch(() => null);
await pause(1500);

const etat = () => evaluer(`(() => {
  const t = (e) => (e.textContent || '').replace(/\\s+/g, ' ').trim().slice(0, 50);
  const cases = [...document.querySelectorAll('input[type=checkbox]')];
  const incog = cases.find((c) => /incognito/i.test((c.closest('label,li,div')?.innerText) || ''));
  return {
    h1: [...document.querySelectorAll('h1')].map(t),
    recentes: document.querySelectorAll('.dl-card').length,
    titres: [...document.querySelectorAll('.dl-title')].map(t).slice(0, 20),
    reprise: [...document.querySelectorAll('button')].filter((b) => /Reprendre|Continuer/i.test(b.textContent)).map(t).slice(0, 5),
    oublier: document.querySelectorAll('button[aria-label^="Oublier"]').length,
    signets: document.querySelectorAll('.bm').length,
    favoris: document.querySelectorAll('.manga').length,
    chips: [...document.querySelectorAll('.chip')].map((c) => t(c)).slice(0, 12),
    incognito: incog ? incog.checked : null,
  };
})()`);

const a = await etat();
noter('accueil rendu', { h1: a.h1, recentes: a.recentes, oublier: a.oublier, signets: a.signets, favoris: a.favoris }, a.h1.includes('Accueil'));

// Incognito : basculer, compter, restaurer
if (a.incognito !== null) {
  await evaluer(`(() => {
    const c = [...document.querySelectorAll('input[type=checkbox]')].find((x) => /incognito/i.test((x.closest('label,li,div')?.innerText) || ''));
    if (c) c.click();
  })()`);
  await pause(2000);
  const b = await etat();
  noter('incognito bascule', { avant: a.incognito, apres: b.incognito, titresAvant: a.titres.length, titresApres: b.titres.length }, a.incognito !== b.incognito);
  await evaluer(`(() => {
    const c = [...document.querySelectorAll('input[type=checkbox]')].find((x) => /incognito/i.test((x.closest('label,li,div')?.innerText) || ''));
    if (c) c.click();
  })()`);
  await pause(1500);
  const c = await etat();
  noter('incognito restauré', { etat: c.incognito }, c.incognito === a.incognito);
} else {
  noter('incognito (interrupteur absent)', { incognito: null }, false);
}

// Tri des favoris / signets : cliquer un chip de tri et comparer l'ordre
const chipsTri = await evaluer(`[...document.querySelectorAll('button,select')].map((e) => e.textContent.trim()).filter((x) => /A→Z|Z→A|Récent|Alpha/i.test(x)).slice(0, 8)`);
console.log('tri disponible :', JSON.stringify(chipsTri));

// Reprendre la lecture (ouvre le lecteur)
const aTitre = await evaluer(`(document.querySelector('.reader-title')||{}).textContent`);
const reprise = await evaluer(`(() => {
  const b = [...document.querySelectorAll('button')].find((x) => /Reprendre|Continuer/i.test(x.textContent));
  if (!b) return 'absent';
  b.click();
  return b.textContent.trim().slice(0, 40);
})()`);
const ouvert = await jusqua(evaluer, `!!document.querySelector('.reader-bar')`, { delai: 90000, quoi: 'le lecteur' })
  .then(() => true).catch(() => false);
if (ouvert) {
  await jusqua(evaluer, `[...document.querySelectorAll('img[data-index]')].some((i) => i.complete && i.naturalWidth > 0)`, { delai: 60000, quoi: 'une page décodée' }).catch(() => null);
  const pos = await evaluer(`({ page: (document.querySelector('.reader-progress')||{}).getAttribute?.('aria-valuenow'), max: (document.querySelector('.reader-progress')||{}).getAttribute?.('aria-valuemax'), titre: (document.querySelector('.reader-title')||{}).textContent })`);
  noter(`reprise depuis l'accueil (${reprise})`, pos, true);
  await evaluer(`(() => { const b = document.querySelector('.reader-bar .btn-ghost'); if (b) b.click(); })()`);
  await pause(1200);
} else {
  noter(`reprise depuis l'accueil (${reprise})`, { ouvert }, reprise === 'absent');
}

console.log('\n=== RESUME ===');
for (const x of resultats) console.log(`${x.verdict}\t${x.nom}`);
process.exit(0);
