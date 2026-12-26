/* Endurance : une valeur, un état d'épuisement, un multiplicateur de vitesse.
 *
 * Module pur (aucun appel à `api`) : c'est ce qui le rend testable. La règle
 * d'origine est conservée telle quelle — un saut compte comme un sprint
 * pendant deux ticks, l'endurance ne remonte que hors sprint, et l'épuisement
 * (valeur à 0) ne se lève qu'au-dessus du seuil `exhaustRecover`.
 */

/** Durée pendant laquelle un saut est considéré comme un sprint, en ticks. */
export const SPRINT_WINDOW_TICKS = 2;

/** Multiplicateur de vitesse minimum quand le joueur sprinte à pleine endurance. */
export const SPRINT_SPEED_FLOOR = 1.65;

/** État d'endurance d'un joueur qui arrive dans le monde. */
export function createStamina(staminaMax) {
  return {
    value: staminaMax === undefined ? 100 : staminaMax,
    isExhausted: false,
    isRunning: false,
    lastJumpTick: 0,
  };
}

/** Un saut coûte un point d'endurance et ouvre la fenêtre de sprint. */
export function applyJump(stamina, tick) {
  stamina.value = Math.max(0, stamina.value - 1);
  stamina.lastJumpTick = tick;
  return stamina;
}

/** Le joueur est-il considéré en sprint à ce tick ? */
export function isSprinting(stamina, tick) {
  return tick - (stamina.lastJumpTick || 0) <= SPRINT_WINDOW_TICKS;
}

/**
 * Avance l'endurance d'un tick et renvoie le multiplicateur de vitesse.
 *
 * @param {object} stamina état mutable du joueur
 * @param {number} tick compteur de ticks du joueur
 * @param {object} rules `STAT_RULES`
 */
export function stepStamina(stamina, tick, rules) {
  const sprinting = isSprinting(stamina, tick);
  if (!sprinting) {
    stamina.value = Math.min(rules.staminaMax, stamina.value + rules.staminaRegen);
  }
  const percent = stamina.value / rules.staminaMax;
  if (stamina.value <= 0) stamina.isExhausted = true;
  if (stamina.value >= rules.exhaustRecover) stamina.isExhausted = false;

  let multiplier;
  if (stamina.isExhausted) multiplier = rules.minSpeed;
  else if (sprinting) multiplier = Math.max(SPRINT_SPEED_FLOOR, 2 * percent);
  else multiplier = 1;

  stamina.isRunning = sprinting;
  return multiplier;
}
