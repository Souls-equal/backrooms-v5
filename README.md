# Backrooms — Bloxd.io

Lobby de 2 à 4 joueurs, compte à rebours, puis une descente dans les Backrooms **générée chunk par chunk** : une case du niveau est un modèle de 32 × 32 × 32 copié d'un seul appel. Le code ne lit que ce que tes constructions lui donnent — le **Bedrock** d'un chunk pour savoir s'il est déjà posé, et la table des modèles pour savoir quoi copier.

Le joueur descend de niveau en niveau (1 → 5, puis retour au 1), fouille des caisses et des éponges à coups de barres de précision, mange, court, soigne sa santé mentale, et croise un vendeur qui rachète ce qu'il tient en main — à condition qu'il ait payé.

Les règles de travail du projet sont dans [`AGENT_RULES.md`](AGENT_RULES.md) ; l'architecture, le graphe des modules et le détail de la génération sont dans [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md). Les deux fichiers d'origine (le paste unique de 2 489 lignes et le Code Loader) sont conservés dans [`legacy/`](legacy/) pour référence ; ils ne sont **pas** utilisés par le build.

## Pourquoi ce découpage

Le code d'origine était un seul World Code de 2 489 lignes, sans build, sans tests et sans README. Il fonctionnait, mais chaque correction demandait de retrouver une fonction par son nom, et personne ne pouvait vérifier un comportement sans lancer un monde Bloxd.

| | Avant (`legacy/oldCode.js`) | Maintenant |
| --- | --- | --- |
| Code de jeu | 1 fichier, 2 489 lignes | 39 modules, 4 387 lignes dans `src/` |
| Collé dans Bloxd | le fichier source entier | `world-code/worldCode.js`, 70 426 caractères (13,8 % de la limite de 512 000) |
| Ordonnancement | objet global `S` du Code Loader, `eval()` pour remettre les états | `src/utils/scheduler.js`, aucun `eval` |
| Tests | aucun | 97 tests `node:test` sur le bundle réel, en moins de 2 s |
| Vérification avant livraison | à l'œil, en jeu | `npm run check` + `npm test` + workflow GitHub |

Le bundle reste lisible : esbuild compacte la syntaxe et les espaces, mais **pas** les noms (`minifyIdentifiers: false`), pour qu'un `F12` dans Bloxd montre encore `generationStep` et `LOOT_BLOCKS` plutôt que des `a`, `b`, `c`. C'est le compromis des autres dépôts du même propriétaire.

## Installer dans Bloxd

1. **Construis le lobby** aux coordonnées décrites dans [`src/config.js`](src/config.js) (`LOBBY`, `ZONES`, `SHOP`). Les zones ne sont pas des blocs spéciaux : un joueur y entre en marchant, et la boucle du lobby lit sa position.
   - pad **normal** : `x` de 6 à 10, `z` de 5 à −5, `y = 7`
   - pad **hardcore** : `x` de −6 à −10, `z` de 5 à −5, `y = 7`
   - entrée de la boutique et sortie : voir `ZONES`, au `y = 24..28`
   - spawn : `[0, 16, 0]`
2. **Construis les chunks modèles**, un par chunk, aux coordonnées de [`src/data/templates.js`](src/data/templates.js) (en identifiants de chunks, pas en blocs : `[3, 0, 4]` = blocs `96, 0, 128`). Un modèle non construit ne casse rien : il copie du vide.
3. **Colle le World Code** : `F8` dans le monde, colle le contenu de [`world-code/worldCode.js`](world-code/worldCode.js), sauvegarde.
4. **Vérifie l'identifiant du propriétaire** : `OWNER_DB_ID` dans `src/config.js` est le seul joueur autorisé à utiliser les commandes `/br`. C'est un identifiant permanent (`api.getPlayerDbId`), pas un pseudo.
5. Entre dans le monde : l'intro se joue, puis le lobby. Marche sur un pad, le compte à rebours démarre.

## Le lobby

- 2 à 4 joueurs (`LOBBY.minPlayers` / `maxPlayers`), 10 s de compte à rebours (une seconde = 20 ticks, tout le code compte en ticks).
- Tous les joueurs doivent être sur **le même pad** : deux joueurs sur deux pads différents annulent le lancement et le disent.
- Sortir du pad pendant le compte à rebours l'annule, son et texte compris.
- Le lancement remet les statistiques à zéro, donne une **torche renommée « Flash Light »**, verrouille 36 des 46 slots d'inventaire, puis attend 6 s avant `startGame`.
- Quand tous les joueurs sont morts, le monde revient au lobby après 3 s.

