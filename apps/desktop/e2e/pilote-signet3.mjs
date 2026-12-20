/** Signet « Reformation of the Deadbeat Noble » : série temporelle après « Rouvrir ». */
import { connecter, pause, reinitialiser, allerAOnglet, jusqua } from './client.mjs';

const session = await connecter();
const { evaluer } = session;

await reinitialiser(session);
await allerAOnglet(evaluer, 'Accueil');
await jusqua(evaluer, `document.querySelectorAll('.bm').length >= 1`, { delai: 30000, quoi: 'les signets' });
await pause(1200);

const attendu = await evaluer(`(() => {
  const el = document.querySelectorAll('.bm')[1];
  return el ? el.innerText.replace(/\\s+/g, ' ') : null;
})()`);
console.log('signet :', attendu);

await evaluer(`(() => {
  const el = document.querySelectorAll('.bm')[1];
  const b = el && [...el.querySelectorAll('button')].find((x) => /ouvrir/i.test(x.textContent));
  if (b) b.click();
})()`);

for (const t of [800, 2000, 4000, 7000, 10000, 15000]) {
  await pause(t === 800 ? 800 : t - (t === 2000 ? 800 : t === 4000 ? 2000 : t === 7000 ? 4000 : t === 10000 ? 7000 : 10000));
  const s = await evaluer(`({
    reader: !!document.querySelector('.reader-bar'),
    loading: !!document.querySelector('.reader-pages-manquantes'),
    err: (document.querySelector('.error') || {}).textContent || null,
    page: (document.querySelector('.reader-progress') || {}).getAttribute?.('aria-valuenow'),
    total: (document.querySelector('.reader-progress') || {}).getAttribute?.('aria-valuemax'),
    titre: (document.querySelector('.reader-title') || {}).textContent,
  })`);
  console.log(`+${t} ms :`, JSON.stringify(s));
  if (s.reader && s.page) break;
}

const recentre = await evaluer(`(() => {
  const b = document.querySelector('.webtoon');
  return b ? { scrollTop: Math.round(b.scrollTop), clientHeight: b.clientHeight } : null;
})()`);
console.log('conteneur :', JSON.stringify(recentre));
const pos = await evaluer(`(document.querySelector('.reader-progress') || {}).getAttribute?.('aria-valuenow')`);
console.log('page finale :', pos);
process.exit(0);
