// data/bills.json, tiré de l'archive des Feuillets des travaux (voir order-papers.js).
//
// CE QUE CE FICHIER PEUT DIRE, ET CE QU'IL NE PEUT PAS.
// Le Feuillet est un ordre du jour : il nomme un projet, son numéro, son parrain et l'étape
// pour laquelle il est inscrit. C'est tout. Donc, honnêtement :
//   ✓ le numéro, le titre anglais, le parrain, l'origine (gouvernement ou député·e)
//   ✓ l'étape franchie, déduite de l'étape à venir (inscrit pour la 3e lecture = comité fait)
//   ✓ la première et la dernière fois qu'on l'a vu, avec la date écrite dans le Feuillet
//   ✗ AUCUNE date de lecture, aucun vote, aucun texte, aucune adresse de page, aucune sanction
//   ✗ AUCUN titre français : il n'en existe pas d'officiel, et on ne traduit pas sans le dire
// Un projet qui sort du Feuillet n'est PAS pour autant adopté. Il reste « en cours », avec une
// note qui dit depuis quand il est absent et pour quelle étape il était inscrit.
//
// Pas de réseau ici : on relit l'archive sur le disque. C'est order-papers.js qui va la chercher.

import { writeFileSync } from 'node:fs';
import { LEGISLATURE, SESSION } from './pe-commun.js';
import { lireIndex } from './order-papers.js';

const TYPES = {
  gouvernement: { fr: 'Projet de loi du gouvernement', en: 'Government Bill' },
  deputes:      { fr: 'Projet de loi de député·e',     en: "Private Member's Bill" },
};
const ATTENDUE = {
  deuxieme:  { fr: 'la deuxième lecture', en: 'second reading' },
  comite:    { fr: "l'étude en comité",   en: 'committee stage' },
  troisieme: { fr: 'la troisième lecture',en: 'third reading' },
};
const MOIS_FR = ['janvier','février','mars','avril','mai','juin','juillet','août','septembre','octobre','novembre','décembre'];
const MOIS_EN = ['January','February','March','April','May','June','July','August','September','October','November','December'];
const enFr = (iso) => { const [a, m, j] = iso.split('-'); return `${Number(j) === 1 ? '1er' : Number(j)} ${MOIS_FR[Number(m) - 1]} ${a}`; };
const enEn = (iso) => { const [a, m, j] = iso.split('-'); return `${MOIS_EN[Number(m) - 1]} ${Number(j)}, ${a}`; };

