/**
 * Pilote — Téléchargements : lecture hors ligne, liste des chapitres d'un
 * téléchargement, dialogues de suppression (ouverts puis **annulés** : aucun
 * fichier n'est supprimé).
 */
import { connecter, pause, reinitialiser, allerAOnglet, jusqua } from './client.mjs';

const session = await connecter();
const { evaluer, envoyer } = session;
const resultats = [];
const noter = (nom, detail, ok) => {
  resultats.push({ nom, verdict: ok ? 'OK' : 'KO', detail });
  console.log(`${ok ? 'OK  ' : 'KO  '} ${nom} | ${JSON.stringify(detail).slice(0, 400)}`);
};
const touche = async (key, code, keyCode) => {
  await envoyer('Input.dispatchKeyEvent', { type: 'keyDown', key, code, windowsVirtualKeyCode: keyCode });
  await envoyer('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: keyCode });
};

await reinitialiser(session);
await allerAOnglet(evaluer, 'Téléchargements');
await jusqua(evaluer, `document.querySelectorAll('.dl-card').length > 0`, { delai: 60000, quoi: 'les cartes' });
await pause(2000);

const nb = await evaluer(`document.querySelectorAll('.dl-card').length`);
const total = await evaluer(`(() => {
  const c = document.querySelector('.dl-card');
  return { titre: c.innerText.split('\\n')[0], meta: c.innerText.replace(/\\n/g, ' | ').slice(0, 140) };
})()`);
noter('liste des téléchargements', { cartes: nb, ...total }, nb > 0);

// 1. Lecture hors ligne (première carte, premier chapitre)
const titreAvant = await evaluer(`document.querySelector('.dl-card').innerText.split('\\n')[0]`);
await evaluer(`(() => {
  const c = document.querySelector('.dl-card');
  const b = [...c.querySelectorAll('button')].find((x) => x.textContent.trim() === 'Lire');
  if (b) b.click();
})()`);
const ouvert = await jusqua(evaluer, `!!document.querySelector('.reader-bar')`, { delai: 60000, quoi: 'le lecteur hors ligne' })
  .then(() => true)
  .catch(() => false);
if (!ouvert) {
  noter('lecture hors ligne', { titreAvant }, false);
} else {
  await jusqua(evaluer, `[...document.querySelectorAll('img[data-index]')].some((i) => i.complete && i.naturalWidth > 0)`, {
    delai: 60000,
    quoi: 'une page décodée',
  }).catch(() => null);
  await pause(1200);
  const etat = await evaluer(`(() => {
    const imgs = [...document.querySelectorAll('img[data-index]')];
    const srcs = imgs.map((i) => i.currentSrc || i.getAttribute('src')).filter(Boolean);
    return {
      titre: (document.querySelector('.reader-title') || {}).textContent,
      page: (document.querySelector('.reader-progress') || {}).getAttribute?.('aria-valuenow'),
      total: (document.querySelector('.reader-progress') || {}).getAttribute?.('aria-valuemax'),
      mountees: imgs.length,
      decodees: imgs.filter((i) => i.complete && i.naturalWidth > 0).length,
      scheme: srcs[0] ? srcs[0].split(':')[0] : null,
      exemple: srcs[0] ? srcs[0].slice(0, 90) : null,
    };
  })()`);
  noter(`lecture hors ligne (${titreAvant})`, etat, Number(etat.decodees) > 0);

  // page suivante pour vérifier que la pagination fonctionne hors ligne
  const p0 = await evaluer(`(document.querySelector('.reader-progress')||{}).getAttribute?.('aria-valuenow')`);
  await evaluer(`(() => {
    const b = [...document.querySelectorAll('button')].find((x) => x.getAttribute('aria-label') === 'Page suivante');
    if (b) b.click();
  })()`);
  await pause(1200);
  const p1 = await evaluer(`(document.querySelector('.reader-progress')||{}).getAttribute?.('aria-valuenow')`);
  noter('pagination hors ligne', { avant: p0, apres: p1 }, p1 !== p0);

  // fermer (Échap) — on mesure l'écran de retour sans le corriger
  await touche('Escape', 'Escape', 27);
  await pause(1500);
  const ferme = await evaluer(`!document.querySelector('.reader-bar')`);
  const retour = await evaluer(`(document.querySelector('h1')||{}).textContent`);
  resultats.push({
    nom: 'Échap ferme le lecteur hors ligne',
    verdict: ferme ? 'OK' : 'KO',
    detail: { ferme, ecranDeRetour: retour, attendu: 'Téléchargements' },
  });
  console.log(`${ferme ? 'OK  ' : 'KO  '} Échap ferme le lecteur hors ligne | écran de retour = ${retour}`);
}

// Retour à Téléchargements (le lecteur hors ligne ramène à l'accueil)
await allerAOnglet(evaluer, 'Téléchargements');
await jusqua(evaluer, `document.querySelectorAll('.dl-card').length > 0`, { delai: 60000, quoi: 'les cartes' });
await pause(1200);

// 2. Liste des chapitres d'un téléchargement
const cible = await evaluer(`(() => {
  const c = [...document.querySelectorAll('.dl-card')].find((x) => /Choisir un chapitre/.test(x.innerText));
  if (!c) return null;
  const b = [...c.querySelectorAll('button')].find((x) => /Choisir un chapitre/.test(x.textContent));
  b.click();
  return c.innerText.split('\\n')[0];
})()`);
await pause(1500);
const panneau = await evaluer(`(() => {
  const t = (e) => (e.textContent || '').replace(/\\s+/g, ' ').trim();
  const dl = [...document.querySelectorAll('dialog[open], [role=dialog], .modal, .drawer, .panneau')];
  return {
    boites: dl.map((d) => ({ cls: String(d.className), texte: t(d).slice(0, 240) })),
    boutons: [...document.querySelectorAll('button')].map((b) => t(b).slice(0, 30)).filter((x) => /chapitre|fermer|annuler|tout|premier|dernier/i.test(x)).slice(0, 12),
  };
})()`);
noter(`panneau de chapitres (${cible})`, panneau, !!cible);
await touche('Escape', 'Escape', 27);
await pause(1000);
const panneauFerme = await evaluer(`!document.querySelector('dialog[open], [role=dialog]')`);
noter('Échap referme le panneau', { ferme: panneauFerme }, panneauFerme);

// 3. Dialogue « Supprimer le chapitre lu » — ouvert puis annulé
const nettoyage = await evaluer(`(() => {
  const b = [...document.querySelectorAll('button')].find((x) => /Supprimer le chapitre lu/i.test(x.textContent));
  if (!b) return 'absent';
  const desactive = b.disabled;
  b.click();
  return desactive ? 'desactive' : 'ouvert';
})()`);
await pause(1200);
const dlg = await evaluer(`(() => {
  const d = document.querySelector('dialog[open], [role=dialog]');
  return d ? { texte: d.innerText.replace(/\\n/g, ' | ').slice(0, 220), boutons: [...d.querySelectorAll('button')].map((b) => b.textContent.trim()) } : null;
})()`);
noter(`dialogue de nettoyage (${nettoyage})`, dlg, !!dlg);
const annule = await evaluer(`(() => {
  const d = document.querySelector('dialog[open], [role=dialog]');
  if (!d) return 'pas de dialogue';
  const b = [...d.querySelectorAll('button')].find((x) => /Annuler/i.test(x.textContent));
  if (!b) return 'pas de bouton annuler';
  b.click();
  return 'annulé';
})()`);
await pause(900);
const encore = await evaluer(`!!document.querySelector('dialog[open], [role=dialog]')`);
noter(`annulation du nettoyage (${annule})`, { dialogueOuvert: encore }, annule === 'annulé' && !encore);

// 4. Dialogue « Supprimer » (tout le manga) — ouvert puis annulé
const sup = await evaluer(`(() => {
  const c = document.querySelector('.dl-card');
  const b = [...c.querySelectorAll('button')].find((x) => x.textContent.trim() === 'Supprimer');
  if (!b) return 'absent';
  b.click();
  return 'ouvert';
})()`);
await pause(1200);
const dlg2 = await evaluer(`(() => {
  const d = document.querySelector('dialog[open], [role=dialog]');
  return d ? { texte: d.innerText.replace(/\\n/g, ' | ').slice(0, 220), boutons: [...d.querySelectorAll('button')].map((b) => b.textContent.trim()) } : null;
})()`);
noter(`dialogue de suppression (${sup})`, dlg2, !!dlg2);
const annule2 = await evaluer(`(() => {
  const d = document.querySelector('dialog[open], [role=dialog]');
  if (!d) return 'pas de dialogue';
  const b = [...d.querySelectorAll('button')].find((x) => /Annuler/i.test(x.textContent));
  if (!b) return 'pas de bouton annuler';
  b.click();
  return 'annulé';
})()`);
await pause(900);
const encore2 = await evaluer(`!!document.querySelector('dialog[open], [role=dialog]')`);
const nbApres = await evaluer(`document.querySelectorAll('.dl-card').length`);
noter(`annulation de la suppression (${annule2})`, { dialogueOuvert: encore2, cartes: nbApres }, annule2 === 'annulé' && !encore2 && nbApres === nb);

console.log('\n=== RESUME ===');
for (const x of resultats) console.log(`${x.verdict}\t${x.nom}`);
process.exit(0);
