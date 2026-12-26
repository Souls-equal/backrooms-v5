/* Règles de statistiques : faim, endurance, trousse de soin.
 *
 * Ces valeurs étaient des variables globales réassignées par `applyGameParams`
 * dans le code d'origine. Elles vivent maintenant dans un objet unique et
 * mutable (`STAT_RULES`) : un mode de jeu le réécrit au lancement d'une partie,
 * et tout le reste du code le lit au moment de l'appel.
 */

/** Valeurs par défaut (mode normal, avant application d'un mode). */
export const DEFAULT_RULES = {
  hungerMax: 100,
  hungerDecay: 1,
  hungerDamage: 5,
  staminaMax: 100,
  /** Drain prévu par la config d'origine ; non utilisé par la boucle, voir README. */
  staminaDrain: 0.7,
  staminaRegen: 0.9,
  minSpeed: 0.3,
  exhaustRecover: 10,
  healTime: 3000,
  moveTolerance: 0.1,
};

/** Règles actives. Lues à chaque tick : jamais copiées dans un module. */
export const STAT_RULES = { ...DEFAULT_RULES };

/** Remet les règles par défaut (démarrage, tests, retour au lobby). */
export function resetRules() {
  Object.assign(STAT_RULES, DEFAULT_RULES);
}

/**
 * Applique un mode de jeu (`GAME_MODES.*`).
 *
 * Seules les clés présentes sont écrasées : un mode partiel hérite du reste
 * des valeurs par défaut, comme le faisait `applyGameParams`.
 */
export function applyGameMode(mode) {
  if (!mode) return STAT_RULES;
  const hunger = mode.stats && mode.stats.hunger;
  if (hunger) {
    if (hunger.max !== undefined) STAT_RULES.hungerMax = hunger.max;
    if (hunger.decay !== undefined) STAT_RULES.hungerDecay = hunger.decay;
    if (hunger.damage !== undefined) STAT_RULES.hungerDamage = hunger.damage;
  }
  const stamina = mode.stats && mode.stats.stamina;
  if (stamina) {
    if (stamina.max !== undefined) STAT_RULES.staminaMax = stamina.max;
    if (stamina.drain !== undefined) STAT_RULES.staminaDrain = stamina.drain;
    if (stamina.regen !== undefined) STAT_RULES.staminaRegen = stamina.regen;
    if (stamina.minSpeed !== undefined) STAT_RULES.minSpeed = stamina.minSpeed;
    if (stamina.exhaustRecovery !== undefined) STAT_RULES.exhaustRecover = stamina.exhaustRecovery;
  }
  const medkit = mode.item && mode.item.medkit;
  if (medkit) {
    if (medkit.healTime !== undefined) STAT_RULES.healTime = medkit.healTime;
    if (medkit.moveTolerance !== undefined) STAT_RULES.moveTolerance = medkit.moveTolerance;
  }
  return STAT_RULES;
}
