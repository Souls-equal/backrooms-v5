/* Santé mentale : décroissance, paliers et dégâts.
 *
 * La valeur descend de 0,02 par tick, soit 0,4 par seconde : 100 → 0 en 250 s
 * de jeu effectif, exactement le rythme du code d'origine (0,1 toutes les cinq
 * ticks). Le calcul, lui, se fait maintenant à chaque tick, pour que l'affichage
 * et les paliers tombent au bon moment. Chaque palier franchi est annoncé une
 * seule fois (le palier ne redescend jamais dans la partie).
 *
 * Module pur : aucun appel à `api`.
 */

/** Points de santé mentale perdus par tick (0,4 par seconde). */
export const MENTAL_DECAY_PER_TICK = 0.02;

/** Paliers, du plus haut au plus bas : `at` = valeur déclenchante. */
export const MENTAL_STAGES = [
  { stage: 1, at: 70, text: "You feel strange...", color: "gray", sound: "horrorAccent1", soundPitch: 1 },
  { stage: 2, at: 50, text: "Something is wrong...", color: "yellow", sound: "horrorAccent1", soundPitch: 1 },
  { stage: 3, at: 30, text: "Low Mental Health...", color: "red", sound: "horrorAccent1", soundPitch: 1 },
  { stage: 4, at: 10, text: "YOU ARE LOSING YOUR MIND", color: "red", sound: "horrorMaleDrone", soundPitch: 1 },
];

/** Palier atteint pour une valeur donnée (0 = aucun). */
export function stageFor(value) {
  let reached = 0;
  for (let i = 0; i < MENTAL_STAGES.length; i++) {
    if (value <= MENTAL_STAGES[i].at) reached = MENTAL_STAGES[i].stage;
  }
  return reached;
}

/** Palier nouvellement franchi, ou `null` si le joueur était déjà plus bas. */
export function newlyReachedStage(currentStage, value) {
  const next = stageFor(value);
  if (next <= currentStage) return null;
  for (let i = 0; i < MENTAL_STAGES.length; i++) {
    if (MENTAL_STAGES[i].stage === next) return MENTAL_STAGES[i];
  }
  return null;
}

/** Dégâts infligés par tick de « perte de contrôle » (palier 4). */
export function damageFor(value) {
  return Math.floor((30 - value) / 5) + 1;
}

/** Une valeur de santé mentale reste toujours dans [0, 100]. */
export function clampMental(value) {
  return Math.max(0, Math.min(100, value));
}

/**
 * Effet d'un objet : `mental` ajoute des points, `mentalFull` remet à un
 * plancher (`true` = 100, un nombre = ce nombre de points).
 *
 * Dans le code d'origine, `mentalFull: 55` (Antiseptique) ne déclenchait rien :
 * la condition testait `=== true`. Un nombre est désormais interprété comme le
 * niveau minimum garanti, ce qui rend l'objet utile comme sa description
 * l'annonce (« Heals mental health »).
 */
export function restoreMental(value, effect) {
  let next = value;
  if (effect.mental !== undefined) next = clampMental(next + effect.mental);
  if (effect.mentalFull === true) next = 100;
  else if (typeof effect.mentalFull === "number") next = Math.max(next, clampMental(effect.mentalFull));
  return next;
}
