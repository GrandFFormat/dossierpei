// Le Feuillet des travaux (Order Paper) de l'Assemblée législative de l'Île-du-Prince-Édouard.
//
// POURQUOI CE FICHIER EXISTE. La page des projets de loi de assembly.pe.ca est derrière un
// pare-robot (Radware) : elle répond 302 vers un hCaptcha. On ne le contourne pas. Mais quatre
// PDF statiques, un par jour de séance, sont servis sans protection dans /files/ et le robots.txt
// les permet. Ils donnent la liste des projets de loi à l'étude, leur numéro, leur parrain et
// l'étape à venir. C'est la SEULE source d'index honnête de ce site.
//
// CE QUE LE FEUILLET EST, ET CE QU'IL N'EST PAS.
//   • C'est l'ORDRE DU JOUR imprimé AVANT la séance. Il dit ce qui « est inscrit pour » une
//     étape, jamais ce qui a été fait. Aucune date de lecture, aucun vote, aucun texte.
//   • L'Assemblée ÉCRASE chaque fichier à la séance suivante. Tuesday-Order-Paper.pdf, c'est le
//     dernier mardi de séance, pas le mardi de cette semaine. Hors session, les quatre restent
//     figés sur la dernière semaine. D'où l'archive : ce qu'on ne garde pas aujourd'hui est perdu.
//   • Un projet SORT du Feuillet quand il n'a plus d'étape à venir. Sanctionné, retiré, rejeté,
//     ou simplement laissé de côté : LE FEUILLET NE LE DIT PAS. On ne devine pas (le 3 déc. 2026,
//     le projet 111 a disparu alors qu'il était « In committee » — pas sanctionné, donc).
//
// Deux sorties :
//   1. data/order-papers/<date>-jour-<N>.pdf — le PDF tel que reçu, une fois par jour de séance.
//   2. data/order-papers/index.json — l'archive lue, cumulative, d'où bills.js tire tout.
//
// Le fichier est aussi une bibliothèque : analyserFeuillet() est pure (octets → objet) et ne
// touche pas au réseau, ce qui permet de la relancer sur l'archive sans redemander les PDF.

import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { LEGISLATURE, SESSION, dateNS, lirePdf, textePdf } from './pe-commun.js';

const DOSSIER = 'data/order-papers';
const INDEX = join(DOSSIER, 'index.json');

// L'Assemblée siège du mardi au vendredi : Monday-Order-Paper.pdf répond 404 (vérifié le
// 22 déc. 2026). Un cinquième jour apparaîtrait ici le jour où l'Assemblée en ajoute un.
export const JOURS = ['Tuesday', 'Wednesday', 'Thursday', 'Friday'];
const chemin = (jour) => `/sites/www.assembly.pe.ca/files/${jour}-Order-Paper.pdf`;

// Les trois seules valeurs vues dans la colonne « Ordered for », sur quatre Feuillets de la
// semaine du 1er déc. 2026. Liste FERMÉE : une valeur inconnue lève, elle ne se devine pas.
// L'étape est celle À VENIR, donc le franchi est celui d'avant.
const ETAPES = {
  '2nd reading':  { attendue: 'deuxieme', franchie: 'premiere', step: 1 },
  'in committee': { attendue: 'comite',   franchie: 'deuxieme', step: 2 },
  '3rd reading':  { attendue: 'troisieme',franchie: 'comite',   step: 3 },
};
// « 1st Reading » n'apparaît jamais : un projet entre au Feuillet APRÈS sa première lecture.

const SECTIONS = [
  { cle: 'gouvernement',  type: 'projets', re: /^[ \t]*Orders of the Day[ \t]*[\u2013\u2014-][ \t]*Government[ \t]*$/m },
  { cle: 'deputes',       type: 'projets', re: /^[ \t]*Orders other than Government[ \t]*$/m },
  { cle: 'motionsGouv',   type: 'motions', re: /^[ \t]*Notice of Motion[ \t]*[\u2013\u2014-][ \t]*Government[ \t]*$/m },
  { cle: 'motionsAutres', type: 'motions', re: /^[ \t]*Motions other than Government[ \t]*$/m },
];