## Les niveaux

| Niveau | Spawn (blocs) | Couche de chunks | Modèles propres |
| --- | --- | --- | --- |
| 0 (tutoriel) | `[0, 16, 0]` | aucune génération | — |
| 1 | `[5, −303, 5]` | `−10` | 32 |
| 2 | `[5, −403, 5]` | `−13` | 15 |
| 3 | `[5, −500, 5]` | `−16` | secours |
| 4 | `[5, −603, 5]` | `−19` | secours |
| 5 | `[5, −703, 5]` | `−22` | secours |

Chaque niveau a son **chunk de spawn**, posé le premier et toujours le même (`LEVEL_SPAWN_CHUNK`) : il garantit qu'un sol existe là où les joueurs arrivent. Les autres chunks sont tirés dans la table, avec des contraintes de faces optionnelles (`src/core/wfc.js`) pour que les couloirs se raccordent ; quand aucun modèle ne satisfait les contraintes, le niveau utilise son `LEVEL_FALLBACK`, jamais un chunk « au hasard ».

**Les niveaux 3 à 5 n'ont pas encore de modèles propres** : ils copient leur chunk de secours partout. C'est un choix assumé et visible dans les tests (`tests/data.test.js` vérifie que ces niveaux retombent sur leur secours) — construire des chunks pour eux, c'est remplir la table, pas toucher au code.

## Statistiques

| Statistique | Normal | Hardcore | Tutoriel |
| --- | --- | --- | --- |
| Faim max / perte (par 2 s) / dégâts | 100 / 1 / 5 | 100 / 2,5 / 10 | 100 / 1 / 1 |
| Endurance : drain, régénération, vitesse mini | 0,7 / 0,4 / 0,3 | 1,5 / 0,2 / 0,3 | 0,5 / 0,5 / 0,3 |
| Récupération après épuisement | 15 ticks | 20 ticks | 15 ticks |
| Durée du soin (trousse) | 3 s | 6 s | 2 s |
| Tolérance au mouvement pendant le soin | 0,1 | 0,1 | 1,5 |

La santé mentale descend de 0,1 par tick (100 → 0 en 33 s de jeu effectif) et franchit quatre paliers, annoncés une seule fois chacun :

| Palier | Seuil | Texte | Effet |
| --- | --- | --- | --- |
| 1 | 70 | *You feel strange…* | son `horrorAccent1` |
| 2 | 50 | *Something is wrong…* | son `horrorAccent1` |
| 3 | 30 | *Low Mental Health…* | halo rouge sombre sur la caméra |
| 4 | 10 | *YOU ARE LOSING YOUR MIND* | dégâts toutes les 30 ticks, halo plus franc |

Au palier 4, les dégâts valent `⌊(30 − valeur) / 5⌋ + 1` : plus la santé mentale est basse, plus ça fait mal. La valeur courante s'affiche en permanence sous le réticule (*Mental: 74*). Les objets « mentaux » (Bandage, Antiseptic, Almond Water) remontent la valeur, et un `mentalFull: 55` garantit un plancher de 55 — ce que le code d'origine ne faisait pas (voir plus bas).

## Le butin et les objets

Un clic sur un bloc de `LOOT_BLOCKS` (`src/game/loot.js`) ouvre une **barre de QTE** ; la réussite donne du butin, l'échec remplace le bloc par autre chose.

