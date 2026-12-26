# Origine du code

Ces deux fichiers sont les **originaux**, conservés tels quels. Ils ne sont ni compilés, ni importés, ni testés : rien dans `src/` ne les lit.

| Fichier | Lignes | Ce que c'était |
| --- | --- | --- |
| `oldCode.js` | 2 489 | le World Code complet, collé d'un bloc dans Bloxd (F8) |
| `codeLoader.js` | 263 | le « Code Loader » : un objet global `S` qui fournissait `wait`, `loop` et des unités d'interruption, avec des marqueurs `[GAME] #N` pour recoller les morceaux de plusieurs pastes |

Le portage vers `src/` a repris la logique, pas la forme :

- les dix sections numérotées du paste (`#1` caméra → `#10` génération) sont devenues des modules nommés ;
- l'objet `S` et les deux `eval()` qui « réinitialisaient les unités d'interruption » ont disparu, remplacés par `src/utils/scheduler.js` ;
- les variables globales (`tickCounter`, `playerHunger`, `currentLevel`, `gameStarted`…) sont devenues `session` et `playerState(id)`.

Les bugs trouvés en lisant ces fichiers sont listés dans le README principal (« Ce qui a été corrigé en passant »), avec la correction et le test qui la couvre.

**Ne pas modifier ces fichiers et ne pas chercher à les faire compiler** : ils datent d'avant le build, et `git log` est là pour retrouver leur histoire si besoin.
