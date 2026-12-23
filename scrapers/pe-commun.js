// Ce que les scrapers de l’Île-du-Prince-Édouard partagent (cadre repris de Terre-Neuve-et-Labrador, 21 déc. 2026).
//
// Règle n° 1 : jamais de donnée inventée, jamais de protection contournée. Le robot se présente
// pour ce qu'il est (USER_AGENT). Un 403, un 404 ou un défi anti-robot est une réponse : lire()
// lève une erreur, le scraper s'arrête sans écrire et les données de la veille restent.
//
// www.assembly.pe.ca : robots.txt relu le 22 déc. 2026 — un Drupal standard, qui n'interdit que
// /admin, /search, /user, /core et /profiles. Il NE DEMANDE AUCUN Crawl-delay : les dix secondes
// qu'on tient en file sont de notre fait, par politesse, pas une obligation.
//
// ⚠ LA PARTIE VIVANTE DU SITE EST DERRIÈRE UN PARE-ROBOT (Radware). La page des projets de loi
// répond 302 vers validate.perfdrive.com, avec un hCaptcha. ON NE LA CONTOURNE PAS. Ce qui reste
// lisible honnêtement, et d'où vient tout ce que ce site affiche :
//   • le Feuillet des travaux (Order Paper), quatre PDF statiques dans /sites/www.assembly.pe.ca/files/
//   • docs.assembly.pe.ca, qui sert les PDF de l'Assemblée — mais sans index : on ne peut pas
//     trouver un document, seulement ouvrir celui dont on connaît déjà l'adresse.
//
// ⚠ UNE REDIRECTION EST UN REFUS, PAS UN CHEMIN (22 déc. 2026). Radware répond par un 302 vers
// sa page de défi. lire() ne suit donc AUCUNE redirection : tout 3xx lève une erreur. Et comme un
// défi peut aussi arriver en 200, lirePdf() exige en plus le type application/pdf et les octets
// magiques %PDF- au début du fichier.
//
// ⚠ USAGE : les conditions de assembly.pe.ca permettent la reproduction pour un usage NON
// COMMERCIAL seulement ; le reste demande l'accord écrit de la présidence. Les textes de loi sont
// un droit exclusif de la Province : on résume et on lie, on ne republie pas le texte.
//
// ⚠ LE FEUILLET EST L'ORDRE DU JOUR IMPRIMÉ AVANT LA SÉANCE, pas un compte rendu. Il dit ce qui
// « est inscrit pour », jamais ce qui a été fait. Et l'Assemblée ÉCRASE chaque fichier à la
// séance suivante : hors session, les quatre PDF restent figés sur la dernière semaine de
// séance. Toute donnée qui en sort porte la date écrite DANS le PDF, jamais celle du jour.
//
// Deux garde-fous, parce qu'une erreur de programmation ne doit pas pouvoir lire le mauvais site
// ni violer un robots.txt en silence :
//   1. HOTES_PERMIS — tout autre domaine est refusé dans le code.
//   2. Le robots.txt de chaque domaine est lu avant sa première page, et toute adresse qu'il
//      interdit est refusée. Une seule reprise, et seulement pour une panne passagère.

import { load } from 'cheerio';

export const USER_AGENT =
  'dossier-pei-scraper/0.1 (projet citoyen independant; +https://dossierpei.ca)';
export const HOTE = 'https://www.assembly.pe.ca';
// 67e Assemblée générale, 3e session. ⚠ N'est PAS la vérité : ce n'est qu'un défaut. La vraie
// valeur est lue dans l'en-tête de chaque Feuillet (« Session: 67/3 [2026] ») ; order-papers.js
// prévient quand elle diffère, et c'est celle du PDF qui gagne.
export const LEGISLATURE = 67;
export const SESSION = 3;
const DELAI_MS = 10_000;         // de notre fait : le robots.txt ne demande rien