/** Les en-têtes de tableau et de page, qui ne sont le texte d'aucun item. */
const BRUIT = [
  /^Order$/, /^Motion$/, /^Number Item Promoter Ordered for$/, /^Number Subject Mover Seconder$/,
  /^\*Indicates/, /^day\.$/, /^Page \d+ of \d+$/, /^ORDERS OF THE DAY$/, /^Legislative Assembly of PEI$/,
];

function nettoyer(brut) {
  return String(brut)
    .replace(/\r/g, '')
    .replace(/^[ \t]*Page \d+ of \d+[ \t]*$/gm, '')
    .replace(/(\d)[ \t]*\n[ \t]*(st|nd|rd|th)\b[ \t]*/g, '$1$2 ')   // « 3 \n rd \n Reading »
    .replace(/[ \t]+/g, ' ');
}

/** L'en-tête : « Session: / Date: / Day: » puis les trois valeurs, dans cet ordre. */
function entete(t) {
  const m = t.match(/Session:\s*\n\s*Date:\s*\n\s*Day:\s*\n\s*([^\n]+)\n\s*([^\n]+)\n\s*([^\n]+)/);
  if (!m) throw new Error('en-tête illisible : ni Session, ni Date, ni Day');
  const ses = m[1].trim().match(/^(\d+)\/(\d+)\s*\[(\d{4})\]$/);
  if (!ses) throw new Error(`session illisible : ${JSON.stringify(m[1].trim())}`);
  const date = dateNS(m[2].trim());
  if (!date) throw new Error(`date illisible : ${JSON.stringify(m[2].trim())}`);
  const jour = Number(m[3].trim());
  if (!Number.isInteger(jour) || jour < 1) throw new Error(`jour de séance illisible : ${JSON.stringify(m[3].trim())}`);
  return { legislature: Number(ses[1]), session: Number(ses[2]), annee: Number(ses[3]),
           sessionBrute: m[1].trim(), date, dateBrute: m[2].trim(), jour };
}

function decouper(t) {
  const trouvees = SECTIONS
    .map((s) => { const m = t.match(s.re); return m ? { ...s, debut: m.index, apres: m.index + m[0].length } : null; })
    .filter(Boolean)
    .sort((a, b) => a.debut - b.debut);
  const manquantes = SECTIONS.filter((s) => !trouvees.some((f) => f.cle === s.cle)).map((s) => s.cle);
  const blocs = {};
  blocs._tete = t.slice(0, trouvees.length ? trouvees[0].debut : t.length);
  trouvees.forEach((s, i) => {
    blocs[s.cle] = t.slice(s.apres, i + 1 < trouvees.length ? trouvees[i + 1].debut : t.length);
  });
  return { blocs, manquantes };
}

/** Un item par numéro d'ordre ; les lignes qui suivent sont la suite du même item. */
function items(bloc) {
  const out = [];
  let cur = null;
  for (const brut of String(bloc || '').split('\n')) {
    const l = brut.trim();
    if (!l || BRUIT.some((re) => re.test(l))) continue;
    const debut = l.match(/^(\d+)\.\s+(\S.*)$/);
    if (debut) { if (cur) out.push(cur); cur = { ordre: Number(debut[1]), texte: debut[2] }; }
    else if (cur) cur.texte += ' ' + l;
  }
  if (cur) out.push(cur);
  return out.map((it) => ({ ...it, texte: it.texte.replace(/\s+/g, ' ').trim() }));
}

/** Détache l'étape de la fin d'une chaîne. Rend null si la fin n'est aucune étape connue. */
function detacherEtape(s) {
  const bas = s.toLowerCase();
  for (const cle of Object.keys(ETAPES)) {
    if (bas.endsWith(cle)) return { etape: cle, avant: s.slice(0, s.length - cle.length).trim() };
  }
  return null;
}

