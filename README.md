# Backrooms — Bloxd.io

Lobby de 2 à 4 joueurs, compte à rebours, puis une descente dans les Backrooms **générée chunk par chunk** : une case du niveau est un modèle de 32 × 32 × 32 copié d'un seul appel. Le code ne lit que ce que tes constructions lui donnent — le **Bedrock** d'un chunk pour savoir s'il est déjà posé, et la table des modèles pour savoir quoi copier.

Le joueur descend de niveau en niveau (1 → 5, puis retour au 1), fouille des caisses et des éponges à coups de barres de précision, mange, court, soigne sa santé mentale, et croise un vendeur qui rachète ce qu'il tient en main — à condition qu'il ait payé.

Les règles de travail du projet sont dans [`AGENT_RULES.md`](AGENT_RULES.md) ; l'architecture, le graphe des modules et le détail de la génération sont dans [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md). Les deux fichiers d'origine (le paste unique de 2 489 lignes et le Code Loader) sont conservés dans [`legacy/`](legacy/) pour référence ; ils ne sont **pas** utilisés par le build.

## Pourquoi ce découpage

Le code d'origine était un seul World Code de 2 489 lignes, sans build, sans tests et sans README. Il fonctionnait, mais chaque correction demandait de retrouver une fonction par son nom, et personne ne pouvait vérifier un comportement sans lancer un monde Bloxd.

| | Avant (`legacy/oldCode.js`) | Maintenant |
| --- | --- | --- |
| Code de jeu | 1 fichier, 2 489 lignes | 41 modules, 4 610 lignes dans `src/` |
| Collé dans Bloxd | le fichier source entier | `world-code/worldCode.js`, 77 187 caractères (15,1 % de la limite de 512 000) |
| Ordonnancement | objet global `S` du Code Loader, `eval()` pour remettre les états | `src/utils/scheduler.js`, aucun `eval` |
| Tests | aucun | 116 tests `node:test` sur le bundle réel, en moins de 3 s |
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
- Le lancement remet les statistiques à zéro, donne la **lampe torche** (`Flashlight`) et l'**armure militaire**, verrouille 36 des 46 slots d'inventaire, puis attend 6 s avant `startGame`.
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

## Les monstres

Deux formes, tirées au sort à chaque apparition (`MOBS.smilerChance`, 35 % de smilers) :

| Forme | Apparence | Comportement |
| --- | --- | --- |
| Silhouette noire | un `Draugr Huntress` rendu invisible et habillé de six blocs noirs | traque le joueur dans un rayon de 64 blocs, s'arrête à 1,2 bloc |
| Smiler | corps noir, tête jaune (`yellow_concrete`) | idem |

Les blocs qui habillent un monstre sont posés **8 ticks après son apparition**, puis reposés deux fois : le moteur refuse `updateEntityNodeMeshAttachment` sur une entité qui vient de naître, sans lever d'erreur — et un monstre dont le corps n'est pas habillé est invisible, puisque son modèle est rendu transparent.

Un monstre n'apparaît pas n'importe où : toutes les 8 s, le jeu mémorise la position de chaque joueur, et au troisième échantillon il en fait surgir un **là où le joueur était 24 s plus tôt** — sur ses traces, donc, jamais dans son dos sans prévenir. Le plafond est de 14 monstres vivants ; au-delà, le plus ancien s'efface pour laisser la place au nouveau.

Les dégâts infligés restent ceux du moteur : le code ne règle que les rayons (`MOBS.settings`). Un monde trop dur ou trop mou se règle donc dans `src/config.js`, sans toucher à la logique.

## La dotation du joueur

Chaque partie repart d'un inventaire vide, puis reçoit exactement deux choses (`src/game/loadout.js`) :

| Objet | Où | Retirable ? |
| --- | --- | --- |
| `Flashlight` | premier slot libre de l'inventaire (0 à 45) | oui, comme n'importe quel objet |
| `Military Helmet` | slot 46 | **non** |
| `Military Chestplate` | slot 47 | **non** |
| `Military Gauntlets` | slot 48 | **non** |
| `Military Leggings` | slot 49 | **non** |
| `Military Boots` | slot 50 | **non** |

Les slots 46 à 50 sont les **slots d'armure** de Bloxd, au-delà des 46 slots d'inventaire : une pièce posée là est portée, pas rangée. L'armure est décrite « Military surplus. It cannot be removed. »

Elle est protégée des trois côtés (`src/game/inventory.js`) : impossible de la sortir de son slot (`preventChange`), impossible de jeter une pièce (`preventDrop`), et impossible de glisser un autre objet **sur** un slot d'armure pour la remplacer. Un objet ordinaire, lui, se déplace et se jette normalement, et les slots verrouillés gardent leur propre protection.

L'armure suit l'**inventaire** : elle n'est posée que lorsque le joueur a un inventaire ouvert (`useInventory: true`). Pendant l'introduction, l'inventaire est coupé et le moteur refuse toute écriture de slot — équiper à ce moment-là lève une erreur. Elle arrive donc à la **fin de l'introduction** (inventaire rendu), au début d'une partie, au début du tutoriel, après le téléport qui ouvre un niveau et à chaque réapparition. Au lobby après une partie, l'inventaire est de nouveau coupé : pas d'armure, et `equipLoadout` la remet au lancement suivant.