// Les seuls domaines que les scrapers de ce site ont le droit de lire.
const HOTES_PERMIS = {
  'assembly.pe.ca': true,
  'www.assembly.pe.ca': true,
};

function hotePermis(url) {
  const permis = HOTES_PERMIS[url.hostname];
  if (!permis) return false;
  if (permis === true) return true;
  return permis.some((prefixe) => url.pathname.startsWith(prefixe));
}

const dormir = (ms) => new Promise((ok) => setTimeout(ok, ms));
let derniere = 0;
let file = Promise.resolve();

// --- Le garde-fou robots.txt ----------------------------------------------------------------
const robots = new Map();   // origine → { interdits: [préfixes], delai }
async function reglesDe(origine) {
  if (robots.has(origine)) return robots.get(origine);
  const res = await fetch(`${origine}/robots.txt`, { headers: { 'User-Agent': USER_AGENT } });
  const regles = { interdits: [], delai: DELAI_MS };
  if (res.ok) {
    let pourNous = false;
    for (const brut of (await res.text()).split(/\r?\n/)) {
      const ligne = brut.replace(/#.*/, '').trim();
      const [cle, ...reste] = ligne.split(':');
      const val = reste.join(':').trim();
      if (/^user-agent$/i.test(cle)) pourNous = val === '*' || /dossier/i.test(val);
      else if (pourNous && /^disallow$/i.test(cle) && val) regles.interdits.push(val);
      else if (pourNous && /^crawl-delay$/i.test(cle) && Number(val)) regles.delai = Math.max(DELAI_MS, Number(val) * 1000);
    }
  }
  robots.set(origine, regles);
  return regles;
}

function interdit(regles, chemin) {
  return regles.interdits.some((motif) => {
    const re = new RegExp('^' + motif.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\\\$$/, '$'));
    return re.test(chemin);
  });
}

/**
 * Lit une adresse de assembly.pe.ca, en file, au rythme du robots.txt.
 * @param {string} chemin  chemin absolu sur assembly.pe.ca, ou adresse complète
 * @param {{ binaire?: boolean, typeAttendu?: string }} options
 */
