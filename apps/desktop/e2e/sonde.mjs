/**
 * Sonde jetable : décrit l'écran courant (texte, onglets, boutons, champs).
 * Usage : node e2e/sonde.mjs [expression]
 */
import { connecter, pause } from './client.mjs';

const session = await connecter();
const { evaluer } = session;

const expression = process.argv[2] ?? `(() => {
  const t = (el) => (el.textContent || '').replace(/\\s+/g, ' ').trim().slice(0, 60);
  return {
    url: location.href,
    titres: [...document.querySelectorAll('h1,h2,h3')].map(t).slice(0, 12),
    onglets: [...document.querySelectorAll('.tabs [role=tab], .tabs button')]
      .map((b) => ({ texte: t(b), selected: b.getAttribute('aria-selected'), label: b.getAttribute('aria-label') })),
    boutons: [...document.querySelectorAll('button')].slice(0, 60)
      .map((b) => ({ texte: t(b), label: b.getAttribute('aria-label'), cls: b.className })),
    champs: [...document.querySelectorAll('input,select,textarea')].slice(0, 30)
      .map((i) => ({ tag: i.tagName, type: i.type, label: i.getAttribute('aria-label'), ph: i.placeholder, val: i.value })),
    classes: [...new Set([...document.querySelectorAll('[class]')].map((e) => e.className).filter((c) => typeof c === 'string'))].slice(0, 40),
  };
})()`;

const r = await evaluer(expression);
console.log(JSON.stringify(r, null, 2));
await pause(300);
process.exit(0);
