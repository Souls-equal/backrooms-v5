/* Niveaux : où le joueur apparaît, à quelle profondeur se génère la grille, et
 * quel modèle sert de secours.
 *
 * Les coordonnées de spawn sont en blocs ; les modèles, en identifiants de
 * chunks (voir `src/data/templates.js`).
 */

/** Point d'apparition par niveau. Le niveau 0 est le tutoriel (aucune génération). */
export const LEVEL_SPAWN = {
  0: [0, 16, 0],
  1: [5, -303, 5],
  2: [5, -403, 5],
  3: [5, -500, 5],
  4: [5, -603, 5],
  5: [5, -703, 5],
};

/** Couche de chunks (en y) où la grille d'un niveau est copiée. */
export const LEVEL_DEST_CY = {
  1: -10,
  2: -13,
  3: -16,
  4: -19,
  5: -22,
};

/**
 * Chunk de spawn : le premier posé au lancement du niveau, toujours le même.
 * Il garantit qu'un sol existe là où les joueurs arrivent, avant tout autre
 * chunk. `spawnCx`/`spawnCz` sont les coordonnées du chunk de spawn dans la
 * grille (`LEVEL_SPAWN / 32`, soit [0, 0] pour tous les niveaux).
 */
export const LEVEL_SPAWN_CHUNK = {
  1: { name: "L1-A", srcPos: [3, 0, 4], spawnCx: 0, spawnCz: 0 },
  2: { name: "L2-A", srcPos: [3, 0, 6], spawnCx: 0, spawnCz: 0 },
  3: { name: "L3-A", srcPos: [29, 0, 8], spawnCx: 0, spawnCz: 0 },
  4: { name: "L4-A", srcPos: [3, 0, 4], spawnCx: 0, spawnCz: 0 },
  5: { name: "L5-A", srcPos: [3, 0, 4], spawnCx: 0, spawnCz: 0 },
};

/**
 * Modèle de secours : utilisé quand aucun modèle ne satisfait les contraintes
 * de faces d'un niveau. Chaque niveau a le sien pour rester cohérent
 * visuellement.
 */
export const LEVEL_FALLBACK = {
  1: { name: "__fallback_L1__", srcPos: [3, 0, 4] },
  2: { name: "__fallback_L2__", srcPos: [3, 0, 6] },
  3: { name: "__fallback_L3__", srcPos: [29, 0, 8] },
  4: { name: "__fallback_L4__", srcPos: [3, 0, 10] },
  5: { name: "__fallback_L5__", srcPos: [3, 0, 12] },
};

/** Dernier niveau jouable : la sortie du 5 ramène au 1. */
export const MAX_LEVEL = 5;

/** Niveau suivant, en boucle (après le 5 on revient au 1). */
export function nextLevel(level) {
  return (level % MAX_LEVEL) + 1;
}
