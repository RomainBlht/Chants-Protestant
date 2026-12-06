// Génère les icônes PNG de l'application à partir de src/icones/icone.svg
// (à relancer seulement si l'icône change) : node scripts/icones.mjs
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright"); // Playwright installé globalement
import { readFileSync } from "node:fs";
const svg = readFileSync("src/icones/icone.svg", "utf8");
const navigateur = await chromium.launch();
const page = await navigateur.newPage();
for (const [nom, taille, marge] of [["icone-180", 180, 0.0001], ["icone-192", 192, 0], ["icone-512", 512, 0], ["icone-maskable-512", 512, 0.12]]) {
  await page.setViewportSize({ width: taille, height: taille });
  const interieur = Math.round(taille * (1 - 2 * marge));
  await page.setContent(`<body style="margin:0;background:${marge ? "#5b6a35" : "transparent"};display:grid;place-items:center;width:${taille}px;height:${taille}px">
    <div style="width:${interieur}px;height:${interieur}px">${svg.replace("<svg ", `<svg width="${interieur}" height="${interieur}" `)}</div></body>`);
  await page.screenshot({ path: `src/icones/${nom}.png`, omitBackground: !marge });
}
await navigateur.close();
console.log("✓ icônes générées");
