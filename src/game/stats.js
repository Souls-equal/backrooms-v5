/* Statistiques du joueur : faim, endurance, santé mentale, trousse de soin.
 *
 * Tout part de la coroutine d'effets (`effects.js`), qui appelle ces fonctions
 * une fois par tick et par joueur. Chacune écrit ses résultats dans le cache
 * d'options client du joueur : le moteur ne reçoit qu'un `setClientOptions` par
 * tick, à la fin de la boucle.
 *
 * Les compteurs de rythme (`ticks`) sont maintenant PAR JOUEUR. Dans le code
 * d'origine, un seul compteur global était incrémenté pour chaque joueur à
 * chaque tick : la faim descendait donc deux fois plus vite à deux joueurs
 * qu'à un seul. Le comportement est désormais le même quel que soit le nombre
 * de joueurs.
 */

import { STAT_RULES } from "../data/statRules.js";
import { applyJump, createStamina, stepStamina } from "../core/stamina.js";
import { MENTAL_DECAY_PER_TICK, clampMental, damageFor, newlyReachedStage } from "../core/mental.js";
import { message } from "../utils/message.js";
import { getNow, isPlayerInGame } from "../utils/safe.js";
import { playerState } from "./state.js";
import { damage } from "./health.js";
import { startCameraWarningTint } from "./camera.js";

/** Rythme de rafraîchissement de la barre de faim, en ticks. */
const HUNGER_BAR_TICKS = 5;
/** Rythme d'affichage de l'endurance sous le réticule, en ticks. */
const STAMINA_TEXT_TICKS = 1;
/** Rythme de la perte de faim, en ticks. */
const HUNGER_DECAY_TICKS = 40;
/**
 * Intervalle des dégâts quand la santé mentale est au plus bas, en ticks (7,5 s).
 *
 * La santé mentale s'avance maintenant à chaque tick (et non un tick sur cinq) :
 * l'intervalle est donc exprimé en ticks pour que le rythme des dégâts ne change
 * pas — 30 appels espacés de 5 ticks, c'était 150 ticks.
 */
const LOW_MENTAL_DAMAGE_TICKS = 150;
/** Intervalle entre deux sons de soin, en millisecondes. */
const HEAL_SOUND_INTERVAL_MS = 500;

/* ------------------------------------------------------------------ *
 * Faim
 * ------------------------------------------------------------------ */

/** Met à jour la barre de progression (0 = vide, 1 = pleine). */
export function updateHungerDisplay(playerId) {
  const state = playerState(playerId);
  api.progressBarUpdate(playerId, state.hunger / STAT_RULES.hungerMax, 1);
}

/**
 * Change la faim du joueur et annonce la différence.
 *
 * @param {string} playerId joueur
 * @param {number} change points (négatif = perte)
 * @param {string} [withItem] objet utilisé, affiché comme icône du message
 * @returns {number} faim après le changement
 */
export function changeHunger(playerId, change, withItem) {
  const state = playerState(playerId);
  const before = state.hunger;
  const after = Math.min(STAT_RULES.hungerMax, before + change);
  state.hunger = after;
  message(playerId, "+" + (after - before) + " food", "white", 4, withItem, 100);
  updateHungerDisplay(playerId);
  return after;
}

/* ------------------------------------------------------------------ *
 * Endurance
 * ------------------------------------------------------------------ */

/** Un saut consomme de l'endurance. */
export function onPlayerJump(playerId) {
  const state = playerState(playerId);
  applyJump(state.stamina, state.ticks);
}

/**
 * Avance l'endurance et la faim d'un tick, et remplit les options client.
 *
 * Sans l'interrupteur `stamina`, la vitesse revient à 1 et le réticule est
 * vidé — c'est ce qui remet le joueur « normal » quand la partie s'arrête.
 */
export function tickStat(playerId, options) {
  const state = playerState(playerId);
  state.ticks += 1;
  const tick = state.ticks;

  if (!state.flags.stamina) {
    options.speedMultiplier = 1;
    options.crosshairText = "";
    return;
  }

  options.speedMultiplier = stepStamina(state.stamina, tick, STAT_RULES);

  if (!state.flags.hunger) return;

  if (tick % HUNGER_BAR_TICKS === 0) updateHungerDisplay(playerId);
  if (tick % STAMINA_TEXT_TICKS === 0) {
    options.crosshairText = Math.floor(state.stamina.value) + " ";
  }
  if (tick % HUNGER_DECAY_TICKS === 0) {
    state.hunger = Math.max(0, state.hunger - STAT_RULES.hungerDecay);
    if (state.hunger === 0) damage(playerId, STAT_RULES.hungerDamage);
  }
}

