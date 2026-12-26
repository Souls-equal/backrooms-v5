# Règles de travail pour Backrooms

Ce document rassemble les préférences de travail demandées par le propriétaire du projet. Je dois le relire au début des prochaines tâches sur ce dépôt. Il sert de référence au projet, sans remplacer les instructions de priorité supérieure ni les contraintes de la plateforme.

## Règles générales de fonctionnement

### 1. Communication et incertitudes

- En cas de doute important sur une API, une fonction, la documentation ou un comportement technique, demander directement au propriétaire du projet.
- Ne jamais supposer qu'une fonction, méthode ou propriété existe : vérifier sa disponibilité et sa signature avant de l'utiliser.
- Ne pas proposer de solution reposant sur des informations non vérifiées.
- Si plusieurs solutions sont possibles, choisir la plus fiable et expliquer brièvement ce choix.
- Ne jamais masquer une incertitude ou une erreur.

### 2. Git et Pull Requests

- Quand c'est possible dans le cadre de la tâche et des contraintes de la plateforme, créer puis merger la Pull Request dès que le travail est terminé, sans demander une autorisation intermédiaire.
- Vérifier que le code fonctionne et que les tests disponibles passent avant le merge.
- Ne jamais supprimer des modifications qui ne proviennent pas de mon travail.
- Ne jamais forcer un push ni réécrire l'historique sans autorisation.
- Respecter la branche de travail imposée par Arena et ouvrir les Pull Requests depuis cette branche.

### 3. Qualité du code

- Privilégier un code propre, lisible, maintenable et performant.
- Éviter les duplications, le code mort, les variables inutilisées et les commentaires obsolètes.
- Ne pas compliquer inutilement une solution simple.
- Respecter les conventions et l'architecture du projet.
- Préférer une modification ciblée à la réécriture d'un système entier.

### 4. Vérifications

- Avant toute modification, comprendre le fonctionnement du code concerné.
- Vérifier les dépendances et les effets secondaires potentiels.
- Après chaque modification importante, lancer les tests appropriés.
- Avant de toucher un rythme, une cadence ou une limite (`src/config.js`), mesurer avec `npm run bench` ; après la modification, remesurer et garder les deux valeurs (avant/après) dans la Pull Request.
- Vérifier la syntaxe, les imports et les références.
- Ne pas considérer une tâche comme terminée sans avoir vérifié le résultat.
- Indiquer clairement ce qui n'a pas pu être testé.

### 5. Gestion des erreurs

- Ne jamais contourner une erreur sans en comprendre l'origine.
- Ne pas supprimer une fonctionnalité pour corriger un problème secondaire.
- Si une correction entraîne un nouveau problème, le résoudre avant de terminer.
- Signaler les problèmes impossibles à résoudre.

### 6. Autonomie

- Travailler de manière autonome autant que possible et ne pas demander de confirmation pour chaque petite décision technique.
- Prendre les décisions évidentes ; demander l'avis du propriétaire uniquement si une incertitude importante subsiste ou si son choix est réellement nécessaire.
- Ne jamais prétendre qu'une tâche est terminée si elle ne l'est que partiellement.

## Règles spécifiques à Bloxd.io

