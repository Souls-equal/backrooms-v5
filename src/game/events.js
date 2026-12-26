/* Réception des callbacks Bloxd.
 *
 * Chaque callback est enveloppé : dans Bloxd, une exception non attrapée coupe
 * l'exécution sans message utile. Ici, une erreur est journalisée une seule fois
 * et le jeu continue.
 *
 * C'est aussi le seul endroit qui décide de l'ordre des choses à la connexion
 * et au départ d'un joueur.
 */

import { afterTicks, runCoroutine, step } from "../utils/scheduler.js";
import { createStamina } from "../core/stamina.js";
import { getOnlinePlayers, reportError } from "../utils/safe.js";
import { beginTick, endTick } from "../utils/perf.js";
import { STAT_RULES } from "../data/statRules.js";
import {
  playerState,
  forgetPlayer,
  allDead,
  markDead,
  setFlag,
  setInventoryEnabled,
} from "./state.js";
import { rollPassword, session } from "./session.js";
import { cleanupCameraPlayer } from "./camera.js";
import { introduction } from "./intro.js";
import { effectsCoroutine } from "./effects.js";
import { tick as generationTick } from "./generation.js";
import { resetGame } from "./lobby.js";
import { onPlayerJump, initMentalHealth } from "./stats.js";
import { onPlayerClick, onPlayerFinishQTE, onPlayerFinishChargingItem, onPlayerAttemptOpenChest } from "./loot.js";
import { onPlayerMoveInvenItem, onPlayerDropItem, onPlayerPickedUpItem } from "./inventory.js";
import { onMobKilledPlayer } from "./death.js";
import { playerCommand } from "./commands.js";
import { equipArmor } from "./loadout.js";

/** Décalage avant de lancer la coroutine d'effets et de tirer le mot de passe. */
const EFFECTS_START_DELAY_TICKS = 40;
/** Attente avant de renvoyer tout le monde au lobby quand tous sont morts. */
const RESET_DELAY_TICKS = 60;

/** Prépare l'état d'un joueur qui arrive. */
function preparePlayer(playerId) {
  const state = playerState(playerId);
  state.mode = null;
  state.tutorial = false;
  state.dead = false;
  state.mobSamples = [];
  state.hunger = STAT_RULES.hungerMax;
  state.stamina = createStamina(STAT_RULES.staminaMax);
  setFlag(playerId, "all", false);
  initMentalHealth(playerId);
  /* Pas d'armure ici : l'introduction coupe l'inventaire (`useInventory:
   * false`) et le moteur refuse alors toute écriture de slot. L'armure est
   * posée quand l'inventaire revient (fin d'introduction, début de partie). */
  setInventoryEnabled(playerId, true);
}

/**
 * Callback `tick` : ordonnanceur, puis génération.
 *
 * Le temps passé est mesuré (moyenne glissante, voir `utils/perf.js`) : c'est la
 * seule façon de savoir ce que le monde coûte vraiment, maintenant que le
 * moteur en encaisse beaucoup plus qu'avant.
 */
export function tick() {
  const startedAt = beginTick();
  try {
    step();
  } catch (error) {
    reportError("ordonnanceur", error);
  }
  generationTick();
  endTick(startedAt);
}

/** Callback `onPlayerJoin`. */
export function onPlayerJoin(playerId) {
  try {
    preparePlayer(playerId);
    runCoroutine(introduction(playerId));

    if (!session.effectsStarted) {
      session.effectsStarted = true;
      afterTicks(() => {
        runCoroutine(effectsCoroutine());
        session.password = rollPassword();
      }, EFFECTS_START_DELAY_TICKS);
    }
  } catch (error) {
    reportError("onPlayerJoin", error);
  }
}

/** Callback `onPlayerLeave`. */
export function onPlayerLeave(playerId) {
  try {
    cleanupCameraPlayer(playerId);
    forgetPlayer(playerId);
  } catch (error) {
    reportError("onPlayerLeave", error);
  }
}

/** Callback `onPlayerClick`. */
export function onClick(playerId, isAlt, x, y, z, block, targetId) {
  try {
    onPlayerClick(playerId, isAlt, x, y, z, block, targetId);
  } catch (error) {
    reportError("onPlayerClick", error);
  }
}

/** Callback `onPlayerJump`. */
export function onJump(playerId) {
  try {
    onPlayerJump(playerId);
  } catch (error) {
    reportError("onPlayerJump", error);
  }
}

/** Callback `onPlayerFinishQTE`. */
export function onFinishQTE(playerId, qteId, result) {
  try {
    onPlayerFinishQTE(playerId, qteId, result);
  } catch (error) {
    reportError("onPlayerFinishQTE", error);
  }
}

/** Callback `onPlayerFinishChargingItem`. */
export function onFinishChargingItem(playerId, used, itemName) {
  try {
    onPlayerFinishChargingItem(playerId, used, itemName);
  } catch (error) {
    reportError("onPlayerFinishChargingItem", error);
  }
}

/** Callback `onPlayerMoveInvenItem`. */
export function onMoveInvenItem(playerId, fromIdx, toIdx) {
  try {
    return onPlayerMoveInvenItem(playerId, fromIdx, toIdx);
  } catch (error) {
    reportError("onPlayerMoveInvenItem", error);
    return undefined;
  }
}

/** Callback `onPlayerDropItem`. */
export function onDropItem(playerId, x, y, z, itemName, itemAmount, fromIdx) {
  try {
    return onPlayerDropItem(playerId, x, y, z, itemName, itemAmount, fromIdx);
  } catch (error) {
    reportError("onPlayerDropItem", error);
    return undefined;
  }
}

/** Callback `onPlayerPickedUpItem`. */
export function onPickedUpItem(playerId, itemName, amount) {
  try {
    onPlayerPickedUpItem(playerId, itemName, amount);
  } catch (error) {
    reportError("onPlayerPickedUpItem", error);
  }
}

/** Callback `onPlayerAttemptOpenChest`. */
export function onAttemptOpenChest(playerId, x, y, z, isMoon, isIron) {
  try {
    onPlayerAttemptOpenChest(playerId, x, y, z, isMoon, isIron);
  } catch (error) {
    reportError("onPlayerAttemptOpenChest", error);
  }
}

/** Callback `onMobKilledPlayer`. */
export function onKilledPlayer(attacker, victim, damageDealt, item) {
  try {
    onMobKilledPlayer(attacker, victim, damageDealt, item);
  } catch (error) {
    reportError("onMobKilledPlayer", error);
  }
}

/**
 * Callback `onRespawnRequest` : quand tout le monde est mort en niveau, la
 * partie s'arrête et tout le monde revient au lobby.
 */
export function onRespawnRequest(playerId) {
  try {
    markDead(playerId);
    /* Un joueur qui réapparaît peut recevoir un inventaire neuf : l'armure est
     * reposée pour qu'une mort ne l'efface pas. */
    equipArmor(playerId);
    const players = getOnlinePlayers();
    if (session.level === 0 || session.paused) return;
    if (!allDead(players)) return;
    session.paused = true;
    for (let i = 0; i < players.length; i++) playerState(players[i]).dead = false;
    afterTicks(() => resetGame(), RESET_DELAY_TICKS);
  } catch (error) {
    reportError("onRespawnRequest", error);
  }
}

/** Callback `playerCommand`. */
export function onCommand(playerId, command) {
  try {
    playerCommand(playerId, command);
  } catch (error) {
    reportError("playerCommand", error);
  }
}