Le téléport d'ouverture de niveau fait recréer l'entité du joueur côté moteur, et l'équipement posé avant le déplacement n'y survit pas — d'où deux reposes juste après l'arrivée et à la fin du fondu (`setItemSlot` sur le même slot est idempotent).

Vider l'inventaire (`api.clearInventory`) emporte **aussi les verrous de slots**. Ceux-ci sont donc reposés à chaque vidage : `resetGame` et `endTutorial` appellent tous deux `clearInventory` puis `lockInventorySlots` puis `equipArmor`, dans cet ordre et avant toute coupure de `useInventory`. Sans ça, un joueur sortait du tutoriel avec un inventaire entier.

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
| `/br status` | niveau, file de génération (dont copies en vol), morceaux posés, timers, coût d'un tick, rayon |
| `/br level <0-5>` | saute à un niveau (0 = tutoriel) |
| `/br reload` | reconstruit le niveau courant |
| `/br reset` | retour au lobby |
| `/br camera` | coupe / réactive les effets de caméra |
| `/br tutorial` | entre ou sort du tutoriel |
| `/br money <n>` | fixe l'or du joueur |
| `/br help` | liste des commandes |

## Fonctions pour les blocs de code

Un bloc de code du monde ne peut appeler **qu'une fonction affectée à un nom global**, sous la forme `nom = () => {}` — exactement la forme des callbacks du moteur. Un objet (`globalThis.Backrooms.startTutorial`) n'est **pas** joignable depuis un bloc de code : c'est ce qui empêchait le tutoriel de démarrer. Le bundle affecte donc chaque action à plat, avec les noms du paste d'origine, pour que les boutons déjà posés continuent de fonctionner.

Implémentations : [`src/game/worldApi.js`](src/game/worldApi.js). Affectations : [`src/worldCode.js`](src/worldCode.js). Chacune est enveloppée : une erreur est journalisée, l'appel rend `undefined`, le tick continue.

### Tutoriel

```js
// dans un bloc de code du monde
startTutorial(playerId);   // le joueur passe en tutoriel, le lobby continue pour les autres
endTutorial(playerId);     // il revient au lobby
```

### Partie

| Fonction | Rôle |
| --- | --- |
| `startTutorial(playerId)` | tutoriel pour un joueur (le lobby continue pour les autres) |
| `endTutorial(playerId)` | sortie du tutoriel (retour au lobby) |
| `startLevel(n)` | lance un niveau (0 = tutoriel, 1 à 5) |
| `resetGame()` | retour au lobby |
| `startLobbySystem()` | (re)démarre la boucle du lobby |

`endTutorial(playerId)` remet le joueur **et son interface** au lobby : les slots verrouillés et l'armure sont reposés, la boucle du lobby reprend, et le HUD du niveau (« Mental: N », code de l'ascenseur) ne revient pas — la règle est par joueur (`inLevel`), pas par session.

### Boutique, inventaire, monstres

| Fonction | Rôle |
| --- | --- |
| `giveShopItem(playerId, itemName, n)` | pose un article non payé dans l'inventaire |
| `trySpawnSeller(playerId)` | fait venir le vendeur dans la boutique |
| `lockInventorySlots(playerId, n)` / `unlockSlot(playerId, n)` | verrouille / libère des slots |
| `spawnMonster(type, position)` | fait apparaître un monstre (1 = smiler, 2 = silhouette) |
| `setMobDefaults(mobType, settings)` | réglages par défaut d'un type de mob |
| `spawnDeadBody(position)` | laisse un corps à cet endroit |

### Caméra, messages, statistiques

| Fonction | Rôle |
| --- | --- |
| `toggleCameraEffects(playerId)` | coupe / réactive les effets caméra |
| `startCameraWarningTint(playerId, ticks, alpha, r, g, b)` | halo coloré sur la caméra |
| `blockCameraEffectsTemporarily(playerId, ticks)` | suspend les effets (fondu) |
| `message(playerId, text, color, time)` | message privé, aux couleurs du jeu |
| `damage(playerId, n)` / `changeHunger(playerId, n)` | dégâts (négatif = soin) / faim |
| `getGold(playerId)` / `setGold(playerId, n)` | porte-monnaie |

### Diagnostic

| Fonction | Rôle |
| --- | --- |
| `backroomsVersion()` | version du World Code |
| `backroomsLevel()` / `backroomsPassword()` | niveau courant, mot de passe de l'ascenseur |
| `backroomsStatus()` | `{level, paused, queued, inFlight, placed, tickMs, worstTickMs}` |
| `backroomsPlayerStats(playerId)` | `{hunger, mental, stamina, exhausted, tutorial, mode, dead}` |

Le build **échoue** si l'une de ces fonctions n'est plus affectée à plat (`tools/build-world-code.mjs`, liste `WORLD_FUNCTIONS`) : c'est la régression qui avait rendu le tutoriel inlançable, et elle ne peut plus passer inaperçue.

