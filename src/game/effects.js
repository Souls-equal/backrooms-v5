/* Coroutine d'effets : un tour par tick, un joueur après l'autre.
 *
 * C'est la boucle qui fait vivre le jeu côté joueur : endurance et faim,
 * caméra, santé mentale (à chaque tick), trousse de soin (un tick sur deux),
 * puis **un seul** `setClientOptions` par joueur et par tick avec tout ce qui a
 * changé.
 *
 * Le code d'origine ralentissait ces calculs (un tick sur cinq pour la santé
 * mentale, un sur trois pour les soins) pour économiser un moteur qui n'avait
 * pas de marge. La marge existe aujourd'hui : la santé mentale s'avance à
 * chaque tick — avec une décroissance par tick divisée d'autant, donc le même
 * rythme de jeu — et le compteur de tours ne sert plus qu'aux soins.
 */

import { runCoroutine, sleep } from "../utils/scheduler.js";
import { getOnlinePlayers, isNearInterrupt, reportError } from "../utils/safe.js";
import { playerState } from "./state.js";
import { mentalHealthTick, tickStat, updateMedkits } from "./stats.js";
import { updateCameraEffects } from "./camera.js";
import { updateObjectiveText } from "./hud.js";

/** Santé mentale : à chaque tick. Trousse de soin : un tick sur deux. */
const MEDKIT_EVERY = 2;

/** Compteur de tours de la boucle (rythme des effets lents). */
let loopCounter = 0;

/**
 * Les textes du milieu de l'écran appartiennent au lobby et au tutoriel.
 *
 * La règle est par **joueur** (`inLevel`), pas par session : un tutoriel lancé
 * depuis un bloc de code laisse `session.level` sur le niveau interrompu, et la
 * boucle repeignait alors le HUD du niveau (`Mental: N`, code de l'ascenseur)
 * par-dessus celui du lobby — texte qui restait affiché à la sortie du tutoriel.
 */
function shouldSkipOption(state, key) {
  if (state.inLevel) return false;
  return key === "middleTextLower" || key === "middleTextUpper";
}

/**
 * Boucle infinie des effets.
 *
 * Chaque étape est isolée : une erreur dans la caméra d'un joueur ne prive pas
 * les autres de leurs statistiques.
 */
export function* effectsCoroutine() {
  yield sleep(10);
  while (true) {
    yield sleep(1);
    loopCounter++;
    const playerIds = getOnlinePlayers();

    for (let i = 0; i < playerIds.length; i++) {
      const playerId = playerIds[i];
      const options = playerState(playerId).options;

      if (isNearInterrupt()) {
        yield sleep(3);
        continue;
      }
      try {
        tickStat(playerId, options);
      } catch (error) {
        reportError("statistiques", error);
        yield sleep(2);
        continue;
      }

      if (isNearInterrupt()) {
        yield sleep(3);
        continue;
      }
      try {
        updateCameraEffects(playerId, options);
      } catch (error) {
        reportError("caméra", error);
        yield sleep(2);
        continue;
      }

      try {
        updateObjectiveText(options, playerId);
      } catch (error) {
        reportError("interface", error);
      }

      try {
        mentalHealthTick(playerId, options);
      } catch (error) {
        reportError("santé mentale", error);
      }

      if (loopCounter % MEDKIT_EVERY === 0) {
        try {
          updateMedkits(playerId);
        } catch (error) {
          reportError("trousse de soin", error);
        }
      }

      const changed = {};
      const state = playerState(playerId);
      for (const key in options) {
        if (shouldSkipOption(state, key)) continue;
        changed[key] = options[key];
      }
      api.setClientOptions(playerId, changed);
    }
  }
}

/** Compteur de tours, pour `/br status`. */
export function effectsTickCount() {
  return loopCounter;
}

