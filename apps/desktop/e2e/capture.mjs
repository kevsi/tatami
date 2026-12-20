/** Capture après défilement : node e2e/capture.mjs nom.png <scrollY> */
import { writeFileSync } from 'node:fs';
import { connecter, pause } from './client.mjs';

const nom = process.argv[2] ?? 'ecran.png';
const y = Number(process.argv[3] ?? 0);
const session = await connecter();
if (y > 0) {
  await session.evaluer(`document.scrollingElement.scrollTop = ${y}`);
  await pause(700);
}
const r = await session.envoyer('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
writeFileSync(nom, Buffer.from(r.data, 'base64'));
console.log(nom);
process.exit(0);
