/* Ordonnanceur en ticks — remplace l'objet global `S` du Code Loader.
 *
 * Bloxd n'offre pas de minuterie fiable pour du code de monde : `setTimeout` et
 * `setInterval` natifs ne sont pas garantis, et le Code Loader fournissait son
 * propre objet `S` (variable globale externe). Le World Code généré est
 * autonome : tout ce qui doit arriver « dans un moment » est donc une liste de
 * rappels ou de coroutines avancés par `step()`, appelé une fois par tick.
 *
 * Deux formes, comme dans le code d'origine :
 *   - `afterTicks(fn, n)`   un rappel unique dans n ticks ;
 *   - `everyTicks(fn, n)`   un rappel toutes les n ticks, jusqu'à `stop()`.
 * Et pour les séquences longues, une coroutine :
 *   runCoroutine((function* () {
 *     yield sleep(4);        // attend 4 ticks
 *     yield until(() => pret); // attend que la condition soit vraie
 *   })());
 *
 * Un rappel qui lève n'arrête pas les autres : l'erreur est journalisée une
 * fois (via `reportError` de `safe.js`) et le rappel est désactivé après
 * plusieurs échecs consécutifs, pour ne pas inonder le chat à chaque tick.
 */

import { reportError } from "./safe.js";

const MAX_CONSECUTIVE_FAILURES = 4;

let currentTick = 0;
let timers = [];
let coroutines = [];

function push(callback, delayTicks, intervalTicks) {
  const timer = {
    callback,
    nextTick: currentTick + Math.max(0, Math.ceil(Number(delayTicks) || 0)),
    interval: Math.max(0, Math.ceil(Number(intervalTicks) || 0)),
    active: true,
    failures: 0,
  };
  timers.push(timer);
  return {
    stop() {
      timer.active = false;
    },
  };
}

/** Exécute `callback` au tick courant + `delayTicks`, une seule fois. */
export function afterTicks(callback, delayTicks) {
  return push(callback, delayTicks, 0);
}

/** Exécute `callback` tous les `intervalTicks`, indéfiniment. */
export function everyTicks(callback, intervalTicks) {
  return push(callback, intervalTicks, Math.max(1, Math.ceil(Number(intervalTicks) || 1)));
}

/** Attente d'une coroutine : `yield sleep(4)` reprend dans 4 ticks. */
export function sleep(ticks) {
  return { t: Math.max(0, Math.ceil(Number(ticks) || 0)) };
}

/** Attente d'une coroutine : `yield until(fn)` reprend quand `fn()` est vrai. */
export function until(condition) {
  return { fn: condition };
}

/** Démarre une coroutine (une fonction génératrice) : elle avance d'un pas par tick. */
export function runCoroutine(generator) {
  coroutines.push({ generator, nextTick: currentTick, condition: null });
}

/** Avance d'un tick. Appelé une fois par `tick` Bloxd. */
export function step() {
  currentTick++;

  if (timers.length > 0) {
    const due = [];
    const kept = [];
    for (let i = 0; i < timers.length; i++) {
      const timer = timers[i];
      if (!timer.active) continue;
      if (timer.nextTick <= currentTick) due.push(timer);
      kept.push(timer);
    }
    timers = kept;
    for (let i = 0; i < due.length; i++) {
      const timer = due[i];
      try {
        timer.callback();
        timer.failures = 0;
      } catch (error) {
        timer.failures++;
        reportError("rappel planifié", error);
        if (timer.failures >= MAX_CONSECUTIVE_FAILURES) timer.active = false;
      }
      if (!timer.active) continue;
      if (timer.interval > 0) timer.nextTick = currentTick + timer.interval;
      else timer.active = false;
    }
  }

  if (coroutines.length === 0) return;
  const running = coroutines;
  coroutines = [];
  for (let i = 0; i < running.length; i++) {
    const coroutine = running[i];
    if (coroutine.nextTick > currentTick) {
      coroutines.push(coroutine);
      continue;
    }
    if (coroutine.condition && !coroutine.condition()) {
      coroutines.push(coroutine);
      continue;
    }
    let result;
    try {
      result = coroutine.generator.next();
    } catch (error) {
      /* Une coroutine fautive est abandonnée : la relancer au tick suivant
       * reproduirait la même erreur, une fois par tick. */
      reportError("coroutine", error);
      continue;
    }
    if (result.done) continue;
    const value = result.value || {};
    coroutine.nextTick = value.t ? currentTick + value.t : currentTick;
    coroutine.condition = value.fn || null;
    coroutines.push(coroutine);
  }
}

/** Nombre d'attentes encore actives (diagnostic `/br status`). */
export function pending() {
  let count = 0;
  for (let i = 0; i < timers.length; i++) if (timers[i].active) count++;
  return count + coroutines.length;
}

/** Tick courant, en ticks depuis le chargement du monde. */
export function tickCount() {
  return currentTick;
}

/** Vide les files et remet l'horloge à zéro. Réservé aux tests. */
export function reset() {
  currentTick = 0;
  timers = [];
  coroutines = [];
}