## Développer

```bash
npm install
npm run build     # écrit world-code/worldCode.js
npm run watch     # reconstruit à chaque sauvegarde dans src/
npm run check     # build à jour + syntaxe de chaque fichier source et du bundle
npm run bench     # coût d'un tick et temps de remplissage d'un niveau
npm test          # 116 tests node:test sur le bundle réel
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
| `tests/world.test.js` (18) | bundle réel : arrivée, intro, lobby, compte à rebours, lancement, génération (pipeline, marqueurs), monstres, mort, retour au lobby |
| `tests/gameplay.test.js` (48) | faim, endurance, soins, caisses, boutique et vol, santé mentale, dotation et armure, ascenseur, sortie de niveau, commandes, API publique |
| `tests/bundle.test.js` (8) | contraintes du fichier livré : taille, pas d'`import`/`await`/`eval`, callbacks présents, pas d'emoji |

## Ce que le moteur d'aujourd'hui permet

Le code d'origine était réglé pour un Bloxd qui n'avait presque pas de marge : un chunk copié par tick, une santé mentale calculée un tick sur cinq, des monstres toutes les 12 s et plafonnés à 10. Ces limites n'ont plus lieu d'être, alors elles ont été mesurées puis relevées — pas au hasard.

```bash
npm run bench
```

```
joueurs | µs/tick | ticks/s | marge  | remplissage | chunks | monstres
--------|---------|---------|--------|-------------|--------|---------
      1 |    62.6 |   15982 |   ×799 |    57 ticks |    169 |        4
      2 |    69.6 |   14376 |   ×719 |    57 ticks |    169 |        8
      4 |   101.0 |    9899 |   ×495 |    57 ticks |    169 |       14
```

Un tick du World Code coûte **moins de 0,15 ms** pour 50 ms de budget (20 ticks/s) : la marge est de plusieurs centaines de fois. Les chiffres exacts bougent d'une machine à l'autre et d'un lancement à l'autre — c'est l'ordre de grandeur qui compte, et la commande pour le revérifier. La mesure porte sur ce qui nous appartient — le faux `api` ne simule pas le coût serveur d'un `copyChunk`. C'est pour ça que la seule valeur qui dépend vraiment du moteur, le nombre de copies simultanées, reste réglable en un endroit (`GENERATION.maxInFlight`, dans [`src/config.js`](src/config.js)) et commentée comme telle.

| Ce qui était bridé | Avant | Maintenant | Effet en jeu |
| --- | --- | --- | --- |
| Copies de chunks | 1 à la fois, 121 chunks (rayon 5) | pipeline de 12 copies, 169 chunks (rayon 6) | le niveau est copié en **57 ticks au lieu de 169**, donc **avant la fin du fondu noir** de 60 ticks : on n'arrive plus dans un monde qui se construit sous les pieds, et le bord du monde est plus loin |
| Santé mentale | calculée un tick sur cinq (0,1 par appel) | calculée à chaque tick (0,02 par tick) | même rythme de jeu, mais l'affichage et les paliers tombent au bon moment |
| Endurance et faim | texte toutes les 2 ticks, barre toutes les 10 | texte à chaque tick, barre toutes les 5 | les compteurs ne sautent plus |
| Monstres | 1 toutes les 48 s par joueur, plafond 10, une seule forme | 1 toutes les 24 s, plafond 14, deux formes | le monde est habité ; le « smiler » (tête jaune, corps invisible) existait déjà dans le code sans être utilisé |
| Rayons de traque | valeurs par défaut du moteur | explicites (`chaseRadius` 64, `hostilityRadius` 24, `stoppingRadius` 1,2) | le monstre ne vous ignore plus à dix blocs ni ne vous suit à travers tout le niveau |
| Plafond de monstres atteint | toute la carte vidée d'un coup | le plus ancien s'efface | plus de disparition en masse sous les yeux des joueurs |
| Diagnostic de performance | aucun | `npm run bench` et une ligne de `/br status` | on sait ce que coûte un tick, en test comme en jeu |

Deux ajouts d'interface vont avec : la ligne du haut affiche le **code de l'ascenseur** une fois le générateur réparé (il n'était donné qu'une fois, dans un chat qui défile), et `/br status` affiche le **coût d'un tick**, le pire tick et le rayon de génération.

Rien de tout cela ne touche à l'équilibrage des prix, des soins ou des niveaux : les valeurs de jeu sont celles de l'original, seules les limites techniques ont bougé. `npm run bench` reste la référence pour savoir si elles peuvent bouger encore.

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
- **Le débit des copies n'est pas mesuré** : `npm run bench` mesure le World Code, pas le coût serveur d'un `copyChunk`. Si un monde saccade à l'arrivée dans un niveau, la première chose à baisser est `GENERATION.maxInFlight` (12) dans `src/config.js`.
- **L'API testée est celle du harness** : les signatures suivent la documentation Bloxd, mais seuls les tests et le jeu réel peuvent le confirmer. Un doute sur une signature se règle dans la doc, jamais en supposant.
