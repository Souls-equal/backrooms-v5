/* Vie : le seul chemin de dégâts du jeu.
 *
 * `damage()` accepte une valeur négative — soigner — comme dans le code
 * d'origine : c'est ce que fait la trousse de soin. Un joueur dont la vie
 * tombe sous 1 laisse un corps (voir `death.js`).
 */

import { spawnDeadBody } from "./death.js";
import { reportError } from "../utils/safe.js";

/**
 * Applique un changement de vie.
 *
 * @param {string} playerId joueur
 * @param {number} amount points de dégâts (négatif = soin)
 */
export function damage(playerId, amount) {
  try {
    const position = api.getPosition(playerId);
    const before = api.getHealth(playerId);
    if (before !== null && before !== undefined) api.applyHealthChange(playerId, -amount);
    const after = api.getHealth(playerId);
    if (after !== null && after !== undefined && after < 1 && position) spawnDeadBody(position);
  } catch (error) {
    reportError("damage", error);
  }
}
