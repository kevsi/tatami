/**
 * Pilote — Paramètres (1/3) : apparence, contenu, réseau, taille de page,
 * veille, notifications, catégories, catalogues affichés, état des sources,
 * recherche de mise à jour.
 *
 * Tout est **remis dans son état d'origine** à la fin ; les mesures portent sur
 * la valeur lue avant / après et sur le stockage (localStorage ou Rust).
 */
import { connecter, pause, reinitialiser, allerAOnglet, jusqua } from './client.mjs';

const session = await connecter();
const { evaluer } = session;
const resultats = [];
const noter = (nom, detail, ok) => {
  resultats.push({ nom, verdict: ok ? 'OK' : 'KO', detail });
  console.log(`${ok ? 'OK  ' : 'KO  '} ${nom} | ${JSON.stringify(detail).slice(0, 360)}`);
};

const lirePrefs = () =>
  evaluer(`({
    contentRating: localStorage.getItem('tatami.contentRating'),
    listTimeout: localStorage.getItem('tatami.listTimeout'),
    pageSize: localStorage.getItem('tatami.pageSize'),
    sources: (localStorage.getItem('tatami.enabledSources') || '').slice(0, 80),
    theme: document.documentElement.getAttribute('data-theme') || document.documentElement.className,
    fond: getComputedStyle(document.body).backgroundColor,
  })`);

const choisirSelect = (labelText, value) =>
  evaluer(`(() => {
    const lbl = [...document.querySelectorAll('label')].find((l) => (l.innerText || '').replace(/\\s+/g, ' ').trim().startsWith(${JSON.stringify(labelText)}));
    let sel = lbl && (lbl.control || document.getElementById(lbl.htmlFor));
    if (!sel) {
      sel = [...document.querySelectorAll('select')].find((s) => {
        const lab = s.closest('label') || (s.id && document.querySelector('label[for="' + s.id + '"]'));
        return lab && (lab.innerText || '').includes(${JSON.stringify(labelText)});
      });
    }
    if (!sel) sel = [...document.querySelectorAll('select')].find((s) => s.getAttribute('aria-label') === ${JSON.stringify(labelText)});
    if (!sel) return 'select introuvable';
    const set = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set;
    set.call(sel, ${JSON.stringify(value)});
    sel.dispatchEvent(new Event('change', { bubbles: true }));
    return sel.value;
  })()`);

await reinitialiser(session);
await allerAOnglet(evaluer, 'Paramètres');
await jusqua(evaluer, `document.querySelectorAll('section').length > 5`, { delai: 60000, quoi: 'les réglages' });
await pause(2500);

const prefs0 = await lirePrefs();
console.log('préférences initiales :', JSON.stringify(prefs0));

// ---------------------------------------------------------------- Apparence
const themeAvant = await evaluer(`(document.querySelector('select') || {}).value`);
const apparenceAvant = await evaluer(`(() => {
  const s = [...document.querySelectorAll('select')].find((x) => [...x.options].some((o) => /sombre/i.test(o.textContent)));
  return s ? s.value : null;
})()`);
const clair = await choisirSelect('Apparence', 'clair');
await pause(1500);
const p1 = await lirePrefs();
noter('apparence sombre -> clair', { avant: apparenceAvant, choisi: clair, theme: p1.theme, fond: p1.fond }, p1.fond !== prefs0.fond);
await choisirSelect('Apparence', apparenceAvant ?? 'sombre');
await pause(1200);
const p2 = await lirePrefs();
noter('apparence restaurée', { theme: p2.theme, fond: p2.fond }, p2.fond === prefs0.fond);

