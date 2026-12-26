# Architecture

Ce document décrit comment le jeu est découpé, dans quel ordre les choses arrivent à l'exécution, et quelles limites de l'API Bloxd ont été vérifiées. Il s'adresse à qui doit modifier le code, pas à qui joue.

## Trois couches, une seule sortie

```
src/worldCode.js          point d'entrée : assigne les callbacks du moteur, puis boot()
      │
      ├── src/game/       état + effets de bord : session, lobby, génération, butin…
      │        │
      │        ├── src/core/    règles pures : aucun appel à `api`, testables seuls
      │        └── src/data/    tables : niveaux, modèles, butin, objets, recettes, prix
      │
      └── src/utils/      ordonnanceur, messages, géométrie, garde-fous
```

Les flèches ne remontent jamais : `core` ne connaît ni `game` ni `api`, `data` ne contient que des valeurs (aucune fonction impure), `game` lit les deux et écrit l'état. C'est ce qui permet de tester l'endurance, la santé mentale, le butin, la boutique et la sélection de modèles **sans** contexte `vm` (`tests/core.test.js`).

| Module | Rôle | Points d'entrée principaux |
| --- | --- | --- |
| `src/config.js` | positions, zones, rythmes, limites | constantes lues par tout le monde |
| `src/data/armor.js` | pièces d'armure et slots d'équipement (46 à 50) | `ARMOR`, `ARMOR_DESCRIPTION` |
| `src/utils/scheduler.js` | minuteries et coroutines en ticks | `step`, `afterTicks`, `everyTicks`, `runCoroutine`, `sleep`, `until` |
| `src/utils/safe.js` | lecture des joueurs, interruptions, journal d'erreurs | `getOnlinePlayers`, `isNearInterrupt`, `reportError`, `isOwner` |
| `src/utils/perf.js` | coût d'un tick, moyenne glissante | `beginTick`, `endTick`, `tickCostMs` |
| `src/game/session.js` | état du monde (niveau, mode, pause, mot de passe) | `session`, `resetSession`, `rollPassword` |
| `src/game/state.js` | état par joueur, un objet par identifiant | `playerState`, `forgetPlayer`, `setFlag`, `allDead` |
| `src/game/intro.js` | coroutine d'arrivée (textes, items, statistiques) | `introduction` |
| `src/game/lobby.js` | boucle du lobby, compte à rebours, boutique, `startGame`, `resetGame`, tutoriel | `startLobbySystem`, `lobbyTick` |
| `src/game/generation.js` | file de copies de chunks, marqueurs Bedrock | `tick`, `startLevel`, `reloadLevel`, `resetGeneration`, `generationStatus` |
| `src/game/mobs.js` | apparition périodique des silhouettes et des smilers | `startSpawningLoop`, `spawnMonster`, `resetMobs` |
| `src/game/hud.js` | ligne d'interface permanente (code de l'ascenseur), réservée aux joueurs dans le niveau | `updateObjectiveText(options, playerId)` |
| `src/game/effects.js` | coroutine unique : stats, caméra, interface, santé mentale, soins, `setClientOptions` | `effectsCoroutine` |
| `src/game/loot.js` | clics sur blocs, QTE, butin, portes, générateur, sortie de niveau | `onPlayerClick`, `onPlayerFinishQTE` |
| `src/game/inventory.js` | slots verrouillés, armure protégée, objets qui bougent, sacs | `onPlayerMoveInvenItem`, `onPlayerDropItem`, `onPlayerPickedUpItem`, `isArmorSlot` |
| `src/game/loadout.js` | dotation de départ : lampe torche et armure militaire | `equipLoadout`, `equipArmor`, `giveFlashlight` |
| `src/game/shop.js` | or, achat au clic, vol puni | `boughtShopHeld`, `getGold`, `setGold` |
| `src/game/camera.js` | inclinaison, balancement, halos, coupure | `updateCameraEffects`, `startCameraWarningTint`, `blockCameraEffectsTemporarily` |
| `src/game/stats.js` | faim, endurance, santé mentale, soins | `tickStat`, `mentalHealthTick`, `updateMedkits` |
| `src/game/death.js` | mort d'un joueur, corps au sol | `onMobKilledPlayer` |
| `src/game/commands.js` | commandes `/br` du propriétaire | `playerCommand` |
| `src/game/worldApi.js` | actions appelables depuis un bloc de code du monde | `runStartTutorial`, `runStartLevel`, `runMessage`… |
| `src/game/events.js` | réception des callbacks, `try`/`catch` systématique | fonctions `onPlayer…`, `tick` |

