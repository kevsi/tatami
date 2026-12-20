/** Vérif P4 : clic « Rechercher des mises à jour » → message « configuration
 *  absente » au lieu de « La vérification a échoué ». Vérifie aussi le journal
 *  d'erreur via `verifier_maj` invoqué en direct. */
import { connecter, pause, reinitialiser, allerAOnglet, jusqua } from './client.mjs';

const session = await connecter();
const { evaluer } = session;

await reinitialiser(session);
await allerAOnglet(evaluer, 'Paramètres');
await jusqua(evaluer, `[...document.querySelectorAll('h2')].some((h) => h.innerText.trim().toUpperCase() === 'MISES À JOUR')`, {
  delai: 60000,
  quoi: 'la section mises à jour',
});
await pause(2000);

const avant = await evaluer(`(() => {
  const s = [...document.querySelectorAll('section')].find((x) => (x.querySelector('h2') || {}).innerText?.trim().toUpperCase() === 'MISES À JOUR');
  return s ? s.innerText.replace(/\\n/g, ' | ') : null;
})()`);
console.log('section AVANT :', avant);

// Appel direct de la commande pour vérifier le code exact (rejet = charge utile ErreurMaj)
const etat = await evaluer(`(async () => {
  try {
    const r = await window.__TAURI_INTERNALS__.invoke('verifier_maj');
    return { ok: r };
  } catch (e) {
    return { erreur: e };
  }
})()`);
console.log('verifier_maj ->', JSON.stringify(etat));

await evaluer(`(() => {
  const s = [...document.querySelectorAll('section')].find((x) => (x.querySelector('h2') || {}).innerText?.trim().toUpperCase() === 'MISES À JOUR');
  const b = s && [...s.querySelectorAll('button')].find((x) => /Rechercher des mises à jour/i.test(x.textContent));
  if (b) b.click();
})()`);
await pause(6000);

const apres = await evaluer(`(() => {
  const s = [...document.querySelectorAll('section')].find((x) => (x.querySelector('h2') || {}).innerText?.trim().toUpperCase() === 'MISES À JOUR');
  return s ? { texte: s.innerText.replace(/\\n/g, ' | '), erreurs: [...s.querySelectorAll('.error')].map((e) => e.textContent) } : null;
})()`);
console.log('section APRÈS :', JSON.stringify(apres, null, 1));
process.exit(0);