// ------------------------------------------------------------------ Contenu
const contenuAvant = await evaluer(`(() => {
  const s = [...document.querySelectorAll('select')].find((x) => [...x.options].some((o) => /suggestif|SUGGESTIVE|Tout/i.test(o.textContent)));
  return s ? { valeur: s.value, options: [...s.options].map((o) => o.value + '=' + o.textContent.trim()) } : null;
})()`);
const c1 = await choisirSelect('Contenu affiché', 'SAFE');
await pause(1200);
const p3 = await lirePrefs();
noter('contenu SUGGESTIVE -> SAFE', { avant: contenuAvant, choisi: c1, stocke: p3.contentRating }, p3.contentRating === 'SAFE');
await choisirSelect('Contenu affiché', contenuAvant?.valeur ?? 'SUGGESTIVE');
await pause(1000);
noter('contenu restauré', { stocke: (await lirePrefs()).contentRating }, (await lirePrefs()).contentRating === (contenuAvant?.valeur ?? 'SUGGESTIVE'));

// ------------------------------------------------------------------- Réseau
const r1 = await choisirSelect("Délai avant abandon", '120');
await pause(1200);
noter('réseau 60 -> 120 s', { choisi: r1, stocke: (await lirePrefs()).listTimeout }, (await lirePrefs()).listTimeout === '120');
await choisirSelect("Délai avant abandon", '60');
await pause(1000);

// ------------------------------------------------------- Taille de page
const t1 = await choisirSelect('Nombre de webtoons par page', '48');
await pause(1000);
noter('taille de page 24 -> 48', { choisi: t1, stocke: (await lirePrefs()).pageSize }, (await lirePrefs()).pageSize === '48');
await choisirSelect('Nombre de webtoons par page', '24');
await pause(800);

// -------------------------------------------------------------------- Veille
const plan0 = await evaluer(`window.__TAURI_INTERNALS__.invoke('reglages_planificateur')`);
const freq = await choisirSelect('Fréquence', '7200');
await pause(1500);
const plan1 = await evaluer(`window.__TAURI_INTERNALS__.invoke('reglages_planificateur')`);
noter('veille : fréquence 3600 -> 7200', { avant: plan0, choisi: freq, apres: plan1 }, JSON.stringify(plan0) !== JSON.stringify(plan1));
await choisirSelect('Fréquence', '3600');
await pause(1200);
const plan2 = await evaluer(`window.__TAURI_INTERNALS__.invoke('reglages_planificateur')`);
noter('veille : fréquence restaurée', { apres: plan2 }, JSON.stringify(plan2) === JSON.stringify(plan0));

// deux champs numériques
const changerNombre = (labelText, valeur) =>
  evaluer(`(() => {
    const i = [...document.querySelectorAll('input[type=number]')].find((x) => {
      const lab = x.closest('label') || (x.id && document.querySelector('label[for="' + x.id + '"]'));
      return lab && (lab.innerText || '').includes(${JSON.stringify(labelText)});
    }) || [...document.querySelectorAll('input[type=number]')].find((x) => x.getAttribute('aria-label') === ${JSON.stringify(labelText)});
    if (!i) return 'champ introuvable';
    const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
    set.call(i, ${JSON.stringify(String(valeur))});
    i.dispatchEvent(new Event('input', { bubbles: true }));
    i.dispatchEvent(new Event('change', { bubbles: true }));
    i.dispatchEvent(new FocusEvent('blur', { bubbles: true }));
    return i.value;
  })()`);
const n1 = await changerNombre('Favoris vérifiés par passage', 100);
await pause(1500);
const plan3 = await evaluer(`window.__TAURI_INTERNALS__.invoke('reglages_planificateur')`);
noter('veille : favoris par passage 200 -> 100', { saisie: n1, apres: plan3 }, JSON.stringify(plan3).includes('100'));
await changerNombre('Favoris vérifiés par passage', 200);
await pause(1500);
const plan4 = await evaluer(`window.__TAURI_INTERNALS__.invoke('reglages_planificateur')`);
noter('veille : favoris restauré', { apres: plan4 }, JSON.stringify(plan4) === JSON.stringify(plan0));