export function lire(chemin, options = {}) {
  const url = new URL(chemin.startsWith('http') ? chemin : HOTE + chemin);
  const tache = file.then(async () => {
    if (!hotePermis(url)) {
      throw new Error(`${url} : hors des domaines permis à DossierPEI — on ne le lit pas`);
    }
    const regles = await reglesDe(url.origin);
    if (interdit(regles, url.pathname + url.search)) {
      throw new Error(`${url} : interdit par le robots.txt de ${url.host} — on ne le lit pas`);
    }
    let res, octets;
    for (let essai = 1; ; essai++) {
      const attente = regles.delai - (Date.now() - derniere);
      if (attente > 0) await dormir(attente);
      derniere = Date.now();
      try {
        res = await fetch(url, { headers: { 'User-Agent': USER_AGENT }, redirect: 'manual' });
        octets = Buffer.from(await res.arrayBuffer());
      } catch (e) {
        if (essai > 1) throw new Error(`${url} : ${e.message}`);
        continue;                                  // panne réseau passagère : une seule reprise
      }
      // Un 5xx est la panne du serveur, pas un refus : une seule reprise, puis on s'arrête.
      if (res.status >= 500 && essai === 1) continue;
      break;
    }
    // Une redirection n'est pas un chemin : c'est ainsi que Radware refuse (302 vers
    // validate.perfdrive.com). On ne la suit pas, et on ne cherche pas où elle mène.
    if (res.status >= 300 && res.status < 400) {
      throw new Error(`${url} : HTTP ${res.status}, redirigé — c'est un refus, on ne le suit pas`);
    }
    const debut = octets.subarray(0, 4000).toString('latin1');
    const defi = Boolean(res.headers.get('cf-mitigated'))
      || /rdwr|stormcaster|perfdrive|hcaptcha/i.test(String(res.headers.get('server') || '') + debut)
      || /Just a moment\.\.\.|cf-chl|challenge-platform|Attention Required|Radware/i.test(debut);
    if (!res.ok || defi) {
      throw new Error(`${url} : HTTP ${res.status}${defi ? ' (défi anti-robot — on ne le contourne pas)' : ''}`);
    }
    if (options.typeAttendu) {
      const type = String(res.headers.get('content-type') || '').toLowerCase();
      if (!type.includes(options.typeAttendu)) {
        throw new Error(`${url} : le serveur annonce \u00ab ${type || 'rien'} \u00bb, pas ${options.typeAttendu}`);
      }
    }
    if (options.binaire) return octets;
    const latin = /charset=(iso-8859-1|windows-1252)/i.test(res.headers.get('content-type') || '')
      || /charset=["']?(iso-8859-1|windows-1252)/i.test(debut);
    return octets.toString(latin ? 'latin1' : 'utf8');
  });
  file = tache.catch(() => {});
  return tache;
}

export const lirePage = async (chemin) => load(await lire(chemin));

/**
 * Lit un PDF de l'Assemblée et rend ses octets. Un défi anti-robot peut revenir en HTTP 200,
 * avec une page HTML : on exige donc DEUX preuves que c'est bien un PDF, le type annoncé et les
 * octets magiques. Sans les deux, on lève plutôt que d'écrire n'importe quoi sur le disque.
 */
export async function lirePdf(chemin) {
  const octets = await lire(chemin, { binaire: true, typeAttendu: 'application/pdf' });
  if (octets.subarray(0, 5).toString('latin1') !== '%PDF-') {
    const apercu = octets.subarray(0, 120).toString('latin1').replace(/\s+/g, ' ');
    throw new Error(`${chemin} : ce n'est pas un PDF (début : ${apercu})`);
  }
  return octets;
}

/**
 * Le texte d'un PDF, avec pdf-parse. Pur JS, donc identique en local et sur le CI — pdftotext
 * n'est pas installé sur les machines de GitHub, et son option -table n'existe que chez Xpdf.
 */
export async function textePdf(octets) {
  const { default: pdfParse } = await import('pdf-parse/lib/pdf-parse.js');
  const { text, numpages } = await pdfParse(octets);
  return { texte: String(text).replace(/\r/g, ''), pages: numpages };
}

/** Texte lisible d'un bout de HTML : une seule espace, entités résolues. */
export function texte(html) {
  return String(html ?? '')
    .replace(/<sup>([\s\S]*?)<\/sup>/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&#39;|&#x27;/g, "'")
    .replace(/&#(\d+);/g, (m, d) => String.fromCodePoint(+d))
    .replace(/&#x([0-9a-f]+);/gi, (m, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/\s+/g, ' ')
    .trim();
}

export const normaliserChemin = (href) => String(href ?? '').split('\\').join('/');
export const absolue = (href, base = HOTE) => {
  const h = normaliserChemin(href);
  return !h ? null : h.startsWith('http') ? h : new URL(h, base + '/').href;
};

const MOIS_EN = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
/**
 * Les dates de assembly.pe.ca s'écrivent en toutes lettres, « September 17, 2026 », ou en
 * abrégé dans la liste du Hansard, « 2026-Sep-18 ». Tout ce qui n'est pas une date vaut null.
 */
export function dateNS(s) {
  const t = String(s ?? '');
  let m = t.match(/\b([A-Z][a-z]{2})[a-z]*\.?\s+(\d{1,2}),\s*(\d{4})\b/);
  if (m) {
    const mois = MOIS_EN[m[1].toLowerCase()];
    if (!mois || +m[2] < 1 || +m[2] > 31) return null;
    return `${m[3]}-${String(mois).padStart(2, '0')}-${m[2].padStart(2, '0')}`;
  }
  m = t.match(/\b(\d{4})-([A-Z][a-z]{2})-(\d{1,2})\b/);
  if (m) {
    const mois = MOIS_EN[m[2].toLowerCase()];
    if (!mois || +m[3] < 1 || +m[3] > 31) return null;
    return `${m[1]}-${String(mois).padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  }
  return null;
}

/** Même logique que norm() côté page : sans accents, casse, tirets ni apostrophes. */
export function plierNom(nom) {
  return (nom || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[-–—'’.\\]/g, ' ').replace(/\s+/g, ' ').trim();
}

/** Les titres que assembly.pe.ca intercale dans un nom (« Adams, Hon. Barbara », « Hon. Iain Rankin »). */
const TITRES = /^(The|Hon\.?|Honourable|The Honourable|K\.C\.|Q\.C\.|C\.M\.|O\.C\.|M\.D\.|Ph\.D\.|LL\.D\.|Dr\.?|Mr\.?|Mrs\.?|Ms\.?|Premier)$/i;

/** Retire les titres de courtoisie d'un nom déjà dans l'ordre courant : « Hon. Brian Comer » → « Brian Comer ». */
export function sansTitres(nom) {
  return String(nom ?? '').replace(/\s+/g, ' ').trim().split(' ').filter((m) => !TITRES.test(m.replace(/,$/, ''))).join(' ').trim();
}

/** « Adams, Hon. Barbara » → « Barbara Adams » ; « Smith-McCrossin, Elizabeth » → « Elizabeth Smith-McCrossin ». */
export function nomCourant(officiel) {
  const morceaux = String(officiel ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  if (morceaux.length < 2) return sansTitres(officiel);
  const prenom = sansTitres(morceaux.slice(1).join(' '));
  return prenom ? `${prenom} ${morceaux[0]}` : morceaux[0];
}

/**
 * La clé de jonction du guide : premier prénom + dernier mot du nom de famille, sans initiales
 * ni titres. C'est elle qui a fait passer l'Ontario de 117/124 à 124/124.
 */
export function cleNom(nom) {
  const plie = plierNom(nomCourant(nom));
  const mots = plie.split(' ').filter((m) => m.length > 1);
  if (mots.length < 2) return plie;
  return `${mots[0]} ${mots[mots.length - 1]}`;
}

/**
 * Les partis siégeant à la Legislative Assembly, tels que /members/profiles-table les écrit, relevés le
 * 21 déc. 2026 : PC 43, NDP 9, Liberal 3, Independent 1 = 56. Le nom français est une TRADUCTION —
 * la Î.-P.-É. ne publie aucun nom de parti en français. Un parti absent de cette table arrête
 * deputes.js : on n'étiquette personne au hasard.
 */
export const PARTIS = {
  'PC':          { code: 'PC',  en: 'Progressive Conservative', fr: 'Parti progressiste-conservateur' },
  'Liberal':     { code: 'LIB', en: 'Liberal',                  fr: 'Parti libéral' },
  'NDP':         { code: 'NPD', en: 'New Democratic Party',     fr: 'Nouveau Parti démocratique' },
  'Green':       { code: 'VERT', en: 'Green',                    fr: 'Parti vert' },
  'Independent': { code: 'IND', en: 'Independent',              fr: 'Indépendant·e' },
};
// Î.-P.-É. (22 déc. 2026) : le Parti vert a été ajouté — il siège à l'Île, pas en Nouvelle-Écosse.
// Le NPD est gardé : il n'a pas de siège, mais une partielle peut en donner un, et le scraper doit
// reconnaître l'étiquette plutôt que de lever une erreur. Si l'Assemblée en écrit une autre, elle
// s'ajoute ICI, jamais en étiquetant au hasard.

/**
 * L’apostrophe française. Les modèles de langage écrivent la droite, « l'alcool », alors que tout le
 * reste du site porte la courbe, « l’alcool ». On la corrige dans le code, à l’écriture, et
 * uniquement en FRANÇAIS : les titres officiels anglais gardent la leur.
 */
export const apostropheFr = (s) => String(s ?? '').replace(/(\p{L})'(?=[\p{L}\p{N}«“"])/gu, '$1\u2019');