## Un tick, dans l'ordre

`src/worldCode.js` reçoit `tick` et appelle `events.tick()` :

1. `step()` — l'ordonnanceur avance d'un tick : rappels dus, puis un pas de chaque coroutine.
2. `generationTick()` — la file de copies avance d'un cran (chargement, copie, marqueur).

Les autres boucles ne sont pas dans `tick` : ce sont des rappels ou des coroutines de l'ordonnanceur.

| Boucle | Forme | Période | Démarrage |
| --- | --- | --- | --- |
| Lobby | `everyTicks(lobbyTick, LOBBY.loopTicks)` | 10 ticks | premier joueur |
| Compte à rebours | `everyTicks(…, LOBBY.countdownTicks)` | 20 ticks | un joueur sur un pad |
| Monstres | `everyTicks(…, MOBS.loopTicks)` | 160 ticks | `startLevel` |
| Effets (stats, caméra, interface, santé mentale) | coroutine infinie | 1 tick | 40 ticks après le premier `onPlayerJoin` |
| Intro | coroutine par joueur | ~160 ticks | `onPlayerJoin` |
| Génération | dans `tick` | 1 tick | toujours (sort si `session.paused` ou niveau 0) |

**Un seul `setClientOptions` par joueur et par tick.** La santé mentale est calculée à chaque tick, la trousse de soin vérifiée un tick sur deux, la barre de faim rafraîchie un tick sur cinq et l'endurance affichée à chaque tick : ces cadences étaient plus lentes dans l'original (un tick sur cinq pour la santé mentale, un sur trois pour les soins, un sur dix pour la barre) parce que le moteur n'avait pas de marge. Voir la mesure dans `npm run bench` et la section du README.

 Les modules écrivent dans `playerState(id).options` (`speedMultiplier`, `crosshairText`, `middleTextLower`, `cameraTint`, `cameraRoll`…) et la coroutine d'effets envoie l'objet entier à la fin du tour. Aucun module n'appelle `setClientOptions` directement : c'est ce qui évite que deux envois s'écrasent.

