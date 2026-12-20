/** Inventaire structuré de l'écran Paramètres (lecture seule). */
import { connecter, pause, reinitialiser, allerAOnglet, jusqua } from './client.mjs';

const session = await connecter();
const { evaluer } = session;

await reinitialiser(session);
await allerAOnglet(evaluer, 'Paramètres');
await jusqua(evaluer, `document.querySelectorAll('section').length > 5`, { delai: 60000, quoi: 'les sections de réglages' });
await pause(2500);

const inventaire = await evaluer(`(() => {
  const t = (e) => (e.textContent || '').replace(/\\s+/g, ' ').trim();
  const sections = [...document.querySelectorAll('section')].map((s) => {
    const titre = t(s.querySelector('h2, h3') || { textContent: '(sans titre)' });
    const champs = [...s.querySelectorAll('input, select, textarea')].map((i) => ({
      tag: i.tagName.toLowerCase(),
      type: i.type,
      id: i.id || null,
      label: i.getAttribute('aria-label') || (i.closest('label') ? t(i.closest('label')).slice(0, 60) : null)
        || (i.id ? (document.querySelector('label[for="' + i.id + '"]') ? t(document.querySelector('label[for="' + i.id + '"]')).slice(0, 60) : null) : null),
      valeur: i.type === 'checkbox' ? i.checked : String(i.value).slice(0, 40),
      options: i.tagName === 'SELECT' ? i.options.length : undefined,
    }));
    const boutons = [...s.querySelectorAll('button')].map((b) => ({
      texte: t(b).slice(0, 40),
      label: b.getAttribute('aria-label'),
      pressed: b.getAttribute('aria-pressed'),
      disabled: b.disabled,
    }));
    return { titre: titre.slice(0, 60), champs, boutons: boutons.slice(0, 14), boutonsN: boutons.length };
  });
  return { sections };
})()`);

for (const s of inventaire.sections) {
  console.log(`\n## ${s.titre}`);
  for (const c of s.champs) console.log(`   [${c.tag}${c.type !== 'text' ? '/' + c.type : ''}] ${c.label ?? c.id ?? '?'} = ${JSON.stringify(c.valeur)}${c.options ? ` (${c.options} options)` : ''}`);
  for (const b of s.boutons) console.log(`   <btn> ${b.texte || b.label}${b.pressed !== null ? ` [pressed=${b.pressed}]` : ''}${b.disabled ? ' [disabled]' : ''}`);
  if (s.boutonsN > s.boutons.length) console.log(`   … ${s.boutonsN - s.boutons.length} autres boutons`);
}
process.exit(0);