/* ------------------------------------------------------------------ *
 * Santé mentale
 * ------------------------------------------------------------------ */

/** Réinitialise la santé mentale (arrivée, nouvelle partie). */
export function initMentalHealth(playerId) {
  const state = playerState(playerId);
  state.mental = 100;
  state.mentalStage = 0;
  state.lowMental = false;
  state.lowMentalTimer = 0;
}

/**
 * Avance la santé mentale d'un tick et écrit le texte de statut.
 *
 * Les paliers sont annoncés une seule fois, avec un son ; au palier le plus
 * bas, le joueur perd de la vie tous les 30 ticks.
 */
export function mentalHealthTick(playerId, options) {
  const state = playerState(playerId);

  if (!state.flags.mental) {
    options.middleTextLower = "";
    return;
  }

  state.mental = clampMental(state.mental - MENTAL_DECAY_PER_TICK);
  const value = state.mental;

  const stage = newlyReachedStage(state.mentalStage, value);
  if (stage) {
    state.mentalStage = stage.stage;
    if (stage.stage >= 3) state.lowMental = true;
    message(playerId, stage.text, stage.color);
    api.playSound(playerId, stage.sound, 1, stage.soundPitch);
    /* Le halo d'alerte ne servait à rien dans le code d'origine (aucun appel) :
     * il accompagne maintenant la chute de la santé mentale, là où le joueur en
     * a besoin — un rouge sombre au palier 3, plus franc au palier 4. */
    if (stage.stage === 3) startCameraWarningTint(playerId, 40, 0.18, 0.35, 0.05, 0.05);
    if (stage.stage === 4) startCameraWarningTint(playerId, 60, 0.32, 0.5, 0, 0);
  }

  if (state.lowMental) {
    state.lowMentalTimer += 1;
    if (state.lowMentalTimer > LOW_MENTAL_DAMAGE_TICKS && state.mentalStage === 4) {
      state.lowMentalTimer = 0;
      damage(playerId, damageFor(value));
    }
  }

  options.middleTextLower = [{ str: "Mental: " + Math.floor(value), style: { color: "#989764" } }];
}

/* ------------------------------------------------------------------ *
 * Trousse de soin
 * ------------------------------------------------------------------ */

/**
 * Démarre un soin : le joueur doit rester immobile pendant la durée du mode.
 * @returns {boolean} faux si un soin est déjà en cours
 */
export function startHealing(playerId) {
  const state = playerState(playerId);
  if (state.healing) return false;
  state.mental = clampMental(state.mental + 25);
  state.lowMental = false;
  const position = api.getPosition(playerId) || [0, 0, 0];
  state.healing = {
    startTime: getNow(),
    duration: STAT_RULES.healTime,
    tolerance: STAT_RULES.moveTolerance,
    startPos: [position[0], position[1], position[2]],
    lastSound: 0,
  };
  return true;
}

/** Avance le soin en cours : mouvement, son, et fin du soin. */
export function updateMedkits(playerId) {
  const state = playerState(playerId);
  if (!state.healing) return;

  const data = state.healing;
  if (!isPlayerInGame(playerId)) {
    state.healing = null;
    return;
  }

  const now = getNow();
  const current = api.getPosition(playerId);
  const moved =
    !current ||
    Math.abs(current[0] - data.startPos[0]) > data.tolerance ||
    Math.abs(current[1] - data.startPos[1]) > data.tolerance ||
    Math.abs(current[2] - data.startPos[2]) > data.tolerance;

  if (moved) {
    message(playerId, "Healing interrupted (moved)", "red", 2);
    state.healing = null;
    return;
  }

  if (now - data.lastSound > HEAL_SOUND_INTERVAL_MS) {
    data.lastSound = now;
    api.playSound(playerId, "drink", 1, 1);
  }

  if (now - data.startTime >= data.duration) {
    damage(playerId, -50);
    api.removeItemName(playerId, "Medkit", 1);
    message(playerId, "Healed!", "green");
    api.playSound(playerId, "eat1", 1, 1);
    state.healing = null;
  }
}

/* ------------------------------------------------------------------ *
 * Réinitialisations
 * ------------------------------------------------------------------ */

/** Remet l'endurance du joueur à neuf (nouvelle partie, niveau suivant). */
export function resetStamina(playerId) {
  const state = playerState(playerId);
  state.stamina = createStamina(STAT_RULES.staminaMax);
}