| Bloc | QTE | Résultat |
| --- | --- | --- |
| `Crate` | barre de précision (zone 0,2) | 1 à 8 objets (medical 45 / basic 50 / materials 35 / bags 13), le bloc devient des planches |
| `Beacon` | barre de précision (zone 0,25) | même butin, le bloc devient du quartz |
| `_Inactive Radar Back` | barre de précision (zone 0,25) | même butin, le bloc devient du minerai de fer |
| `Sponge` | barre de gravité (« Hold to open! ») | 2 à 7 objets (medical / materials / basic), le bloc devient de l'eau |
| `Brown Mushroom` | barre de progression (« Click to loot ») | 1 à 3 *Backshroom* au sol, le bloc disparaît |
| `Empty Spawner Block` | barre de progression, sans échec possible | répare le générateur (voir l'ascenseur) |
| `Red Concrete` | barre de progression | ferme la porte de l'ascenseur |
| `Lime Concrete` | barre de progression | ouvre la porte de l'ascenseur |

## L'ascenseur et le générateur

La sortie d'un niveau est un puzzle à deux temps :

1. **Réparer le générateur** : la barre du bloc `Empty Spawner Block` ne peut pas échouer, mais elle redescend toute seule — il faut cliquer en rythme. La réparation affiche `Elevator's password is: 4821` : le mot de passe est tiré au démarrage de la partie (`rollPassword`, quatre chiffres) et n'est **pas** le même d'une session à l'autre.
2. **Ouvrir la porte** : `Lime Concrete` ouvre, `Red Concrete` ferme. Chaque clic fait 1/7 ou 1/5 de la barre, et la barre redescend : la porte se manipule, elle ne s'ouvre pas d'un clic.
3. **Le mot de passe** : un bloc `Block of Moonstone` devient un coffre en fer (`Iron Chest`) dont la clé est le mot de passe du moment. C'est le lien entre les deux étapes — le joueur doit l'avoir noté.

Pour descendre d'un niveau, le joueur tient une **`Maple Ladder`** (« Exit Ladder ») et clique sur la sortie, un `Potato Block` : le niveau suivant démarre 20 ticks plus tard. Une échelle sur n'importe quel autre bloc affiche la marche à suivre, en anglais, plutôt que de ne rien faire.

Les tables de butin, les recettes de craft, les noms affichés et les descriptions sont dans `src/data/` (`lootTables.js`, `items.js`, `recipes.js`). Les objets sont des objets Bloxd renommés (`White Carpet` → « Bandage »), avec une description anglaise : c'est le seul texte que le joueur lit dans son inventaire.

## Le vendeur et le vol

Le vendeur ne vend rien : il **rachète** ce que le joueur tient en main, au slot.

| Objet | Prix |
| --- | --- |
| Bread | 75 |
| Apple | 50 |
| Speed Potion | 200 |
| Speed Potion II | 280 |

- Un clic sur le vendeur avec un objet payé (`isBought: true`) crédite l'or et retire l'objet.
- Un objet non payé s'achète au clic (débit de l'or), et la mention « Not Bought » disparaît.
- Sortir de la boutique avec des objets non payés expose à une amende de 500 pièces et à la confiscation, une chance sur deux par objet (`SHOP.stealCatchChance`).
- L'or est stocké dans la base du joueur (`money`) : il survit à la sortie du monde, pas au changement de compte.

## Commandes du propriétaire

Réservées à `OWNER_DB_ID` ; un autre joueur reçoit un refus explicite.

| Commande | Effet |
| --- | --- |
| `/br status` | niveau, file de génération, morceaux posés, timers |
| `/br level <0-5>` | saute à un niveau (0 = tutoriel) |
| `/br reload` | reconstruit le niveau courant |
| `/br reset` | retour au lobby |
| `/br camera` | coupe / réactive les effets de caméra |
| `/br tutorial` | entre ou sort du tutoriel |
| `/br money <n>` | fixe l'or du joueur |
| `/br help` | liste des commandes |

## API publique du monde

Pour les blocs de code et les boutons du monde, le bundle pose un objet unique sur `globalThis.Backrooms` (`src/game/publicApi.js`) — Bloxd n'offre pas de modules aux objets du monde :

| Membre | Rôle |
| --- | --- |
| `version` | version du World Code (`5.0.0`) |
| `level()` / `password()` | niveau courant, mot de passe de l'ascenseur |
| `status()` | diagnostic de la génération (`queued`, `pending`, `placed`, `paused`) |
| `startLevel(n)` / `resetGame()` | piloter la partie |
| `enterTutorial(id)` / `leaveTutorial(id)` | tutoriel |
| `giveShopItem(id, item, n)` | poser un article non payé dans l'inventaire |
| `getGold(id)` / `setGold(id, n)` | porte-monnaie |
| `playerStats(id)` | faim, santé mentale, endurance, épuisement, mode |
| `cameraWarning(id, ticks, alpha, r, g, b)` | halo coloré sur la caméra |
| `blockCamera(id, ticks)` | couper les effets caméra (fondu) |
| `announce(texte)` | message système à tout le monde |

