/**
 * Pilote — paramètres (2/3) : renommage de catégorie par blur réel, couleur de
 * catégorie, fréquence de veille (valeurs valides), texte détaillé de la section
 * « Mises à jour ». Les catégories de test sont nettoyées à la fin.
 */
import { connecter, pause, reinitialiser, allerAOnglet, jusqua } from './client.mjs';

const session = await connecter();
const { evaluer, envoyer } = session;
const resultats = [];
const noter = (nom, detail, ok) => {
  resultats.push({ nom, verdict: ok ? 'OK' : 'KO', detail });
  console.log(`${ok ? 'OK  ' : 'KO  '} ${nom} | ${JSON.stringify(detail).slice(0, 400)}`);
};
const cats = () => evaluer(`window.__TAURI_INTERNALS__.invoke('list_categories')`);

await reinitialiser(session);
await allerAOnglet(evaluer, 'Paramètres');
await jusqua(evaluer, `document.querySelectorAll('section').length > 5`, { delai: 60000, quoi: 'les réglages' });
await pause(2200);

// -------------------------------------------------- catégories : renommage
const ajouterCat = (nom) =>
  evaluer(`(() => {
    const i = [...document.querySelectorAll('input')].find((x) => (x.placeholder || '').includes('Nouvelle catégorie'));
    if (!i) return 'champ introuvable';
    const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
    set.call(i, ${JSON.stringify(nom)});
    i.dispatchEvent(new Event('input', { bubbles: true }));
    const b = [...document.querySelectorAll('button')].find((x) => x.textContent.trim() === 'Ajouter' && !x.disabled);
    if (!b) return 'bouton Ajouter absent';
    b.click();
    return 'ajouté';
  })()`);

const avant = await cats();
await ajouterCat('Pilote R2');
await pause(1500);
const apresAjout = await cats();
noter('ajout de la catégorie de test', { ids: apresAjout.map((c) => c.name) }, apresAjout.length === avant.length + 1);

const saisi = await evaluer(`(() => {
  const i = [...document.querySelectorAll('input.cat-name')].find((x) => x.value === 'Pilote R2');
  if (!i) return null;
  i.focus();
  const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
  set.call(i, 'Pilote R2 renommée');
  i.dispatchEvent(new Event('input', { bubbles: true }));
  return i.value;
})()`);
// blur réel : cliquer ailleurs (un vrai focusout, celui sur lequel React écoute)
await envoyer('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 60, y: 20 });
await envoyer('Input.dispatchMouseEvent', { type: 'mousePressed', x: 60, y: 20, button: 'left', clickCount: 1 });
await envoyer('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 60, y: 20, button: 'left', clickCount: 1 });
await pause(2200);
const apresBlur = await cats();
const renomme = apresBlur.find((c) => c.name === 'Pilote R2 renommée' || c.name === 'Pilote R2');
noter('renommage par blur réel', { saisi, resultat: renomme ? { id: renomme.id, name: renomme.name } : null }, renomme?.name === 'Pilote R2 renommée');

// couleur : cliquer le 3e swatch de la ligne
const couleurAvant = renomme?.color;
const swatch = await evaluer(`(() => {
  const ligne = [...document.querySelectorAll('li.cat-row')].find((l) => l.querySelector('.cat-name')?.value === ${JSON.stringify(renomme?.name ?? 'Pilote R2 renommée')});
  if (!ligne) return 'ligne introuvable';
  const s = ligne.querySelectorAll('.cat-swatch')[2];
  if (!s) return 'swatch introuvable';
  s.click();
  return { couleurAvant: ${JSON.stringify(couleurAvant ?? null)}, label: s.getAttribute('aria-label'), pressed: s.getAttribute('aria-pressed') };
})()`);
await pause(1500);
const apresCouleur = await cats();
const c3 = apresCouleur.find((c) => c.name === (renomme?.name ?? 'Pilote R2 renommée'));
noter('couleur de catégorie', { swatch, avant: couleurAvant, apres: c3?.color }, c3?.color !== couleurAvant);

// suppression de la catégorie de test
const suppr = await evaluer(`(() => {
  const ligne = [...document.querySelectorAll('li.cat-row')].find((l) => (l.querySelector('.cat-name')?.value || '').startsWith('Pilote R2'));
  if (!ligne) return 'ligne introuvable';
  const b = [...ligne.querySelectorAll('button')].find((x) => x.textContent.trim() === 'Supprimer');
  if (!b) return 'bouton Supprimer introuvable';
  b.click();
  return 'cliqué';
})()`);
await pause(1800);
const apresSuppr = await cats();
noter('suppression de la catégorie de test', { suppr, noms: apresSuppr.map((c) => c.name) }, apresSuppr.length === avant.length);

// ------------------------------------------------------ veille : fréquence
const choisirSelect = (labelText, value) =>
  evaluer(`(() => {
    const lbl = [...document.querySelectorAll('label')].find((l) => (l.innerText || '').startsWith(${JSON.stringify(labelText)}));
    const sel = lbl && (lbl.control || (lbl.htmlFor && document.getElementById(lbl.htmlFor)));
    if (!sel) return 'select introuvable';
    const set = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set;
    set.call(sel, ${JSON.stringify(value)});
    sel.dispatchEvent(new Event('change', { bubbles: true }));
    return sel.value;
  })()`);
const plan = () => evaluer(`window.__TAURI_INTERNALS__.invoke('reglages_planificateur')`);

const f1 = await choisirSelect('Fréquence', '10800');
await pause(1500);
const p1 = await plan();
noter('veille : fréquence 1 h -> 3 h', { choisi: f1, periode_s: p1.periode_s }, p1.periode_s === 10800);
await choisirSelect('Fréquence', '3600');
await pause(1500);
const p2 = await plan();
noter('veille : fréquence restaurée', { periode_s: p2.periode_s }, p2.periode_s === 3600);

// ------------------------------------------------------ section mises à jour
const maj = await evaluer(`(() => {
  const s = [...document.querySelectorAll('section')].find((x) => /Mises à jour/.test((x.querySelector('h2') || {}).textContent || ''));
  if (!s) return null;
  return { texte: s.innerText.replace(/\\n/g, ' | '), controles: [...s.querySelectorAll('button, input[type=checkbox]')].map((e) => ({ t: e.textContent.trim() || null, checked: e.checked, label: e.getAttribute('aria-label') })) };
})()`);
console.log('mises à jour :', JSON.stringify(maj, null, 1));

console.log('\n=== RESUME ===');
for (const x of resultats) console.log(`${x.verdict}\t${x.nom}`);
process.exit(0);
