/* Modes de jeu : seuils de faim/endurance, durée de soin, niveau de départ.
 *
 * Un mode est un jeu de règles complet : `startGame` en applique un à
 * `STAT_RULES`, et le niveau de départ est sa propriété `level`.
 */

export const GAME_MODES = {
  normal: {
    stats: {
      hunger: { max: 100, decay: 1, damage: 5 },
      stamina: { max: 100, drain: 0.7, regen: 0.4, minSpeed: 0.3, exhaustRecovery: 15 },
    },
    item: { medkit: { healTime: 3000, moveTolerance: 0.1 } },
    level: 1,
  },
  hardcore: {
    stats: {
      hunger: { max: 100, decay: 2.5, damage: 10 },
      stamina: { max: 100, drain: 1.5, regen: 0.2, minSpeed: 0.3, exhaustRecovery: 20 },
    },
    item: { medkit: { healTime: 6000, moveTolerance: 0.1 } },
    level: 1,
  },
  tutorial: {
    stats: {
      hunger: { max: 100, decay: 1, damage: 1 },
      stamina: { max: 100, drain: 0.5, regen: 0.5, minSpeed: 0.3, exhaustRecovery: 15 },
    },
    item: { medkit: { healTime: 2000, moveTolerance: 1.5 } },
    level: 0,
  },
};

/** Mode utilisé quand rien n'est précisé. */
export const DEFAULT_MODE = "normal";

/** Retrouve un mode par son nom, sans jamais renvoyer `undefined`. */
export function modeByName(name) {
  if (typeof name === "string" && GAME_MODES[name]) return GAME_MODES[name];
  return GAME_MODES[DEFAULT_MODE];
}