// ------------------------------------------------------------- Notifications
const notif0 = await evaluer(`(() => {
  const c = [...document.querySelectorAll('input[type=checkbox]')].find((x) => /Prévenir quand un passage/i.test((x.closest('label') || x.parentElement).innerText));
  return c ? c.checked : null;
})()`);
await evaluer(`(() => {
  const c = [...document.querySelectorAll('input[type=checkbox]')].find((x) => /Prévenir quand un passage/i.test((x.closest('label') || x.parentElement).innerText));
  if (c) c.click();
})()`);
await pause(900);
const notif1 = await evaluer(`(() => {
  const c = [...document.querySelectorAll('input[type=checkbox]')].find((x) => /Prévenir quand un passage/i.test((x.closest('label') || x.parentElement).innerText));
  return c ? c.checked : null;
})()`);
noter('notifications : bascule', { avant: notif0, apres: notif1 }, notif0 !== notif1);
await evaluer(`(() => {
  const c = [...document.querySelectorAll('input[type=checkbox]')].find((x) => /Prévenir quand un passage/i.test((x.closest('label') || x.parentElement).innerText));
  if (c) c.click();
})()`);
await pause(800);

// ---------------------------------------------------------------- Catégories
const cats0 = await evaluer(`window.__TAURI_INTERNALS__.invoke('list_categories')`);
const ajouterCat = (nom) =>
  evaluer(`(() => {
    const i = [...document.querySelectorAll('input[type=text], input:not([type])')].find((x) => /Nouvelle catégorie/i.test(x.getAttribute('aria-label') || x.placeholder || (x.closest('label') || {}).innerText || ''));
    if (!i) return 'champ introuvable';
    const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
    set.call(i, ${JSON.stringify(nom)});
    i.dispatchEvent(new Event('input', { bubbles: true }));
    const b = [...document.querySelectorAll('button')].find((x) => x.textContent.trim() === 'Ajouter' && !x.disabled);
    if (!b) return 'bouton Ajouter désactivé';
    b.click();
    return 'ajouté';
  })()`);
const a1 = await ajouterCat('Pilote A');
await pause(1500);
const a2 = await ajouterCat('Pilote B');
await pause(1500);
const cats1 = await evaluer(`window.__TAURI_INTERNALS__.invoke('list_categories')`);
noter('catégories : ajout de deux', { avant: cats0.length, ajouts: [a1, a2], apres: cats1.length, noms: cats1.map((c) => c.name) }, cats1.length === cats0.length + 2);

// renommer A -> A2 (champ « Nom de la catégorie … » de la ligne)
const renam = await evaluer(`(() => {
  const i = [...document.querySelectorAll('input')].find((x) => (x.getAttribute('aria-label') || '').startsWith('Nom de la catégorie') && x.value.includes('Pilote A'));
  if (!i) return 'champ introuvable';
  const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
  set.call(i, 'Pilote A2');
  i.dispatchEvent(new Event('input', { bubbles: true }));
  i.dispatchEvent(new Event('change', { bubbles: true }));
  i.dispatchEvent(new FocusEvent('blur', { bubbles: true }));
  return i.value;
})()`);
await pause(1800);
const cats2 = await evaluer(`window.__TAURI_INTERNALS__.invoke('list_categories')`);
noter('catégories : renommage', { saisie: renam, noms: cats2.map((c) => c.name) }, cats2.some((c) => c.name === 'Pilote A2'));

// réordonner : flèche bas sur la première des deux
const ordreAvant = cats2.map((c) => c.name);
const reorder = await evaluer(`(() => {
  const ligne = [...document.querySelectorAll('input')].find((x) => (x.getAttribute('aria-label') || '').startsWith('Nom de la catégorie') && x.value === 'Pilote A2');
  if (!ligne) return 'ligne introuvable';
  const bloc = ligne.closest('li, .cat-row, .categorie, div');
  const b = bloc && [...bloc.querySelectorAll('button')].find((x) => x.textContent.trim() === '↓' && !x.disabled);
  if (!b) return 'flèche ↓ indisponible';
  b.click();
  return 'cliqué';
})()`);
await pause(1800);
const cats3 = await evaluer(`window.__TAURI_INTERNALS__.invoke('list_categories')`);
noter('catégories : réordonnancement', { reorder, avant: ordreAvant, apres: cats3.map((c) => c.name) }, JSON.stringify(ordreAvant) !== JSON.stringify(cats3.map((c) => c.name)));

