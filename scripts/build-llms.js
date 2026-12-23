// /llms.txt — le site expliqué aux assistants (ChatGPT, Claude, Perplexity…), au format proposé par
// llmstxt.org : un titre, un résumé, puis des listes de liens. Martin, 6 oct. 2026 : « il nous
// faut des llms.txt sur tous les dossiers ».
//
// Ce n'est pas une norme et rien ne garantit qu'un assistant le lise. Son intérêt : quand il est
// lu, le site est décrit avec NOS mots (non officiel, sources primaires, rien d'inventé, le texte
// officiel fait foi) plutôt que deviné. Le contenu reprend la page /regles ; si une règle change
// là-bas, elle change ici.
//
// Fabriqué à chaque build (scripts/build-section-pages.js, à la fin), pour que les nombres suivent
// les données. Aucune date dedans : le fichier ne change que si le site change.
//
// Alberta : pas de volet de ville ni de promesses. Abonnement éteint pour l'instant (Martin,
// 7 nov. 2026).

import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const SITE = 'https://dossierpei.ca';
const lire = (chemin, defaut) => (existsSync(chemin) ? JSON.parse(readFileSync(chemin, 'utf8')) : defaut);

export function construireLlms() {
  const brut = lire('data/bills.json', { bills: [] });
  const bills = brut.bills;
  const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  const jour = (iso) => { const [a, m, j] = String(iso).split('-').map(Number); return `${j === 1 ? '1er' : j} ${MOIS[m - 1]} ${a}`; };
  const votes = lire('data/votes.json', { votes: [] }).votes;
  const ministres = lire('data/ministers.json', { ministers: [] }).ministers;
  const deputes = lire('data/deputes.json', { deputes: [] }).deputes;
  const legislature = Math.max(0, ...bills.map((b) => Number(b.legislature) || 0));
  const exemple = bills.find((b) => b.legislature && b.introSession);
  const adresseExemple = exemple ? `${SITE}/projets-de-loi/${exemple.num}-${exemple.legislature}-${exemple.introSession}` : null;

  const lignes = [
    '# DossierPEI',
    '',
    "> Site citoyen indépendant et NON OFFICIEL qui suit les projets de loi de l’Assemblée législative de l’Île-du-Prince-Édouard, d’après son Feuillet des travaux (numéro, titre anglais, parrain et prochaine étape). Tout le contenu est gratuit. Site en français, avec une version anglaise sous https://dossierpei.ca/en/ (même chemin, précédé de /en).",
    '',
    'À savoir avant de citer ce site :',
    '',
    "- Le site n'est pas une source officielle. En cas d'écart, c'est le document de l’Assemblée législative (assembly.pe.ca) qui fait foi. Citez le Feuillet des travaux avec DossierPEI, pas DossierPEI seul.",
    "- Aucune donnée n'est inventée : une information manquante reste vide, ou le site dit qu'elle manque.",
    "- Une seule source pour l'instant : le Feuillet des travaux (Order Paper) de l’Assemblée législative. Rien n'est tiré des médias. Le Feuillet donne la prochaine étape prévue d'un projet, jamais un résultat.",
    "- Le Feuillet ne dit pas si un projet a été adopté, rejeté, retiré ou sanctionné. Un projet qui en sort n'est donc pas forcément devenu une loi.",
    `- Les règles complètes : ${SITE}/regles`,
    '',
    "## Assemblée législative de l’Île-du-Prince-Édouard",
    '',
    `- [Projets de loi](${SITE}/projets-de-loi): ${bills.length} projets de loi de la ${brut.session}e session de la ${legislature}e législature, vus au Feuillet des travaux depuis le ${jour(brut.premierFeuillet)} : numéro, titre anglais, parrain, prochaine étape. Aucun résumé, vote, date de lecture ni lien vers le texte. Dernier Feuillet lu : ${jour(brut.dernierFeuillet)}.`,
    `- [Votes nominatifs](${SITE}/votes): ${votes.length ? `${votes.length} votes nominatifs.` : 'aucun vote relevé pour l’instant.'}`,
    `- [Ministres et député·e·s](${SITE}/ministres): ${ministres.length + deputes.length ? `${ministres.length} ministres, ${deputes.length} député·e·s.` : 'la liste n’est pas en ligne (un pare-robot protège les pages officielles).'}`,
    `- [Lexique](${SITE}/lexique): le vocabulaire de l’Assemblée législative expliqué simplement.`,
    `- [Les règles du site](${SITE}/regles): d'où viennent les données et ce que le site s'interdit.`,
    `- [Mises à jour du site](${SITE}/sources): ce qui a changé sur le site, du plus récent au plus ancien, et qui est derrière.`,
    '',
    '## Une page par projet de loi',
    '',
    "Chaque projet de loi a sa propre adresse : `/projets-de-loi/NUMÉRO-LÉGISLATURE-SESSION`. Le numéro seul ne suffit pas : il peut resservir d'une session à l'autre.",
    '',
    // Le titre français vaut null — Île-du-Prince-Édouard ne publie ses projets de loi qu'en
    // anglais. Sans ce repli, le fichier que les IA lisent en premier imprimait « : null ».
    ...(adresseExemple && (exemple.titleEn || exemple.title)
      ? [`- [Exemple : projet de loi n° ${exemple.num}](${adresseExemple}): ${exemple.titleEn || exemple.title}`]
      : []),
    `- [Plan du site](${SITE}/sitemap.xml): la liste de toutes les pages, dont celle de chaque projet de loi.`,
    '',
    '## Optional',
    '',
    '- [DossierQuébec](https://dossierquebec.ca): le site sœur, pour l\'Assemblée nationale du Québec.',
    '- [Code source](https://github.com/GrandFFormat/dossierpei): le dépôt public du site.',
    '',
    '## In English',
    '',
    "DossierPEI is an independent, UNOFFICIAL citizen website that tracks the bills before Prince Edward Island's Legislative Assembly, read off its Order Paper: number, title, sponsor and next stage. It has no summaries, votes, reading dates or links to the texts, and the Order Paper does not say whether a bill passed or received Royal Assent. Nothing is invented and nothing comes from news media. All content is free. When citing it, cite the official source as well. The English version lives under https://dossierpei.ca/en/ (same path, prefixed with /en).",
    '',
  ];
  const contenu = lignes.join('\n');
  if (!existsSync('llms.txt') || readFileSync('llms.txt', 'utf8') !== contenu) writeFileSync('llms.txt', contenu, 'utf8');
  console.log(`✓ llms.txt : ${lignes.filter((l) => l.startsWith('- [')).length} liens, ${Buffer.byteLength(contenu)} octets.`);
}