function lireProjet(it, origine) {
  const m = it.texte.match(/^(.*?)\s*\(Bill\s*No\.\s*(\d+)\)\s*(.*)$/);
  // Un ordre peut être inscrit AVANT d'avoir son numéro : les deux lois de crédits, le 3 déc.
  // 2026, puis numérotées 43 et 56 le lendemain. Ce n'est pas une erreur ; c'est un projet
  // sans numéro, donc sans page sur le site, qu'on garde quand même dans l'archive.
  const reste = m ? m[3] : it.texte;
  const coupe = detacherEtape(reste);
  if (!coupe) {
    throw new Error(`ordre ${it.ordre} : la colonne « Ordered for » ne finit par aucune étape connue `
      + `(${Object.keys(ETAPES).join(', ')}) — reçu ${JSON.stringify(reste.slice(-60))}`);
  }
  const { etape, avant } = coupe;
  const parrain = avant.replace(/\s+/g, ' ').trim();
  const e = ETAPES[etape];
  return {
    ordre: it.ordre,
    num: m ? Number(m[2]) : null,
    titreEn: m ? m[1].replace(/\s+/g, ' ').trim() : avant.replace(/\s+/g, ' ').trim(),
    // « Hon. » est un titre que l'Île garde à VIE pour qui a siégé au Conseil exécutif : il ne
    // prouve PAS que la personne est ministre aujourd'hui. On note le fait brut, rien de plus.
    parrain: parrain.replace(/^Hon\.\s*/, '') || null,
    honorable: /^Hon\./.test(parrain),
    etapeBrute: etape,
    etapeAttendue: e.attendue,
    etapeFranchie: e.franchie,
    step: e.step,
    origine,                                 // 'gouvernement' ou 'deputes'
  };
}

function lireMotion(it, origine) {
  // « Sujet  Proposeur  Appuyeur » : impossible de couper proprement deux noms collés sans
  // inventer. On garde la ligne entière, et le fait qu'un débat est ajourné, qui est écrit.
  const ajourne = it.texte.match(/\(debate adjourned by ([^)]+)\)/i);
  return {
    ordre: it.ordre,
    texte: it.texte.replace(/\s*\(debate adjourned by [^)]+\)\s*/i, ' ').replace(/\s+/g, ' ').trim(),
    debatAjournePar: ajourne ? ajourne[1].trim() : null,
    origine,
  };
}

/**
 * Lit un Feuillet. PURE : octets → objet, aucun réseau, aucun disque.
 * Lève à la moindre chose qu'elle ne comprend pas : mieux vaut un robot qui s'arrête qu'un
 * site qui affiche une supposition.
 */
export async function analyserFeuillet(octets, source = null) {
  const { texte: brut, pages } = await textePdf(octets);
  const t = nettoyer(brut);
  const tete = entete(t);
  const { blocs, manquantes } = decouper(t);
  if (manquantes.length) {
    throw new Error(`sections absentes du Feuillet : ${manquantes.join(', ')} — le format a changé`);
  }
  const projets = [
    ...items(blocs.gouvernement).map((it) => lireProjet(it, 'gouvernement')),
    ...items(blocs.deputes).map((it) => lireProjet(it, 'deputes')),
  ];
  const motions = [
    ...items(blocs.motionsGouv).map((it) => lireMotion(it, 'gouvernement')),
    ...items(blocs.motionsAutres).map((it) => lireMotion(it, 'deputes')),
  ];
  // Les ordres se suivent sans trou à l'intérieur des projets : un trou veut dire qu'une ligne
  // nous a échappé. On le signale sans lever — le Feuillet a le droit de renuméroter.
  const ordres = projets.map((p) => p.ordre);
  const trous = ordres.filter((v, i) => i > 0 && v !== ordres[i - 1] + 1);
  const doublons = [...new Set(projets.filter((p) => p.num).map((p) => p.num)
    .filter((n, i, a) => a.indexOf(n) !== i))];
  if (doublons.length) throw new Error(`le même projet est inscrit deux fois : ${doublons.join(', ')}`);
  if (tete.legislature !== LEGISLATURE || tete.session !== SESSION) {
    console.warn(`  ⚠ le Feuillet dit ${tete.sessionBrute}, le code attendait ${LEGISLATURE}/${SESSION}. `
      + `C'est le PDF qui fait foi : changer LEGISLATURE et SESSION dans pe-commun.js.`);
  }
  return {
    ...tete, source, pages, octets: octets.length,
    empreinte: 'sha256:' + createHash('sha256').update(octets).digest('hex').slice(0, 16),
    projets, motions,
    avertissements: trous.length ? [`trous dans la numérotation des ordres, après ${trous.join(', ')}`] : [],
  };
}

export function lireIndex() {
  if (!existsSync(INDEX)) return { lu: null, feuillets: [] };
  try { const j = JSON.parse(readFileSync(INDEX, 'utf8')); return { lu: j.lu ?? null, feuillets: j.feuillets ?? [] }; }
  catch { return { lu: null, feuillets: [] }; }
}