Au lobby, `middleTextUpper`/`middleTextLower` sont laissés au lobby : les statistiques ne doivent pas effacer le compte à rebours. La règle est **par joueur**, pas par session : un joueur hors du niveau (`inLevel` faux — lobby, tutoriel, sortie de tutoriel) ne reçoit jamais ces deux clés de la coroutine d'effets, même si `session.level` décrit encore le niveau interrompu. C'est ce qui repeignait le HUD du niveau (« Mental: N », code de l'ascenseur) par-dessus celui du lobby quand un tutoriel était lancé depuis un bloc de code, et qui laissait le texte affiché après la sortie. `updateObjectiveText` teste la même chose : `state.inLevel && !state.tutorial`.

## Callbacks du moteur

`src/worldCode.js` est le seul fichier qui affecte les callbacks. Chacun route vers une fonction de `events.js`, qui l'entoure de `try`/`catch` : une exception est journalisée une seule fois (`reportError`, qui plafonne le journal) et le jeu continue.

| Callback | Routage |
| --- | --- |
| `tick` | `step()` puis génération |
| `onPlayerJoin` | préparation de l'état, intro, démarrage des effets |
| `onPlayerLeave` | oubli de l'état du joueur, nettoyage caméra |
| `onPlayerClick` | `loot.onPlayerClick` (bloc, puis entité) |
| `onPlayerJump` | `stats.onPlayerJump` (endurance) |
| `onPlayerFinishQTE` | `loot.onPlayerFinishQTE` |
| `onPlayerFinishChargingItem`, `onPlayerMoveInvenItem`, `onPlayerDropItem`, `onPlayerPickedUpItem`, `onPlayerAttemptOpenChest` | `inventory.js` / `loot.js` |
| `onMobKilledPlayer` | `death.js` |
| `onRespawnRequest` | `death.js`, puis retour au lobby si tout le monde est mort |
| `playerCommand` | `commands.js` (`/br …`) |

## Génération : un pipeline de copies

Un chunk demandé n'est pas copié tout de suite : le moteur doit d'abord **envoyer** le chunk source, et un `getBlock` sur une zone non chargée est exactement ce qui le lui demande.

```
   queue ──shift()──► getBlock(sourceChunk)        état « loading », tick = genTick
                              │  (GENERATION.loadTicks = 3)
                              ▼
                        copyChunk(src, dst)        état « copying », tick = genTick
                              │  (GENERATION.copyTicks = 1)
                              ▼
                   setBlock(marker, "Bedrock")     l'emplacement est libre
```

Un emplacement met donc **4 ticks** à rendre un chunk, et `GENERATION.maxInFlight` emplacements tournent en parallèle : le débit vaut `maxInFlight / 4` chunks par tick. À 12, c'est trois chunks par tick, et une grille de 169 chunks est copiée en **57 ticks** — avant la fin du fondu noir d'arrivée (60 ticks). Le code d'origine menait un seul chunk à la fois, soit 169 ticks de remplissage pendant lesquels le joueur voyait le monde se construire.

- Le **marqueur** est posé au coin du chunk destination (`cx * 32, destCY * 32, cz * 32`). `isChunkPlaced` lit ce bloc : Bedrock → le chunk est déjà là, même après un redémarrage du monde. C'est le seul bloc que le jeu écrit pour se souvenir de quelque chose.
- La file est plafonnée (`GENERATION.queueLimit`) et un cache court (`recentlyQueued`) empêche de remettre deux fois le même chunk en attente.
- Le scan des joueurs tourne autour d'**un** joueur par cycle (`playerIndex`, tous les `GENERATION.scanTicks`), rayon `GENERATION.chunkRadius` : à quatre joueurs, le coût d'un tick reste celui d'un seul scan, même si les copies, elles, sont partagées.
- `session.paused` (retour au lobby) et `session.level === 0` (tutoriel) court-circuitent tout : rien n'est copié hors partie.
- `isNearInterrupt()` sort des boucles longues si le moteur signale une interruption (départ de joueur, fin de monde), pour ne pas travailler sur un état en train de disparaître.

`GENERATION.maxInFlight` est la seule valeur du fichier de configuration qui encode une limite du moteur qu'on ne peut pas mesurer d'ici (le coût serveur d'un `copyChunk`) : elle est réglable à un seul endroit, et `npm run bench` donne le débit attendu avant de la changer.

### Le choix du modèle

`src/core/wfc.js` : tirage au poids parmi les modèles du niveau, filtré par les contraintes de faces (`faces`) par rapport aux chunks déjà posés à gauche et au nord. Si aucun modèle ne satisfait les contraintes, `LEVEL_FALLBACK[level]` est utilisé — jamais un modèle d'un autre niveau.

`tests/data.test.js` vérifie cette règle de l'extérieur : niveaux 1 et 2 → modèles propres, niveaux 3 à 5 → secours.

## Monstres

Un monstre est une `Draugr Huntress` rendue quasi invisible (`setPlayerOpacity` à 0,001) et habillée de blocs : silhouette entièrement noire (type 2), ou **smiler** — corps noir, tête jaune (type 1). Les deux formes existaient dans l'original, seule la silhouette noire était utilisée ; `MOBS.smilerChance` les partage maintenant.

La silhouette est posée **huit ticks après l'apparition**, puis reposée deux fois (`MOBS.meshDelayTicks`, `meshAttempts`, `meshRetryTicks`). Deux raisons : le moteur refuse `updateEntityNodeMeshAttachment` sur une entité qui vient de naître (sans lever d'erreur), et rien ne permet de relire si l'attachement a pris — réattacher un nœud déjà habillé est sans effet, alors qu'un seul essai manqué laisse un monstre invisible, puisque son modèle est transparent. La texture du smiler est `yellow_concrete`, de la même famille que le `black_concrete` de la silhouette : le nom prévu par l'original (`patterned_glass_yellow`) n'existe pas dans le jeu.

Les rayons de traque du type sont posés une fois, au premier niveau (`MOBS.settings` → `setMobDefaults`) : sans eux, le mob garde les valeurs par défaut du moteur. Les dégâts, eux, ne sont pas fixés par le code.

Le spawn suit les traces : toutes les `MOBS.loopTicks` (8 s), la position de chaque joueur est mémorisée ; au troisième échantillon, un monstre apparaît là où le joueur était trois échantillons plus tôt. Au plafond (`MOBS.maxAlive`), c'est **le plus ancien** qui s'efface, juste avant que le nouveau n'apparaisse — vider la carte d'un coup, comme avant, faisait disparaître les monstres sous les yeux des joueurs.

## Équipement du joueur

Deux choses, et pas une de plus, à chaque début de partie (`src/game/loadout.js`) :

- la **lampe torche** `Flashlight` — le vrai objet du jeu ; le code d'origine renommait une `Torch` en « Flash Light » ;
- l'**armure militaire**, cinq pièces dans les slots d'**équipement** 46 à 50 (au-delà des 46 slots d'inventaire, 0 à 45). `api.setItemSlot(playerId, 46..50, …)` vaut « porter ».

L'armure ne se retire pas, et c'est le moteur qui est mis à contribution, pas la logique de jeu : `onPlayerMoveInvenItem` refuse le déplacement (`preventChange`) quand le slot d'origine **ou** d'arrivée est un slot d'armure, ou quand l'objet est une pièce de la dotation ; `onPlayerDropItem` refuse de même (`preventDrop`). Le slot d'arrivée n'est lu que s'il est fourni : le moteur ne passe pas toujours le second index, et le code ne peut pas le supposer.

Corollaire : la dotation est reposée à chaque `startGame`, à chaque `startTutorial` et à chaque `onRespawnRequest` — le lobby vide l'inventaire avec `api.clearInventory`, donc rien ne survit d'une partie à l'autre sauf ce que la dotation remet.

Troisième corollaire, appris en jeu : **on n'écrit pas dans un inventaire fermé**. Pendant l'introduction, `useInventory` vaut `false` et le moteur refuse `setItemSlot` — avec une erreur. `src/game/state.js` tient donc un drapeau `inventoryOn`, mis à jour à chaque `setClientOptions` qui touche `useInventory` (connexion, fin d'introduction, début de partie, retour au lobby, tutoriel) ; `equipArmor` et `giveFlashlight` refusent d'écrire si le drapeau est faux. Conséquence pratique : au lobby après une partie, l'inventaire étant coupé, le joueur n'a pas d'armure — `equipLoadout` la remet au lancement.

Ordre imposé : tout ce qui touche l'inventaire (`clearInventory`, `lockInventorySlots`) passe **avant** `useInventory: false`, jamais après.

Et `clearInventory` vide **tout**, verrous compris : chaque vidage est suivi de `lockInventorySlots` puis de la dotation. C'est vrai dans `resetGame` comme dans `endTutorial` — sortir du tutoriel rendait sinon au joueur ses 46 slots.

Second corollaire, appris en jeu : `api.setPosition` fait recréer l'entité du joueur côté moteur, et l'équipement porté avant le déplacement ne survit pas au téléport. Le joueur arrivait donc dans le niveau **sans armure**, qui « apparaissait ensuite ». `startLevel` repose l'armure deux ticks après l'arrivée, puis à la fin du fondu noir : `setItemSlot` sur le même slot est idempotent, l'appel peut être répété sans risque.

## État : deux objets, aucune copie

- `session` (`src/game/session.js`) : niveau, mode, `started`, `paused`, `lobbyStarted`, `effectsStarted`, `spawningStarted`, `generatorRepaired`, `password`, `counter`.
- `playerState(id)` (`src/game/state.js`) : `mode`, `tutorial`, `dead`, `inLevel`, `hunger`, `mental`, `mentalStage`, `stamina`, `ticks`, `mobSamples`, `options`, `flags`, `healing`…

Les modules importent ces objets et les lisent à l'instant de l'appel. Aucun ne garde une copie d'une valeur qui peut changer : c'est ce qui a remplacé les variables globales du fichier d'origine (`HUNGER_MAX`, `playerHunger`, `currentLevel`…), et c'est aussi ce qui a permis de corriger les compteurs globaux par des compteurs par joueur.

## Ordonnanceur

Bloxd ne garantit pas `setTimeout`/`setInterval` dans le code de monde, et le Code Loader fournissait son propre objet `S`. `src/utils/scheduler.js` fournit les deux formes :

```js
afterTicks(() => resetGame(), 60);           // un rappel, 3 s plus tard
const handle = everyTicks(lobbyTick, 10);    // toutes les 10 ticks
handle.stop();

runCoroutine((function* () {
  yield sleep(10);                            // attendre 10 ticks
  yield until(() => session.started);         // attendre une condition
})());
```

- Un rappel qui lève n'arrête pas les autres ; il est désactivé après 4 échecs consécutifs (sinon une erreur par tick inonderait le chat).
- Une coroutine fautive est **abandonnée** : la relancer reproduirait la même erreur à chaque tick.
- `pending()` et `tickCount()` alimentent `/br status` (nombre d'attentes, tick courant).

## Le bundle

`tools/build-world-code.mjs` :

1. vérifie que chaque fichier `src/**/*.js` passe `node --check` ;
2. bundle esbuild, `format: iife`, `target: es2020`, `platform: neutral` ;
3. compacte les espaces et la syntaxe, **garde les noms** (`minifyIdentifiers: false`), retire les commentaires légaux, tout en ASCII ;
4. refuse un bundle > 512 000 caractères ;
5. vérifie que chaque callback de `CALLBACKS` est affecté et que les appels d'API de `REQUIRED_CALLS` sont présents ;
6. `--check` compare au fichier existant au lieu d'écrire ; `--watch` reconstruit à chaque sauvegarde.

Pourquoi `iife` et pas un module : Bloxd exécute le World Code comme un script global, où les callbacks sont des variables affectées (`tick = …`), pas des exports. Le bundle n'a donc ni `import`, ni `export`, ni `await`.

**Ce que le monde peut appeler.** Un bloc de code ne voit que des noms globaux affectés à plat, `nom = () => {}` : un objet (`globalThis.Backrooms`) ne lui est pas joignable, et un `export` non plus. `src/worldCode.js` termine donc par une section « fonctions appelables depuis les blocs de code », qui affecte chaque action de `src/game/worldApi.js` sous les noms du paste d'origine (`startTutorial`, `endTutorial`, `startLevel`, `resetGame`, `message`, `damage`, `giveShopItem`…). Le build vérifie que chacune est toujours là (`WORLD_FUNCTIONS`) et que la forme est bien une flèche affectée : c'est cette vérification qui manquait quand le tutoriel est devenu inlançable.

## Les tests

`tests/support/harness.js` charge le **bundle généré** dans un `vm.createContext` avec un faux `api` :

- `getBlock` sur un chunk non chargé renvoie `null` et met le chunk en file : il arrive au tick suivant, comme dans le jeu. C'est ce qui rend les tests de génération réalistes (un seul tick d'attente, mais il existe).
- `copyChunk` enregistre la copie et réécrit les blocs du chunk destination depuis la source, pour que les tests puissent lire ce qui a été copié.
- `addQTE` crée une QTE que le test doit terminer lui-même (`world.finishQTE(playerId, true)`), sinon le jeu attend indéfiniment — comme un joueur qui ne clique pas.
- `setRandom(valeur)` remplace `Math.random` **dans le contexte** : les tests de butin et de vol deviennent déterministes sans que le code de jeu sache qu'il est testé.
- Les positions et inventaires sont copiés avec `Array.from` avant d'être rendus : un tableau créé dans le contexte n'est jamais `deepEqual` à un tableau de l'hôte.

Conséquence : un test qui passe dit quelque chose du **fichier livré**, pas d'une version arrangée du jeu.

`tools/bench-tick.mjs` (`npm run bench`) utilise le même harness pour mesurer, pas pour vérifier : coût d'un tick à 1, 2 et 4 joueurs, ticks par seconde, marge par rapport aux 50 ms d'un tick Bloxd, et ticks nécessaires au remplissage d'un niveau. C'est le point de départ obligatoire avant de toucher un rythme ou une limite de `src/config.js`.

## Limites vérifiées de l'API

- `api.getBlock` sur une zone non chargée renvoie `null` ; la valeur arrive un ou deux ticks plus tard. Toute lecture doit être datée (c'est le rôle de `GENERATION.loadTicks`).
- `api.getItemSlot` rend ses champs personnalisés dans `item.attributes.customAttributes` ; `api.getHeldItem` les rend à la racine (`item.customAttributes`). Lire le mauvais des deux fait échouer silencieusement une vérification — c'est le bug du vol dans l'original.
- Un `api.setClientOptions` partiel **remplace** les clés envoyées : d'où l'objet unique par joueur et par tick.
- `api.copyChunk` copie 32 768 blocs en un appel ; c'est l'opération la moins chère du moteur, et toute la génération repose dessus.
- Les callbacks du moteur ne signalent pas leurs erreurs : tout doit être attrapé dans le World Code.
- `api.getPlayerDbId` donne un identifiant permanent (utilisé pour `OWNER_DB_ID` et le propriétaire du coffre) ; un pseudo, non.
- Le coût serveur d'un `copyChunk` n'est pas mesurable depuis le World Code : le bench mesure notre code, pas le moteur. C'est pourquoi le nombre de copies simultanées (`GENERATION.maxInFlight`) reste une valeur prudente et réglable, plutôt qu'une valeur « optimale » calculée.
- Un appel sur une entité fraîchement créée (`updateEntityNodeMeshAttachment`, équipement après un téléport) peut être **ignoré sans erreur** : il faut différer, puis repriser. Un appel qui ne lève rien n'est pas un appel qui a marché.
- `api.now()` sert d'horloge pour les durées longues (soins) et pour la mesure du tick (`utils/perf.js`) ; sa résolution n'est pas garantie, d'où la moyenne glissante sur 100 ticks plutôt qu'une mesure par tick.