// supprimer les deux catégories de test
const supprimerCat = (nom) =>
  evaluer(`(() => {
    const ligne = [...document.querySelectorAll('input')].find((x) => (x.getAttribute('aria-label') || '').startsWith('Nom de la catégorie') && x.value === ${JSON.stringify(nom)});
    if (!ligne) return 'ligne introuvable';
    const bloc = ligne.closest('li, .cat-row, .categorie, div');
    const b = bloc && [...bloc.querySelectorAll('button')].find((x) => x.textContent.trim() === 'Supprimer');
    if (!b) return 'bouton Supprimer introuvable';
    b.click();
    return 'cliqué';
  })()`);
const d1 = await supprimerCat('Pilote A2');
await pause(1500);
const d2 = await supprimerCat('Pilote B');
await pause(1500);
const cats4 = await evaluer(`window.__TAURI_INTERNALS__.invoke('list_categories')`);
noter('catégories : suppression (retour à l’état initial)', { actions: [d1, d2], noms: cats4.map((c) => c.name) }, cats4.length === cats0.length);

// --------------------------------------------------- Catalogues affichés
const chip = await evaluer(`(() => {
  const b = [...document.querySelectorAll('button[aria-pressed]')].find((x) => x.textContent.trim() === 'MANGASIGINAGI');
  if (!b) return 'chip introuvable';
  const avant = b.getAttribute('aria-pressed');
  b.click();
  return avant;
})()`);
await pause(1500);
const chip1 = await evaluer(`(() => {
  const b = [...document.querySelectorAll('button[aria-pressed]')].find((x) => x.textContent.trim() === 'MANGASIGINAGI');
  return { pressed: b.getAttribute('aria-pressed'), sources: (localStorage.getItem('tatami.enabledSources') || '').slice(0, 60) };
})()`);
noter('catalogues affichés : source décochée', { avant: chip, apres: chip1 }, chip1.pressed !== chip);
await evaluer(`(() => {
  const b = [...document.querySelectorAll('button[aria-pressed]')].find((x) => x.textContent.trim() === 'MANGASIGINAGI');
  if (b) b.click();
})()`);
await pause(1500);
const chip2 = await evaluer(`(() => {
  const b = [...document.querySelectorAll('button[aria-pressed]')].find((x) => x.textContent.trim() === 'MANGASIGINAGI');
  return b.getAttribute('aria-pressed');
})()`);
noter('catalogues affichés : source recochée', { apres: chip2 }, chip2 === chip);

// ------------------------------------------------------- État des sources
const etatSources = await evaluer(`(() => {
  const s = [...document.querySelectorAll('section')].find((x) => /État des sources/.test((x.querySelector('h2') || {}).textContent || ''));
  return s ? { texte: s.innerText.replace(/\\n/g, ' | ').slice(0, 260), lignes: s.querySelectorAll('tbody tr').length, codes: [...s.querySelectorAll('.code-list code')].map((c) => c.textContent) } : null;
})()`);
console.log('état des sources :', JSON.stringify(etatSources));

// ------------------------------------------------- Recherche de mise à jour
const majAvant = await evaluer(`(() => {
  const s = [...document.querySelectorAll('section')].find((x) => /Mises à jour/.test((x.querySelector('h2') || {}).textContent || ''));
  return s ? s.innerText.replace(/\\n/g, ' | ').slice(0, 200) : null;
})()`);
await evaluer(`(() => {
  const b = [...document.querySelectorAll('button')].find((x) => /Rechercher des mises à jour/i.test(x.textContent));
  if (b) b.click();
})()`);
await pause(8000);
const majApres = await evaluer(`(() => {
  const s = [...document.querySelectorAll('section')].find((x) => /Mises à jour/.test((x.querySelector('h2') || {}).textContent || ''));
  return s ? s.innerText.replace(/\\n/g, ' | ').slice(0, 300) : null;
})()`);
noter('recherche de mise à jour', { avant: majAvant, apres: majApres }, !!majApres && majApres !== majAvant);

console.log('\n=== RESUME ===');
for (const x of resultats) console.log(`${x.verdict}\t${x.nom}`);
process.exit(0);
