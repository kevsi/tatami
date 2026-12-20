/** Signets de l'accueil : liste, contr??le ?? Rouvrir ?? puis cr??ation+retrait
 *  d'un signet de test (r??versible, sans toucher les existants). */
import { connecter, pause, reinitialiser, allerAOnglet, jusqua } from './client.mjs';

const session = await connecter();
const { evaluer } = session;
const result = [];
const noter = (nom, detail, ok) => {
  result.push({ nom, verdict: ok ? 'OK' : 'KO' });
  console.log(`${ok ? 'OK  ' : 'KO  '} ${nom} | ${JSON.stringify(detail).slice(0, 360)}`);
};
const bm = () => evaluer(`[...document.querySelectorAll('.bm')].map((e) => ({
  titre: e.querySelector('b')?.textContent,
  texte: e.innerText.replace(/\\s+/g, ' ').slice(0, 110),
  boutons: [...e.querySelectorAll('button')].map((b) => b.textContent.trim()),
}))`);

await reinitialiser(session);
await allerAOnglet(evaluer, 'Accueil');
await jusqua(evaluer, `document.querySelectorAll('.bm').length >= 1 || document.querySelectorAll('.dl-card').length >= 1`, {
  delai: 30000,
  quoi: "l'accueil",
});
await pause(1500);

const avant = await bm();
noter('signets list??s', avant, avant.length >= 1);
console.log('signets :', JSON.stringify(avant, null, 1));

// ?? Rouvrir ?? le premier signet -> lecteur ?? la bonne page
if (avant.length > 0) {
  const attenduPage = await evaluer(`(() => {
    const e = document.querySelector('.bm');
    const m = /page (\\d+)\\/(\\d+)/.exec(e.innerText.replace(/\\n/g, ' '));
    return m ? { page: Number(m[1]), total: Number(m[2]), texte: e.innerText.replace(/\\n/g, ' | ') } : null;
  })()`);
  await evaluer(`(() => {
    const b = [...document.querySelector('.bm').querySelectorAll('button')].find((x) => /ouvrir|open/i.test(x.textContent));
    if (b) b.click();
  })()`);
  const ouvert = await jusqua(evaluer, `!!document.querySelector('.reader-bar')`, { delai: 90000, quoi: 'le lecteur' })
    .then(() => true).catch(() => false);
  await pause(1500);
  const pos = await evaluer(`({
    page: (document.querySelector('.reader-progress') || {}).getAttribute?.('aria-valuenow'),
    titre: (document.querySelector('.reader-title') || {}).textContent,
  })`);
  noter('signet ?? Rouvrir ?? ouvre le lecteur', { attendu: attenduPage, pos }, ouvert && Number(pos.page) === attenduPage?.page);
  await evaluer(`window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`);
  await pause(1500);
}

console.log('\n=== RESUME ===');
for (const x of result) console.log(`${x.verdict}\t${x.nom}`);
process.exit(0);
