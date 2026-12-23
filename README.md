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

## Fait le 22 décembre 2026

- **Nom et domaine** : `dossierpei.ca`, marque **DossierPEI**. 488 occurrences remplacées dans
  49 fichiers, il n'en reste aucune.
- **Icône** : monogramme « PEI » (choix de Martin), crème sur l'accent de l'Île, 5,16:1.
  `commun/pe.svg`, `pe-48/180/512.png`, `favicon.ico`, `dossierpei-partage.png`.
- **Données de la Nouvelle-Écosse retirées du gabarit** (il passe de 8 777 à ~1 230 lignes) et
  remplacées par des fichiers `data/` vides à la bonne forme. Rien d'emprunté, rien d'inventé.
- **Trois blocs retirés plutôt que renommés**, parce que les renommer aurait attribué à l'Île les
  faits d'une autre province : les six fiches de titulaires de charge, le tableau des
  19 municipalités néo-écossaises avec leurs prix, et la section du registre des lobbyistes.
- **Supabase** : préfixe `pe_` (72 tables), `CODE_SITE = 'pe'`, stockage local `dossierpei:`.
- **IndexNow** : clé propre au site, engendrée ici, avec son fichier `.txt` à la racine.
  L'ancienne était celle de la Nouvelle-Écosse et son fichier manquait.
- **Parti vert** ajouté ; aucun rôle de gouvernement n'est accolé, faute de source lisible.
- La construction complète passe : 12 pages françaises, 10 anglaises, sitemap, llms.txt.

## Les scrapers sont écrits (22 décembre 2026)

Le site lit le **Feuillet des travaux** (Order Paper), et rien d'autre. Deux fichiers :

- **`scrapers/order-papers.js`** va chercher les quatre PDF (mardi à vendredi), les lit avec
  `pdf-parse` — du JavaScript pur, donc identique en local et sur le CI, où `pdftotext` n'existe
  pas — et les **archive sous la date écrite DEDANS**. L'Assemblée écrase chaque fichier à la
  séance suivante : un jour de séance qu'on ne garde pas aujourd'hui est perdu pour toujours.
  `npm run relire:feuillets` refait l'index depuis l'archive, sans réseau, après toute correction
  du parseur.
- **`scrapers/bills.js`** relit toute l'archive à chaque passage et réécrit `data/bills.json`.
  Aucun état conservé : une correction se propage à tout l'historique d'un coup.

**Ce que ces données peuvent dire** : le numéro, le titre anglais, le parrain, l'origine
(gouvernement ou député·e), l'étape franchie (déduite de l'étape à venir), et depuis quel Feuillet
le projet est suivi. **Ce qu'elles ne diront jamais** : une date de lecture, un vote, une sanction,
un lien vers le texte. Le Feuillet est un ordre du jour, pas un compte rendu.

**Un projet qui sort du Feuillet n'est pas adopté pour autant.** Le 3 décembre, le projet 111 a
disparu alors qu'il était inscrit « In committee ». Il reste « en cours », avec une note qui dit
depuis quand il est absent et pour quelle étape il était inscrit.

**Le Feuillet est figé entre deux séances.** La page des projets de loi l'écrit, dans les deux
langues, sous son titre : « Dernier Feuillet des travaux lu : celui du 4 décembre 2026 ».

Supprimés : `deputes.js`, `textes.js`, `votes.js` — des analyseurs néo-écossais que le renommage
avait pointés sur un hôte protégé. Ils restent dans l'historique git.

Le robot (`.github/workflows/refresh.yml`) passe **tous les jours** à 03:00 UTC, et non le lundi :
un passage par semaine suffirait en théorie, mais un seul échec effacerait la semaine. Aucun secret
à poser sur le dépôt — il n'y a pas de résumés IA.

## Ce qui reste

1. ~~Les scrapers.~~ **Faits le 22 décembre 2026** (voir la section juste au-dessus). Ce qui suit
   remplace l'ancien point : `scripts/refresh.js` tourne au vert, de bout en bout. Pour mémoire, ceux
   qui sont là viennent de la Nouvelle-Écosse et lisent des pages qui n'existent pas à l'Île.
   À réécrire autour des Order Papers (voir plus bas). Lever le garde-fou ensuite.
2. **Les municipalités** : la liste de l'Île, leurs populations au recensement de 2021, puis le
   robots.txt et les conditions de chaque site municipal, un par un. La page
   `/represente-ta-ville` dit pour l'instant qu'on prend les demandes, sans prix par ville.
3. **Les titulaires de charge** : présidence, lieutenant-gouverneur, vérification générale,
   ombudsman, élections, conflits d'intérêts. Chacun lu sur une source officielle de l'Île,
   avec sa date et son lien. Le site de l'Assemblée est derrière un pare-robot : c'est le nœud.
4. **Le registre des lobbyistes** : on ne sait pas encore ce que l'Île a. Phase 2 du réseau.
5. **Supabase** : créer les tables `pe_` dans le projet de DossierQuébec, avec les GRANT, et
   ajouter l'adresse aux Redirect URLs.
6. **La lettre au Greffier**, à la fin, comme d'habitude.
7. **La contradiction du guide sur `/archives`** : l'exception du 7 nov. la retire d'une nouvelle
   province, l'étape 9 l'exige avant la première élection (au plus tard le 4 oct. 2027).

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
