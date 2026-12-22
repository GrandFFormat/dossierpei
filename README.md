# DossierÎPÉ — état du chantier

Site citoyen **non officiel** sur l'Assemblée législative de l’Île-du-Prince-Édouard.
Dernier des dix sites provinciaux du réseau Dossier.

Il n'y a **rien à installer et rien à construire** pour l'hébergeur : les pages et les données
allégées sont dans le dépôt. Le script `build` du `package.json` ne sert qu'au rafraîchissement.

## Où on en est (22 déc. 2026)

Copie de **DossierPEI** (décision de Martin), pas de DossierQuébec : NS est déjà
DossierQuébec adapté à une province, en français par défaut, avec l'anglais sous `/en/`.

Fait :
- la copie, sans `api.env`, `node_modules`, `data/`, `en/`, `projets-de-loi/`, `ministres/`
  ni `design/` — tout ce qui est généré ou propre à la Nouvelle-Écosse ;
- les artefacts visuels de la Nouvelle-Écosse retirés (drapeau, écusson, sautoir, étoile acadienne,
  icônes `ns-*`) ;
- `commun/ns.css` → `commun/pe.css` et `scrapers/pe-commun.js` → `scrapers/pe-commun.js`, avec
  toutes les références mises à jour ;
- `ns-resumes.js` et `ns-enbref.js` supprimés : on part **sans résumés IA**, donc sans « En bref ».

## L'accent est posé (22 déc. 2026)

Martin : le design est le même que celui de Terre-Neuve, du Nouveau-Brunswick et de la
Nouvelle-Écosse. Il n'y a donc pas de maquette à attendre : on garde le moule et on ne change que
les quatre jetons d'accent, comme la charte le demande.

- `commun/pe.css` : accent `#C8102E` (Pantone 186, le rouge du chef et de la bordure du drapeau),
  survol `#851420`, pâles `#ffd9d6` et `#4a1d1d`, encre sombre `#f9817f`. 42 valeurs remplacées,
  aucune autre couleur touchée.
- **Le drapeau francophone de l'Île est le drapeau acadien** (Martin, 22 déc. 2026) : il reste dans
  l'affiche d'accueil en français (trois colonnes bleu, blanc, rouge, étoile d'or) et dans la
  bascule de langue. C'est le même drapeau qu'en Nouvelle-Écosse, donc ses couleurs propres
  (`#0033a0`, `#e4002b`, `#ffd100`) sont gardées telles quelles.
- L'affiche en **anglais** perd le sautoir et l'écusson au lion de la Nouvelle-Écosse : rien n'est
  choisi pour l'Île, donc c'est un aplat d'accent, sans emblème. La bascule, elle, ne montre aucun
  drapeau côté anglais : la charte interdit les drapeaux officiels des gouvernements.

## Ce qui reste

1. **Le nom et le domaine** : 150 occurrences de `dossierpei.ca` et 457 mentions de
   « Nouvelle-Écosse » / « Nova Scotia », dans 50 fichiers.
2. **Les trois icônes** `commun/pe.svg`, `pe-48.png`, `pe-512.png` sont appelées partout et
   n'existent pas. Elles se fabriquent avec `scripts/fabriquer-images.mjs` (Playwright), qui
   dessine un monogramme — « DQ », « NL », « NS ». Il faut les lettres de l'Île et le nom de
   domaine avant de le lancer. Jamais d'armoiries ni de drapeau officiel.
3. **`commun/mesure.js` est appelé par `commun/dq.js` et n'existe pas** — déjà le cas en
   Nouvelle-Écosse : le défaut vient de la famille, pas de la copie.
4. **Les scrapers** : `scrapers/pe-commun.js` garde le garde-fou robots.txt et l'User-Agent
   honnête. Les adapter aux Order Papers, pas les réécrire. Les `build-*-data.js` produisent
   déjà le format du réseau.

## Les sources, et ce qu'on s'interdit

La page **Bills** de `assembly.pe.ca` est derrière un pare-robot (Radware). **On ne la contourne
pas.** L'index des projets de loi, leurs étapes et leurs parrains viennent des **Order Papers**,
quatre PDF statiques hors pare-robot, un par jour de séance (la Chambre siège du mardi au vendredi) :

    https://www.assembly.pe.ca/sites/www.assembly.pe.ca/files/{Tuesday,Wednesday,Thursday,Friday}-Order-Paper.pdf

Les lire avec `pdftotext -table` : `-layout` détache la colonne « Ordered for ».
Chaque fichier est écrasé à chaque séance : il faut accumuler nous-mêmes, et se fier à la **date
écrite dans le PDF**, jamais au nom du fichier.

Trois limites à dire au lecteur, pas à cacher :
- un projet sanctionné **sort** de l'Order Paper : la liste n'est jamais complète à elle seule ;
- « Ordered for » est l'étape **à venir**, sans date : toute date déduite est marquée comme déduite ;
- les **textes** et le **Hansard** sont servis ouvertement sur `docs.assembly.pe.ca`, mais leurs
  adresses sont des UUID sans index. D'où l'absence de résumés.

La lettre au Greffier part à la fin, comme en Colombie-Britannique.
