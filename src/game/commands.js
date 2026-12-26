/* Commandes du propriétaire : `/br …`.
 *
 * Le code d'origine n'en avait aucune : `resetGame` existait sans être
 * joignable, et changer de niveau demandait de mourir. Ces commandes sont
 * réservées au propriétaire (comparaison d'identifiant permanent, voir
 * `isOwner`) et répondent en anglais, comme tout le texte visible en jeu.
 */

import { GENERATION } from "../config.js";
import { MAX_LEVEL } from "../data/levels.js";
import { message } from "../utils/message.js";
import { isOwner, reportError } from "../utils/safe.js";
import { session } from "./session.js";
import { playerState } from "./state.js";
import { startLevel, reloadLevel, generationStatus } from "./generation.js";
import { enterTutorial, leaveTutorial, lobbyStatus, resetGame } from "./lobby.js";
import { setGold, getGold } from "./shop.js";
import { toggleCameraEffects } from "./camera.js";
import { effectsTickCount } from "./effects.js";
import { pending } from "../utils/scheduler.js";
import { tickCostMs, worstTickMs } from "../utils/perf.js";

/** Réponse d'aide. */
const HELP = [
  "/br status - level, queue, timers",
  "/br level <0-5> - jump to a level",
  "/br reload - rebuild the current level",
  "/br reset - back to the lobby",
  "/br camera - toggle camera effects",
  "/br tutorial - enter or leave the tutorial",
  "/br money <n> - set your gold",
];

function reply(playerId, text) {
  message(playerId, text, "white", 5);
}

/**
 * Lit un entier borné, ou `null`.
 * @param {string} raw texte saisi
 * @param {number} min borne basse
 * @param {number} max borne haute
 */
function readInt(raw, min, max) {
  const value = Number(raw);
  if (!Number.isFinite(value)) return null;
  const rounded = Math.floor(value);
  if (rounded < min || rounded > max) return null;
  return rounded;
}

/** Callback Bloxd `playerCommand`. */
export function playerCommand(playerId, command) {
  const text = String(command || "").trim();
  if (!/^\/br(\s|$)/i.test(text)) return;
  if (!isOwner(playerId)) {
    reply(playerId, "Only the world owner can use /br commands.");
    return;
  }

  const parts = text.split(/\s+/);
  const sub = (parts[1] || "help").toLowerCase();

  try {
    if (sub === "help") {
      for (let i = 0; i < HELP.length; i++) reply(playerId, HELP[i]);
      return;
    }

    if (sub === "status") {
      const generation = generationStatus();
      const lobby = lobbyStatus();
      reply(
        playerId,
        "level " +
          session.level +
          " | queue " +
          generation.queued +
          " (" +
          (generation.pending || "idle") +
          ", " +
          generation.inFlight +
          " in flight) | chunks " +
          generation.placed +
          " | timers " +
          pending() +
          " | effects " +
          effectsTickCount(),
      );
      reply(
        playerId,
        "tick " +
          tickCostMs().toFixed(2) +
          " ms (worst " +
          worstTickMs().toFixed(2) +
          " ms) | radius " +
          GENERATION.chunkRadius,
      );
      reply(
        playerId,
        "lobby " +
          (lobby.started ? "in game" : lobby.loop ? "running" : "stopped") +
          (lobby.countdown ? " | countdown " + lobby.countdown : "") +
          " | gold " +
          getGold(playerId),
      );
      return;
    }

    if (sub === "level") {
      const level = readInt(parts[2], 0, MAX_LEVEL);
      if (level === null) {
        reply(playerId, "Usage: /br level <0-" + MAX_LEVEL + ">");
        return;
      }
      startLevel(level);
      reply(playerId, "Level " + level + ".");
      return;
    }

    if (sub === "reload") {
      if (session.level === 0) {
        reply(playerId, "Nothing to reload: you are in the lobby.");
        return;
      }
      reloadLevel();
      reply(playerId, "Level " + session.level + " reloaded.");
      return;
    }

    if (sub === "reset") {
      resetGame();
      return;
    }

    if (sub === "camera") {
      const enabled = toggleCameraEffects(playerId);
      reply(playerId, "Camera effects " + (enabled ? "enabled" : "disabled") + ".");
      return;
    }

    if (sub === "tutorial") {
      /* Le tutoriel existait sans aucun déclencheur dans le code d'origine :
       * `startTutorial` n'était appelé nulle part. C'est la porte d'entrée. */
      if (playerState(playerId).tutorial) {
        leaveTutorial(playerId);
        reply(playerId, "Tutorial left.");
      } else {
        enterTutorial(playerId);
        reply(playerId, "Tutorial started. Level 0 is flat and safe.");
      }
      return;
    }

    if (sub === "money") {
      const amount = readInt(parts[2], 0, 1_000_000);
      if (amount === null) {
        reply(playerId, "Usage: /br money <0-1000000>");
        return;
      }
      setGold(playerId, amount);
      reply(playerId, "Gold: " + amount + ".");
      return;
    }

    reply(playerId, "Unknown command. Try /br help.");
  } catch (error) {
    reportError("commande /br", error);
    reply(playerId, "Command failed. See the server log.");
  }
}
