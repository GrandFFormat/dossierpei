// Fabrique l'icône et l'image de partage de DossierPEI, avec Chromium (Playwright).
//
//   commun/pe.svg                     l'icône vectorielle (onglet du navigateur)
//   commun/pe-48.png, pe-512.png      les deux tailles que gabarit.html appelle
//   commun/pe-180.png                 plus appelé par aucune page ; refait pour qu'il ne reste
//                                     pas néo-écossais sur le disque
//   favicon.ico                       un .ico qui contient le PNG de 48 px
//   dossierpei-partage.png            l'image de partage, 1200 × 630 (format exact de Facebook,
//                                     LinkedIn, Reddit, X)
//
// L'ICÔNE EST LE MONOGRAMME « PEI », PAS UN EMBLÈME (Martin, 22 déc. 2026). La tuile prend l'accent
// de l'Île (#C8102E), le bandeau son rose pâle (#ffd9d6). C'est le choix de DossierQuébec
// (monogramme « DQ »), de Terre-Neuve (« NL ») et de la Nouvelle-Écosse (« NS »).
//
// Les lettres sont DESSINÉES, pas composées : un favicon ne peut pas dépendre d'une police
// chargée. Hauteur de capitale 34, largeur totale 42, posées à 11 dans les 52 unités que le
// bandeau laisse libres — 11 de marge de chaque côté, donc centrées. Le bandeau commence à 52 sur
// 64, soit 13/16 : la frontière tombe pile sur un pixel à 16, 32 et 64 px, sans liseré gris
// d'anticrénelage. Les trois lettres sont faites de rectangles à angles droits, sans courbe :
// à 16 px une courbe devient une tache, et « PEI » n'en a pas besoin.
//
// LES COULEURS SONT ÉCRITES ICI (22 déc. 2026) : en Nouvelle-Écosse les constantes avaient disparu
// du fichier, qui plantait sur « BLEU is not defined ». À signaler là-bas.
//
// Usage : node scripts/fabriquer-images.mjs   (depuis la racine du dépôt)

import { writeFileSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

// La charte, telle qu'elle est écrite dans commun/pe.css.
const ACCENT = '#C8102E';   // l'accent de l'Île (Pantone 186)
const PAPIER = '#f2f0ea';   // le crème du papier : 5,16:1 sur l'accent
const PALE   = '#ffd9d6';   // le rose pâle de la charte
const ENCRE  = '#1d1f20';   // le noir du cadre

// Aucun double trait d'union dans le commentaire XML ci-dessous : il casserait le parseur, et un
// SVG qui ne se parse pas ne s'affiche pas du tout.
const ICONE = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" role="img" aria-label="DossierPEI">
  <!--
    Monogramme PEI, la marque de DossierPEI (22 décembre 2026).
      tuile   ${ACCENT}  l'accent de l’Île-du-Prince-Édouard
      lettres ${PAPIER}  le crème du papier : 5,16:1 sur l'accent
      bandeau ${PALE}  le rose pâle de la charte
    Refait par scripts/fabriquer-images.mjs, pas à la main.
  -->
  <rect width="64" height="64" fill="${ACCENT}"/>
  <g fill="${PAPIER}" transform="translate(11,9)">
    <!-- P : hampe, barre du haut, montant droit, barre de fermeture du oeil. -->
    <rect x="0" y="0" width="5" height="34"/>
    <rect x="0" y="0" width="14" height="6"/>
    <rect x="9" y="0" width="5" height="17"/>
    <rect x="0" y="11" width="14" height="6"/>
    <!-- E : hampe et trois barres. Celle du milieu est plus courte, comme il se doit. -->
    <rect x="19" y="0" width="5" height="34"/>
    <rect x="19" y="0" width="13" height="6"/>
    <rect x="19" y="14" width="11" height="6"/>
    <rect x="19" y="28" width="13" height="6"/>
    <!-- I : une hampe, sans empattement. -->
    <rect x="37" y="0" width="5" height="34"/>
  </g>
  <rect y="52" width="64" height="12" fill="${PALE}"/>
</svg>
`;

const police = (f) => pathToFileURL(`commun/polices/${f}`).href;
const COUVERTURE = `<!doctype html><html><head><meta charset="utf-8"><style>
  @font-face{font-family:'Barlow';font-weight:600;src:url(${police('barlow-600.woff2')})}
  @font-face{font-family:'Barlow';font-weight:700;src:url(${police('barlow-700.woff2')})}
  @font-face{font-family:'Barlow Condensed';font-weight:700;src:url(${police('barlow-condensed-700.woff2')})}
  *{box-sizing:border-box;margin:0}
  body{width:1200px;height:630px;background:${ENCRE};padding:16px;font-family:Barlow,sans-serif}
  .carte{position:relative;width:100%;height:100%;background:${PAPIER};padding:54px 60px;overflow:hidden}
  .drapeau{position:absolute;left:0;right:0;top:0;height:10px;
    background:${ACCENT}}
  h1{font-family:'Barlow Condensed',sans-serif;font-weight:700;font-size:106px;line-height:.9;
     letter-spacing:-.012em;color:${ENCRE};white-space:nowrap}
  h1 b{color:${ACCENT};font-weight:700}
  .filet{width:360px;height:7px;background:${ENCRE};margin:30px 0 0}
  /* Une seule bande d'accent, sans emblème : le drapeau acadien est réservé à l'affiche d'accueil. */
  .bande{margin:26px 0 0;border:5px solid ${ENCRE};height:214px;background:${ACCENT};
         display:flex;align-items:center;justify-content:center;color:${PAPIER};
         font-family:'Barlow Condensed',sans-serif;font-weight:700;font-size:64px;letter-spacing:.02em;
         text-align:center;line-height:1.06}
  .mention{position:absolute;left:60px;bottom:54px;font-weight:700;font-size:30px;line-height:1.38;
           letter-spacing:.055em;color:#55565a;text-transform:uppercase}
  .adresse{position:absolute;right:60px;bottom:50px;background:${PALE};border:5px solid ${ENCRE};
           box-shadow:11px 11px 0 ${ENCRE};padding:13px 24px;font-weight:700;font-size:31px;
           letter-spacing:.045em;color:${ENCRE}}
</style></head><body><div class="carte">
  <div class="drapeau"></div>
  <h1>DOSSIER<b>PEI</b></h1>
  <div class="filet"></div>
  <div class="bande">PRINCE EDWARD ISLAND<br>ÎLE-DU-PRINCE-ÉDOUARD</div>
  <p class="mention">Site citoyen indépendant<br>Independent citizen site</p>
  <p class="adresse">DOSSIERPEI.CA</p>
</div></body></html>`;

// Un .ico n'est qu'un petit en-tête devant une image PNG.
function ico(png, taille) {
  const tete = Buffer.alloc(22);
  tete.writeUInt16LE(0, 0); tete.writeUInt16LE(1, 2); tete.writeUInt16LE(1, 4);
  tete.writeUInt8(taille, 6); tete.writeUInt8(taille, 7); tete.writeUInt8(0, 8); tete.writeUInt8(0, 9);
  tete.writeUInt16LE(1, 10); tete.writeUInt16LE(32, 12);
  tete.writeUInt32LE(png.length, 14); tete.writeUInt32LE(22, 18);
  return Buffer.concat([tete, png]);
}

// Playwright veut son propre Chromium. S'il n'est pas téléchargé, on se rabat sur celui qui traîne
// déjà dans le cache de la machine plutôt que d'aller chercher 130 Mo sans prévenir.
import { existsSync, readdirSync } from 'node:fs';
function chromiumDeSecours() {
  const cache = `${process.env.LOCALAPPDATA}\\ms-playwright`;
  if (!existsSync(cache)) return null;
  const dossiers = readdirSync(cache).filter((d) => /^chromium-\d+$/.test(d)).sort();
  for (const d of dossiers.reverse()) {
    const exe = `${cache}\\${d}\\chrome-win64\\chrome.exe`;
    if (existsSync(exe)) return exe;
  }
  return null;
}
let navigateur;
try {
  navigateur = await chromium.launch();
} catch (e) {
  const exe = chromiumDeSecours();
  if (!exe) throw e;
  console.log(`Chromium de Playwright absent ; on prend celui du cache : ${exe}`);
  navigateur = await chromium.launch({ executablePath: exe });
}
try {
  writeFileSync('commun/pe.svg', ICONE);
  const page = await navigateur.newPage();
  for (const taille of [48, 180, 512]) {
    await page.setViewportSize({ width: taille, height: taille });
    await page.setContent(`<html><body style="margin:0">${ICONE.replace('<svg ', `<svg width="${taille}" height="${taille}" `)}</body></html>`);
    await page.screenshot({ path: `commun/pe-${taille}.png` });
  }
  writeFileSync('favicon.ico', ico(readFileSync('commun/pe-48.png'), 48));

  await page.setViewportSize({ width: 1200, height: 630 });
  await page.goto(pathToFileURL('scripts/').href);   // les polices locales se chargent depuis file://
  await page.setContent(COUVERTURE, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);

  // Une police absente se remplace en silence par de l'Arial : la capture serait fausse.
  const polices = await page.evaluate(() => ({
    condensed: document.fonts.check('700 100px "Barlow Condensed"'),
    barlow: document.fonts.check('700 30px "Barlow"'),
    titre: Math.round(document.querySelector('h1 b').getBoundingClientRect().right),
  }));
  if (!polices.condensed || !polices.barlow) throw new Error('polices absentes : capture annulée');
  if (polices.titre > 1124) throw new Error(`le titre déborde (${polices.titre} > 1124)`);

  await page.screenshot({ path: 'dossierpei-partage.png' });
  console.log('images faites : commun/pe.svg, pe-48/180/512.png, favicon.ico, dossierpei-partage.png');
  console.log(`titre : le mot se termine à ${polices.titre} px sur 1124 de bord utile`);
} finally {
  await navigateur.close();
}