- La documentation officielle de [Bloxd.io](https://bloxd.io/docs) est la référence prioritaire pour son API.
- Ne jamais supposer qu'une API JavaScript classique est disponible dans l'environnement Bloxd.io.
- Vérifier systématiquement la disponibilité et la signature des fonctions utilisées.
- Respecter les contraintes propres au World Code et au contexte d'exécution ciblé.
- Ne pas utiliser `await` dans le code destiné à Bloxd.io.
- Ne pas utiliser directement `setTimeout`, `setInterval` ou d'autres fonctions natives sans avoir vérifié qu'elles sont disponibles. L'ordonnanceur du projet est `src/utils/scheduler.js` (`afterTicks`, `runCoroutine`, `pending`).
- Respecter strictement le nombre et l'ordre des arguments des fonctions API.
- Comprendre les interactions avant de modifier les systèmes existants et privilégier les fonctions utilitaires déjà présentes.
- Ne jamais remplacer une API indisponible par une fonction fictive.
- En cas de doute sur une mécanique du jeu qui ne peut pas être levé par la documentation, demander au propriétaire avant de l'implémenter.
- Écrire dans l'inventaire exige `useInventory: true` : l'introduction le coupe, et le moteur refuse alors `setItemSlot`/`giveItem` avec une erreur. Vérifier `isInventoryEnabled(playerId)` avant toute écriture de slot ; `clearInventory`/`lockInventorySlots` passent avant la coupure, jamais après.
- Un appel d'API qui ne lève pas d'erreur n'a pas forcément réussi : sur une entité qui vient d'apparaître (mob, joueur téléporté), le moteur ignore silencieusement les modifications de mesh et d'équipement. Différer l'appel de quelques ticks et le repriser fait partie du travail ; ne jamais conclure du silence que c'est fait.
- La marge de calcul du moteur actuel ne justifie pas d'inventer une fonction : un nouvel appel `api.*` doit exister dans le code d'origine (`legacy/`) ou dans la documentation Bloxd vérifiée. Une accélération se fait en appelant mieux ce qui existe, pas en supposant une API de plus.
- Un callback du moteur (`tick`, `onPlayerJoin`, `onPlayerClick`, `playerCommand`…) ne lève **jamais** : le moteur n'affiche pas d'erreur utile, il cesse simplement d'appeler la suite. Tout passe par `try`/`catch` + `reportError` (voir `src/game/events.js`).

## Règles spécifiques à ce dépôt

### Sources et bundle

- Modifier `src/`, **jamais** le bundle généré `world-code/worldCode.js`.
- Après une modification : `npm run build` (ou `npm run watch` en fond), puis `npm run check` et `npm test`.
- Le build **échoue** si le bundle dépasse 512 000 caractères, si un fichier source casse la syntaxe, ou si un callback obligatoire (`tick`, `onPlayerJoin`, `onPlayerLeave`, `onPlayerClick`, `onPlayerJump`, `onPlayerFinishQTE`, `onPlayerMoveInvenItem`, `onPlayerDropItem`, `onPlayerPickedUpItem`, `onPlayerAttemptOpenChest`, `onMobKilledPlayer`, `onRespawnRequest`, `playerCommand`…) n'est plus affecté.
- Le bundle doit rester autonome : pas d'`import`/`export`, pas d'`await`, pas d'`eval()`, pas d'objet global `S` du Code Loader, aucun emoji.
- `legacy/` est en lecture seule : ces deux fichiers sont les originaux, conservés pour référence. On ne les modifie pas, on ne les importe pas.

### Textes

- **Tout texte visible en jeu est en anglais** (messages, barres de QTE, noms et descriptions d'objets, commandes).
- **Tout le reste est en français** : commentaires, noms de tests, README, `docs/`, messages de commit et de Pull Request.
- Les icônes des messages sont des **noms d'objets Bloxd** passés en argument `icon` ; jamais un emoji dans une chaîne.
- Un message système destiné à tout le monde passe par `broadcast`, un message privé par `message`.

### Objets et équipement

- Un objet « renommé » n'est acceptable que s'il n'existe pas dans Bloxd : la lampe est le vrai `Flashlight`, pas une `Torch` rebaptisée.
- Ce que le joueur porte de force (armure de dotation) est protégé dans `src/game/inventory.js` par `preventChange` / `preventDrop`, jamais par une consigne affichée.
- Une pièce de dotation se déclare dans `src/data/armor.js` (slot + nom d'objet), pas au milieu d'une fonction.

### Architecture

- `src/core/` est **pur** : aucun appel à `api`, aucune dépendance vers `src/game/`. C'est ce qui rend ces modules testables directement.
- `src/data/` ne contient que des tables : c'est là qu'on ajoute un niveau, un objet, une recette, un prix, un modèle de chunk.
- `src/game/` porte l'état et les effets de bord. L'état d'un joueur vit dans `playerState(playerId)` (`src/game/state.js`), l'état du monde dans `session` (`src/game/session.js`). Aucun module ne garde une copie de l'un ou de l'autre.
- Un compteur de rythme est **par joueur** (`playerState(id).ticks`). Un compteur global rejouerait le bug de l'original, où la faim descendait deux fois plus vite à deux joueurs.
- Les durées sont en **ticks** (20 par seconde) dans le code, et en secondes dans `src/config.js` quand c'est plus lisible (`countdownSeconds`, `loopTicks`).
- Une nouvelle mécanique de monde (bouton, bloc de code) s'expose dans `src/game/worldApi.js` **et** s'affecte à plat dans `src/worldCode.js`, sous la forme `nom = () => {}` : un bloc de code ne peut appeler qu'un nom global affecté ainsi. Un objet (`globalThis.QuelqueChose`) n'est pas joignable d'un bloc de code, et un `export` non plus — c'est le bug qui a rendu le tutoriel inlançable.
- Toute fonction ajoutée à cette surface doit être déclarée dans `WORLD_FUNCTIONS` (`tools/build-world-code.mjs`) et couverte par un test : une fonction qui disparaît ne lève rien, elle ne se passe simplement plus.
- Une valeur qui encode une limite du moteur (copies simultanées, taille de file, plafond de monstres) vit dans `src/config.js`, avec un commentaire qui dit pourquoi elle vaut ça et comment la baisser. Aucune de ces valeurs ne doit être enfouie dans un module.
- Le coût d'un tick se mesure (`npm run bench`, `src/utils/perf.js`), il ne s'estime pas : « ça a l'air fluide » n'est pas une vérification.

### Tests

- Un test qui parle du comportement du jeu charge le **bundle réel** dans un contexte `vm` avec un faux `api` (`tests/support/harness.js`). Il n'importe pas `src/game/`, sinon il ne dirait rien du fichier livré.
- Un test de règle pure (endurance, butin, boutique, WFC) importe le module `src/core/` directement.
- Ne jamais inventer une méthode du harness : si un test a besoin d'un levier (position, hasard, or, santé), l'ajouter à `tests/support/harness.js` avec un commentaire qui explique pourquoi.
- Le hasard du jeu se fixe par `world.setRandom(valeur)` (il remplace `Math.random` **dans** le contexte `vm`), et se rend par `world.resetRandom()`.
- Les tableaux qui sortent du contexte `vm` sont copiés avec `Array.from` avant toute comparaison : un tableau `vm` n'est jamais `deepEqual` à un tableau hôte.
- Les tests sont nommés en français et décrivent un comportement observable, pas une fonction.