## Développer

```bash
npm install
npm run build     # écrit world-code/worldCode.js
npm run watch     # reconstruit à chaque sauvegarde dans src/
npm run check     # build à jour + syntaxe de chaque fichier source et du bundle
npm test          # 97 tests node:test sur le bundle réel
```

- **Ne modifie jamais `world-code/worldCode.js` à la main** : il est généré. Modifie `src/`, puis `npm run build`.
- Le build **échoue** au-delà de 512 000 caractères, si un fichier source casse la syntaxe, ou si un callback obligatoire a disparu du bundle.
- Les tests n'importent pas `src/` : ils chargent le bundle dans un contexte `vm` avec un faux `api` (`tests/support/harness.js`), exactement comme Bloxd l'exécuterait. Un test qui passe dit donc quelque chose du fichier livré, pas d'une version « de test » du jeu.
- Le workflow [`.github/workflows/world-code-sync.yml`](.github/workflows/world-code-sync.yml) vérifie sur chaque Pull Request que le bundle est à jour, et le reconstruit puis le commite sur `main`.

### Ce que couvrent les tests

| Fichier | Sujet |
| --- | --- |
| `tests/scheduler.test.js` (9) | ordonnanceur : délais, ticks, annulation, coroutines |
| `tests/core.test.js` (22) | endurance, santé mentale, butin, boutique, WFC, caméra — modules purs |
| `tests/data.test.js` (11) | intégrité des tables : modèles, butin, recettes, prix, zones, modes |
| `tests/world.test.js` (14) | bundle réel : arrivée, intro, lobby, compte à rebours, lancement, génération, mort, retour au lobby |
| `tests/gameplay.test.js` (34) | faim, endurance, soins, caisses, boutique et vol, santé mentale, ascenseur, sortie de niveau, commandes, API publique |
| `tests/bundle.test.js` (7) | contraintes du fichier livré : taille, pas d'`import`/`await`/`eval`, callbacks présents, pas d'emoji |

## Ce qui a été corrigé en passant

Le portage n'est pas une traduction ligne à ligne : chaque bug trouvé en lisant l'original est corrigé, commenté au bon endroit, et couvert par un test.

| Bug de l'original | Correction |
| --- | --- |
| Un seul compteur `tickCounter` global, incrémenté une fois **par joueur** à chaque tick : à deux joueurs, la faim et l'endurance tournaient deux fois plus vite | compteurs par joueur (`playerState(id).ticks`) |
| `api.getItemSlot(...).customAttributes` lu à la place de `.attributes.customAttributes` : un vol n'était **jamais** repéré | les deux formes sont lues, le vol fonctionne |
| `mentalFull: 55` (Antiseptic) testé avec `=== true` : l'objet ne soignait rien | un nombre est un plancher garanti |
| Un clic sur le vendeur achetait **et** consommait l'objet tenu en main | retour immédiat après l'achat |
| `startTutorial` n'était appelé nulle part : le tutoriel était inatteignable | `/br tutorial` (voir `enterTutorial`) |
| La caméra gardait son inclinaison quand les effets étaient coupés | `cameraRoll` remis à 0 |
| `resetGame` n'était joignable que par la mort de tous les joueurs | `/br reset` |
| État du joueur écrasé puis lu au départ (deux objets différents) | état lu une seule fois |
| `eval()` et l'objet `S` du Code Loader dans la boucle de génération | ordonnanceur interne, bundle autonome |
| Texte visible avec emojis (`✅`, `❌`) | texte anglais sans emoji ; les icônes passent par les noms d'objets Bloxd |

## Limites connues

- **Niveaux 3 à 5** : un seul chunk de secours, aucun modèle propre. Remplir `CHUNK_TEMPLATES` suffit, aucun code à changer.
- **Un vendeur par boutique** : au-delà de deux vendeurs vivants dans la zone, il n'en apparaît plus (`SHOP.maxSellers`).
- **La santé mentale ne remonte que par les objets** : pas de régénération passive, comme dans l'original.
- **Pas de sauvegarde de niveau** : quitter le monde pendant une partie ne reprend rien ; l'or, lui, est en base.
- **L'API testée est celle du harness** : les signatures suivent la documentation Bloxd, mais seuls les tests et le jeu réel peuvent le confirmer. Un doute sur une signature se règle dans la doc, jamais en supposant.