/** Le passage du robot : les quatre PDF, archivés par la date écrite DANS le PDF. */
export async function archiverFeuillets() {
  mkdirSync(DOSSIER, { recursive: true });
  const index = lireIndex();
  const connus = new Map(index.feuillets.map((f) => [`${f.date}|${f.jour}`, f]));
  const echecs = [];
  let neufs = 0, revus = 0;

  for (const jourSemaine of JOURS) {
    const url = chemin(jourSemaine);
    let feuillet, octets;
    try {
      octets = await lirePdf(url);                       // une seule lecture par fichier
      feuillet = await analyserFeuillet(octets, `https://www.assembly.pe.ca${url}`);
    } catch (e) {
      echecs.push(`${jourSemaine} : ${e.message}`);
      continue;
    }
    feuillet.jourSemaine = jourSemaine;
    const cle = `${feuillet.date}|${feuillet.jour}`;
    const avant = connus.get(cle);
    if (avant && avant.empreinte === feuillet.empreinte) { revus++; continue; }
    const fichier = `${feuillet.date}-jour-${feuillet.jour}.pdf`;
    writeFileSync(join(DOSSIER, fichier), octets);
    connus.set(cle, { ...feuillet, fichier, archiveLe: new Date().toISOString().slice(0, 10) });
    neufs++;
    feuillet.avertissements.forEach((a) => console.warn(`  ⚠ ${fichier} : ${a}`));
  }

  // Un échec sur les quatre n'efface rien : l'archive de la veille reste, et on le dit.
  if (echecs.length === JOURS.length) {
    throw new Error(`aucun des ${JOURS.length} Feuillets n'a pu être lu :\n  - ${echecs.join('\n  - ')}`);
  }
  const feuillets = [...connus.values()].sort((a, b) => a.date.localeCompare(b.date));
  writeFileSync(INDEX, JSON.stringify({ lu: new Date().toISOString(), echecs, feuillets }, null, 1) + '\n');
  console.log(`Feuillets : ${neufs} archivé(s), ${revus} inchangé(s), ${echecs.length} en échec`
    + ` — l'archive tient ${feuillets.length} jour(s) de séance, du ${feuillets[0]?.date} au ${feuillets.at(-1)?.date}`);
  echecs.forEach((e) => console.warn(`  ⚠ ${e}`));
  return { feuillets, echecs };
}

/**
 * Relit les PDF DÉJÀ archivés, sans toucher au réseau, et réécrit l'index. À lancer après
 * toute correction du parseur : l'archive est la vérité, l'index n'en est que la lecture.
 */
export async function relireArchive() {
  const fichiers = readdirSync(DOSSIER).filter((f) => f.endsWith('.pdf')).sort();
  if (!fichiers.length) throw new Error(`aucun PDF dans ${DOSSIER} — rien à relire`);
  const feuillets = [];
  for (const fichier of fichiers) {
    const octets = readFileSync(join(DOSSIER, fichier));
    const f = await analyserFeuillet(octets, null);
    const voulu = `${f.date}-jour-${f.jour}.pdf`;
    if (fichier !== voulu) {
      renameSync(join(DOSSIER, fichier), join(DOSSIER, voulu));
      console.log(`  renommé : ${fichier} → ${voulu} (la date écrite DANS le PDF fait foi)`);
    }
    feuillets.push({ ...f, fichier: voulu, archiveLe: lireIndex().feuillets.find((x) => x.date === f.date)?.archiveLe ?? null });
    f.avertissements.forEach((a) => console.warn(`  ⚠ ${voulu} : ${a}`));
  }
  feuillets.sort((a, b) => a.date.localeCompare(b.date));
  writeFileSync(INDEX, JSON.stringify({ lu: lireIndex().lu, echecs: [], feuillets }, null, 1) + '\n');
  console.log(`Archive relue hors ligne : ${feuillets.length} Feuillet(s), `
    + `${feuillets.at(-1).projets.length} projets au dernier (${feuillets.at(-1).date}).`);
  return { feuillets, echecs: [] };
}

if (import.meta.url === `file://${process.argv[1].split('\\').join('/')}`
    || process.argv[1]?.endsWith('order-papers.js')) {
  const horsLigne = process.argv.includes('--relire');
  (horsLigne ? relireArchive() : archiverFeuillets())
    .catch((e) => { console.error('order-papers.js :', e.message); process.exit(1); });
}
