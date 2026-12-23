// Rafraîchissement TOLÉRANT des données (local ET CI).
//
// Avant, un seul scraper en échec (source bloquée, 403, panne réseau) arrêtait
// TOUT le rafraîchissement — donc aucune donnée n'était publiée, même celles des
// sources qui fonctionnaient (cf. l'échec transitoire du 2026-08-12). Désormais :
// chaque scraper est lancé à tour de rôle ; s'il échoue, on le NOTE et on
// CONTINUE. Le scraper en échec garde simplement ses données de la veille (son
// data/*.json n'est pas réécrit) et le build assemble le site avec ce qui est
// disponible.
//
// Politique de sortie :
//   - Un scraper qui échoue N'ARRÊTE PAS la chaîne (données partielles = publiables).
//   - Le garde-fou anti-corruption OU un build qui échoue EST fatal : on ne publie
//     pas un site cassé (exit 1 → le workflow saute le commit).
//   - En CI, on écrit `builds_ok` et `failed` dans $GITHUB_OUTPUT : le workflow
//     committe les données fraîches si builds_ok, PUIS marque le run en échec si
//     « failed » n'est pas vide (alerte visuelle sans perdre les données).
//
// L'étape des résumés IA (bill-summaries) reste « best effort » : traitée comme
// un scraper tolérant, un échec (clé absente, API en panne) ne bloque rien.
//
// La clé API vient de api.env en local (chargé si le fichier existe) ou des
// variables d'environnement en CI (secret GitHub) — jamais codée en dur.

import { spawnSync, execFileSync } from 'node:child_process';
import { existsSync, readFileSync, appendFileSync } from 'node:fs';

// Lance un script node. Lève une erreur si le code de sortie n'est pas 0.
function runOrThrow(label, nodeArgs) {
  console.log(`\n=== ${label} ===`);
  const res = spawnSync(process.execPath, nodeArgs, { stdio: 'inherit' });
  if (res.status !== 0) throw new Error(`code ${res.status}`);
}


// Alberta : pas de pétitions en ligne ni de promesses (étapes à venir).
const doPetitions = false;

// 1) Scrapers (source -> data/*.json) — TOLÉRANT. L'ordre compte : les projets de loi rattachent
// leur parrain à la liste des député·e·s, et les votes ont besoin des deux. Le Conseil exécutif vient
// des fiches des député·e·s (deputes.js écrit aussi data/ministers.json).
// Î.-P.-É. (22 déc. 2026) : le robots.txt d'assembly.pe.ca ne demande AUCUN délai — les 10 secondes
// étaient celles de la Nouvelle-Écosse. On garde un rythme lent par politesse, pas par obligation.
// LES SCRAPERS DE L'ÎLE : LE FEUILLET DES TRAVAUX, ET RIEN D'AUTRE (22 déc. 2026)
//
// Ce qui est lisible honnêtement à l'Île tient en quatre PDF. La partie vivante de
// assembly.pe.ca est derrière un pare-robot (Radware, 302 vers un hCaptcha) et on ne le
// contourne pas. Les scrapers de la Nouvelle-Écosse qui étaient ici — deputes.js, textes.js,
// votes.js — ont été SUPPRIMÉS : renommés pour l'Île, ils cognaient sur des chemins qui
// n'existent pas, sur un hôte protégé. Ils restent dans l'historique git si un index s'ouvre.
//
// Ce qu'on N'A PAS, et qui reste vide tant qu'une source honnête n'existe pas :
//   • la liste des député·e·s et le Conseil exécutif (profils derrière Radware). Le Feuillet
//     donne des noms de parrains, pas une liste : on ne la fabrique pas à partir de 12 noms.
//   • les votes nominatifs (dans le Hansard, en PDF, sans index — et le vote nominal y est rare)
//   • le texte des projets (docs.assembly.pe.ca sert les PDF, mais sans index)
//   • donc ni résumés IA ni « En bref » : sans texte à lire, il n'y a rien à résumer.
// ======================================================================================

const SCRAPERS = [
  // 1. Va chercher les quatre PDF et les archive par la date ÉCRITE DEDANS. Cette étape est la
  //    plus importante du site : l'Assemblée ÉCRASE chaque fichier à la séance suivante, donc
  //    un jour de séance qu'on rate est perdu pour toujours.
  ['Archive : Feuillets des travaux (4 PDF, assembly.pe.ca)', ['scrapers/order-papers.js']],
  // 2. Relit TOUTE l'archive et réécrit data/bills.json. Aucun réseau, aucun état conservé :
  //    une correction du parseur se propage à tout l'historique d'un seul coup.
  ['Projets de loi, depuis l’archive des Feuillets', ['scrapers/bills.js']],
];

const failed = [];      // sources critiques → déclenchent l'alerte (run rouge)
const softFailed = [];  // sources « douces » (pétitions) → juste un log, run vert
for (const [label, args, opts = {}] of SCRAPERS) {
  try {
    runOrThrow(label, args);
  } catch (e) {
    (opts.soft ? softFailed : failed).push(label);
    console.error(`⚠ « ${label} » a échoué (${e.message}) — on garde ses données précédentes et on continue.`);
  }
}