export function construireProjets(feuillets) {
  if (!feuillets.length) throw new Error("l'archive des Feuillets est vide — lancer d'abord order-papers.js");
  const dernier = feuillets.at(-1);
  // ⚠ LA CLÉ EST LÉGISLATURE/SESSION/NUMÉRO, PAS LE NUMÉRO SEUL. Les numéros repartent à
  // chaque session : le projet 101 de la 67/4 n'a rien à voir avec celui de la 67/3. Par le
  // numéro seul, les deux fusionneraient, et le neuf hériterait du « vu depuis » de l'ancien.
  const vus = new Map();   // "leg/session/num" → [{ f, p }]

  for (const f of feuillets) {
    for (const p of f.projets) {
      if (!p.num) continue;                 // un ordre pas encore numéroté n'a pas de page
      const cle = `${f.legislature}/${f.session}/${p.num}`;
      if (!vus.has(cle)) vus.set(cle, []);
      vus.get(cle).push({ f, p });
    }
  }

  // On ne publie QUE la session en cours, celle du dernier Feuillet : les sessions passées
  // restent dans l'archive des PDF, mais le site n'affiche pas deux projets 101 à la fois.
  const projets = [...vus.entries()]
    .filter(([cle]) => cle.startsWith(`${dernier.legislature}/${dernier.session}/`))
    .map(([cle, passages]) => [Number(cle.split('/')[2]), passages])
    .sort((a, b) => a[0] - b[0])
    .map(([num, passages]) => {
    const { f: fDernier, p } = passages.at(-1);
    const premier = passages[0].f;
    const absent = fDernier.date !== dernier.date;
    // Le premier Feuillet où il n'est PLUS, après le dernier où il était.
    const sorti = absent ? feuillets.find((x) => x.date > fDernier.date)?.date ?? null : null;
    // « La veille » seulement si les deux Feuillets se suivent vraiment ; sinon, la date exacte.
    const veille = absent && Date.parse(sorti) - Date.parse(fDernier.date) === 864e5;
    // Le dernier mouvement VU : une étape qui change, ou une première apparition après le premier
    // Feuillet de l'archive. null = rien n'a bougé depuis qu'on suit le projet.
    let bougeLe = premier.date !== feuillets[0].date ? premier.date : null;
    for (let i = 1; i < passages.length; i++) {
      if (passages[i].p.etapeAttendue !== passages[i - 1].p.etapeAttendue) bougeLe = passages[i].f.date;
    }
    const att = ATTENDUE[p.etapeAttendue];
    const type = TYPES[p.origine];

    const note = absent
      ? `Ne figure plus au Feuillet des travaux depuis celui du ${enFr(sorti)}. `
        + `${veille ? 'La veille' : `Au Feuillet du ${enFr(fDernier.date)}`}, il était inscrit pour ${att.fr}. `
        + `Le Feuillet ne dit pas pourquoi un projet en sort.`
      : `Inscrit pour ${att.fr} au Feuillet des travaux du ${enFr(fDernier.date)} `
        + `(jour de séance ${fDernier.jour}).`;
    const noteEn = absent
      ? `No longer on the Order Paper as of ${enEn(sorti)}. `
        + `${veille ? 'The day before' : `On the ${enEn(fDernier.date)} Order Paper`}, it was ordered for ${att.en}. `
        + `The Order Paper does not say why a bill drops off.`
      : `Ordered for ${att.en} on the Order Paper dated ${enEn(fDernier.date)} `
        + `(sitting day ${fDernier.jour}).`;

    return {
      id: fDernier.legislature * 100000 + fDernier.session * 1000 + num,
      num,
      legislature: fDernier.legislature,
      introSession: fDernier.session,
      type: type.fr,
      typeEn: type.en,
      // Il n'existe aucun titre français officiel à l'Île : le titre anglais est le seul vrai.
      // build-frontend-data.js retombe dessus (title: b.title || b.titleEn), ce qui affiche le
      // titre anglais en français PLUTÔT QU'UNE TRADUCTION MAISON PRÉSENTÉE COMME OFFICIELLE.
      title: null,
      titleEn: p.titreEn,
      titleFrOfficiel: false,
      titleFrTraduit: false,
      // Rien ne prouve qu'un projet est adopté ou sanctionné : le Feuillet ne le dit jamais.
      status: 'encours',
      statusDeduit: true,
      step: p.step,
      stepDeduit: true,
      note, noteEn,
      // Le Feuillet ne porte AUCUNE date d'étape. presentedOn reste null plutôt que de faire
      // passer la date d'un ordre du jour pour celle d'une première lecture.
      presentedOn: null,
      lastActivity: fDernier.date,
      lastActivityEstFeuillet: true,
      dates: {},
      datesBrutes: null,
      vuDu: premier.date,
      vuAu: fDernier.date,
      absentDepuis: sorti,
      bougeLe,
      jourSeance: fDernier.jour,
      ordreDuJour: p.ordre,
      etapeAttendue: p.etapeAttendue,
      etapeFranchie: p.etapeFranchie,
      origine: p.origine,
      sponsor: p.parrain,
      sponsorImprime: p.parrain,
      // « Hon. » se garde à vie à l'Île : ce n'est pas la preuve d'être ministre aujourd'hui.
      sponsorHonorable: p.honorable,
      sponsorTitre: null, sponsorSlug: null, sponsorCle: null, parti: null,
      // Les textes sont sur docs.assembly.pe.ca, SANS INDEX : on ne peut pas trouver l'adresse
      // d'un projet, seulement ouvrir celle qu'on connaît déjà. Donc aucun lien, plutôt qu'un
      // lien deviné. Voir la note du gabarit sur « Ce qui manque ».
      url: null, urlEn: null, urlFiche: null, sansTexte: true,
      loi: null, loiUrl: null, amende: false, amendements: null, hansard: [], projetArgent: null,
      // Parti sans résumés : décidé le 22 déc. 2026, faute de texte lisible à résumer.
      summary: null, summaryEn: null, summaryAiGenerated: false, summarySource: null,
    };
  });

  return {
    legislature: dernier.legislature,
    session: dernier.session,
    source: 'Feuillet des travaux (Order Paper) de l’Assemblée législative de l’Île-du-Prince-Édouard',
    sourceEn: 'Order Paper of the Legislative Assembly of Prince Edward Island',
    // L'avis qui doit suivre chaque chiffre : le Feuillet est figé entre deux séances.
    avis: `Dernier Feuillet des travaux lu : celui du ${enFr(dernier.date)} (jour de séance `
      + `${dernier.jour}). Entre deux séances, l’Assemblée n’en publie pas de nouveau : tout ce `
      + `qui suit décrit l’état des travaux à cette date-là, pas celui d’aujourd’hui.`,
    avisEn: `Last Order Paper read: the one dated ${enEn(dernier.date)} (sitting day `
      + `${dernier.jour}). Between sittings the Assembly publishes no new one, so everything `
      + `below describes the state of business on that date, not today’s.`,
    dernierFeuillet: dernier.date,
    dernierJourSeance: dernier.jour,
    feuilletsLus: feuillets.length,
    premierFeuillet: feuillets[0].date,
    genereLe: new Date().toISOString(),
    bills: projets,
  };
}

export function construire() {
  const { feuillets } = lireIndex();
  const sortie = construireProjets(feuillets);
  if (sortie.legislature !== LEGISLATURE || sortie.session !== SESSION) {
    console.warn(`  ⚠ les Feuillets disent ${sortie.legislature}/${sortie.session}, pe-commun.js dit `
      + `${LEGISLATURE}/${SESSION} — c'est le PDF qui fait foi, corriger le code.`);
  }
  writeFileSync('data/bills.json', JSON.stringify(sortie, null, 1) + '\n');
  const absents = sortie.bills.filter((b) => b.absentDepuis).length;
  const parEtape = {};
  sortie.bills.forEach((b) => { parEtape[b.etapeAttendue] = (parEtape[b.etapeAttendue] ?? 0) + 1; });
  console.log(`bills.json : ${sortie.bills.length} projets de la ${sortie.legislature}e, ${sortie.session}e session`
    + ` — ${absents} sorti(s) du Feuillet, ${JSON.stringify(parEtape)}`);
  console.log(`  dernier Feuillet : ${sortie.dernierFeuillet} (jour ${sortie.dernierJourSeance}),`
    + ` sur ${sortie.feuilletsLus} archivé(s) depuis le ${sortie.premierFeuillet}`);
  return sortie;
}

if (process.argv[1]?.endsWith('bills.js')) {
  try { construire(); } catch (e) { console.error('bills.js :', e.message); process.exit(1); }
}
