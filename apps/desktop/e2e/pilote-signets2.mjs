/** Signets de l'accueil : ?? Rouvrir ?? signet par signet, avec ??tat final (erreur affich??e ?). */
import { connecter, pause, reinitialiser, allerAOnglet, jusqua } from './client.mjs';

const session = await connecter();
const { evaluer } = session;

await reinitialiser(session);
await allerAOnglet(evaluer, 'Accueil');
await jusqua(evaluer, `document.querySelectorAll('.bm').length >= 1`, { delai: 30000, quoi: 'les signets' });
await pause(1200);

const liste = await evaluer(`[...document.querySelectorAll('.bm')].map((e, i) => ({
  i,
  texte: e.innerText.replace(/\\s+/g, ' ').slice(0, 100),
}))`);
console.log('signets :', JSON.stringify(liste, null, 1));

for (const s of liste) {
  const opened = await evaluer(`(() => {
    const el = document.querySelectorAll('.bm')[${s.i}];
    const b = el && [...el.querySelectorAll('button')].find((x) => /ouvrir/i.test(x.textContent));
    if (!b) return 'bouton introuvable';
    b.click();
    return 'cliqu??';
  })()`);
  const t0 = Date.now();
  let ok = false;
  while (Date.now() - t0 < 60000) {
    const st = await evaluer(`({ reader: !!document.querySelector('.reader-bar'), err: (document.querySelector('.error') || {}).textContent || null })`);
    if (st.reader) { ok = true; break; }
    if (st.err) break;
    await pause(1500);
  }
  const fin = await evaluer(`({ reader: !!document.querySelector('.reader-bar'), err: (document.querySelector('.error') || {}).textContent || null, page: (document.querySelector('.reader-progress') || {}).getAttribute?.('aria-valuenow') })`);
  console.log(`signet ${s.i} (${s.texte.slice(0, 60)}) :`, JSON.stringify({ opened, ...fin, verdict: fin.reader ? 'OK' : (fin.err ? 'ERREUR AFFICH??E' : 'SILENCE') }));
  if (fin.reader) {
    await evaluer(`window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`);
    await pause(1500);
    await allerAOnglet(evaluer, 'Accueil');
    await pause(1000);
  } else if (fin.err) {
    // clear the error by navigating away and back
    await allerAOnglet(evaluer, 'Catalogues');
    await pause(500);
    await allerAOnglet(evaluer, 'Accueil');
    await pause(800);
  }
}
process.exit(0);