// 1.5) Garde-fou anti-corruption : refuse de publier si les données fraîches
// semblent catastrophiquement cassées (une source qui change de format et vide
// un champ pour tout le monde — déjà vu : régions des députés passées à 0).
// Seuils très bas : on n'attrape que les effondrements évidents. Un scraper qui
// a ÉCHOUÉ garde ses données de la veille → il passe ce garde-fou (normal).
function sanityCheck() {
  const json = (chemin) => { try { return JSON.parse(readFileSync(chemin, 'utf-8')); } catch { return {}; } };
  const bills = json('data/bills.json').bills || [];
  const feuillets = json('data/order-papers/index.json').feuillets || [];

  // Le plancher suit la veille (git HEAD) plutôt qu'un chiffre fixe : le nombre de projets au
  // Feuillet monte et descend au fil de la session, et tombe à presque rien entre deux sessions.
  // Un plancher fixe bloquerait tout le rafraîchissement pendant des semaines.
  let plancher = 1;
  try {
    const veille = JSON.parse(execFileSync('git', ['show', 'HEAD:data/bills.json'],
      { encoding: 'utf-8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'] }));
    const legV = veille.legislature, leg = json('data/bills.json').legislature;
    // Une législature qui RECULE veut dire qu'on lit un vieux PDF : suspect, on bloque.
    if (leg && legV && leg < legV) plancher = Infinity;
    // Nouvelle législature ou nouvelle session : la liste repart à zéro, c'est normal.
    else if (leg && legV && leg > legV) plancher = 0;
    else plancher = Math.max(0, Math.floor((veille.bills || []).length * 0.5));
  } catch { /* pas de veille lisible : on garde 1 */ }

  // L'archive ne doit JAMAIS rétrécir : on n'efface pas un jour de séance déjà gardé.
  let plancherArchive = 1;
  try {
    plancherArchive = (JSON.parse(execFileSync('git', ['show', 'HEAD:data/order-papers/index.json'],
      { encoding: 'utf-8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'] })).feuillets || []).length;
  } catch { /* première fois */ }

  const checks = [
    ['projets de loi', bills.length, plancher],
    ['Feuillets archivés', feuillets.length, plancherArchive],
    ['projets avec parrain', bills.filter((x) => x.sponsor).length, Math.max(0, bills.length - 2)],
    ['projets avec titre', bills.filter((x) => x.titleEn).length, bills.length],
  ];
  const failures = checks.filter(([, n, min]) => n < min);
  if (failures.length) {
    console.error('\n✖ Garde-fou : données suspectes — AUCUNE injection, aucun commit.');
    for (const [label, n, min] of failures) console.error(`   - ${label} : ${n} (minimum attendu : ${min})`);
    throw new Error('garde-fou anti-corruption déclenché');
  }
  console.log('\n✓ Garde-fou OK : ' + checks.map(([l, n]) => `${l}=${n}`).join(', '));
}

// 2) Builds (data/*.json -> gabarit.html) — FATAL : on ne publie pas un site cassé.
let publishOk = true;
try {
  sanityCheck();
  const BUILDS = [
    ['Build : projets de loi -> gabarit.html', ['scrapers/build-frontend-data.js']],
    // Les quatre injecteurs de la N.-É. (députés, courriels, votes, ministres) ne tournent pas :
    // leurs data/*.json sont vides et le resteront tant qu'une source honnête n'existera pas.
    // Les lancer n'écrirait que des listes vides par-dessus des listes vides. Les fichiers restent,
    // prêts pour le jour où l'Assemblée ouvrira un index.
    ...(doPetitions ? [['Build : pétitions -> gabarit.html (hebdo)', ['scrapers/build-petitions-data.js']]] : []),
    // « Quoi de neuf » dérivé des projets de loi et des votes déjà scrapés —
    // APRÈS eux, donc, pour refléter les données du jour.
    ['Build : quoi de neuf -> gabarit.html', ['scrapers/build-news-data.js']],
    // Pages de section pré-rendues (SEO) : APRÈS toutes les injections ci-dessus.
    ['Build : les 7 pages, depuis gabarit.html', ['scripts/build-section-pages.js']],
  ];
  for (const [label, args] of BUILDS) runOrThrow(label, args);
} catch (e) {
  publishOk = false;
  console.error(`\n✖ Étape critique échouée (${e.message}) — rien ne sera publié.`);
}

console.log('\n──────── Résumé du rafraîchissement ────────');
console.log(`  scrapers critiques en échec : ${failed.length ? failed.join(' | ') : 'aucun'}`);
console.log(`  sources douces en échec     : ${softFailed.length ? softFailed.join(' | ') : 'aucune'} (garde les données de la veille, pas d'alerte)`);
console.log(`  garde-fou + build           : ${publishOk ? 'OK' : 'ÉCHEC'}`);

// Sorties pour GitHub Actions (ignorées en local, où $GITHUB_OUTPUT n'existe pas).
if (process.env.GITHUB_OUTPUT) {
  appendFileSync(process.env.GITHUB_OUTPUT, `builds_ok=${publishOk}\n`);
  appendFileSync(process.env.GITHUB_OUTPUT, `failed=${failed.join(' | ')}\n`);
}

// Fatal UNIQUEMENT si le garde-fou/build a cassé. Un scraper raté ne fait pas
// échouer ce process (sinon l'étape de commit serait sautée et on ne publierait
// pas les données fraîches des autres) : c'est le workflow qui transforme
// « failed » en échec de run APRÈS le commit, pour l'alerte.
process.exit(publishOk ? 0 : 1);
