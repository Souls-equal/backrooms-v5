/* Mesure du coût d'un tick, pour `/br status`.
 *
 * Le code d'origine n'avait aucune marge : une boucle mal placée se voyait
 * directement en jeu, et il n'y avait aucun moyen de savoir ce que coûtait
 * vraiment un tick. Le moteur actuel a de la place, mais « ça a l'air fluide »
 * n'est pas une mesure : ce module garde une moyenne glissante du temps passé
 * dans `tick`, que le propriétaire peut lire avec `/br status`.
 *
 * L'horloge est `api.now()` quand le moteur la propose (`getNow`), sinon celle
 * du contexte. La mesure porte sur le travail du World Code, pas sur l'attente
 * entre deux ticks : on chronomètre l'appel, pas l'intervalle.
 */

import { getNow } from "./safe.js";

/** Nombre de ticks moyennés avant de publier une valeur. */
const WINDOW_TICKS = 100;

let sumMs = 0;
let samples = 0;
let averageMs = 0;
let worstMs = 0;

/** Début d'un tick : rend l'horodatage à passer à `endTick`. */
export function beginTick() {
  return getNow();
}

/** Fin d'un tick : accumule la durée et publie la moyenne par fenêtre. */
export function endTick(startedAt) {
  const cost = getNow() - startedAt;
  if (!(cost >= 0) || !Number.isFinite(cost)) return;
  sumMs += cost;
  samples += 1;
  if (cost > worstMs) worstMs = cost;
  if (samples < WINDOW_TICKS) return;
  averageMs = sumMs / samples;
  sumMs = 0;
  samples = 0;
}

/** Coût moyen d'un tick, en millisecondes (0 tant que la fenêtre est vide). */
export function tickCostMs() {
  return averageMs;
}

/** Pire tick depuis le dernier `resetPerf`, en millisecondes. */
export function worstTickMs() {
  return worstMs;
}

/** Remet les compteurs à zéro (nouveau monde, tests). */
export function resetPerf() {
  sumMs = 0;
  samples = 0;
  averageMs = 0;
  worstMs = 0;
}
