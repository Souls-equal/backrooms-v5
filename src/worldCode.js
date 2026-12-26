/* Backrooms — World Code (point d'entrée unique).
 *
 * Ce fichier est le seul qui parle directement à Bloxd : il reçoit les
 * callbacks du moteur et les route vers `src/game`. Tout le reste est du code
 * ordinaire, testable hors du jeu.
 *
 * Le bundle `world-code/worldCode.js` est produit par `npm run build` : un seul
 * script, sans import/export, à coller dans le World Code du monde (F8).
 *
 * Deux principes, appris en jeu :
 *   - un callback ne lève JAMAIS : le moteur n'affiche pas d'erreur utile, il
 *     arrête simplement d'appeler la suite (voir `src/game/events.js`) ;
 *   - le World Code est autonome : plus d'objet global `S`, plus de `eval()`,
 *     plus de Code Loader. L'ordonnanceur est dans `src/utils/scheduler.js`.
 */

import { GAME_NAME } from "./config.js";
import { broadcast } from "./utils/message.js";
import { reportError } from "./utils/safe.js";
import { enableCameraForOnlinePlayers } from "./game/camera.js";
import { installPublicApi } from "./game/publicApi.js";
import * as events from "./game/events.js";

let booted = false;

/** Réglages uniques au chargement du monde (avant le premier joueur). */
function boot() {
  if (booted) return;
  booted = true;
  try {
    enableCameraForOnlinePlayers();
  } catch (error) {
    reportError("démarrage caméra", error);
  }
  /* Surface pour les blocs de code du monde (`globalThis.Backrooms`). */
  installPublicApi();
  broadcast("[" + GAME_NAME + "] World Code loaded", { fontWeight: 300, color: "gray" });
}

/* ------------------------------------------------------------------ *
 * Boucle
 * ------------------------------------------------------------------ */

tick = () => {
  boot();
  events.tick();
};

/* ------------------------------------------------------------------ *
 * Joueurs
 * ------------------------------------------------------------------ */

onPlayerJoin = (playerId) => {
  boot();
  events.onPlayerJoin(playerId);
};

onPlayerLeave = (playerId) => {
  events.onPlayerLeave(playerId);
};

onPlayerClick = (playerId, isAlt, x, y, z, block, targetId) => {
  events.onClick(playerId, isAlt, x, y, z, block, targetId);
};

onPlayerJump = (playerId) => {
  events.onJump(playerId);
};

/* ------------------------------------------------------------------ *
 * Objets et blocs
 * ------------------------------------------------------------------ */

onPlayerFinishQTE = (playerId, qteId, result) => {
  events.onFinishQTE(playerId, qteId, result);
};

onPlayerFinishChargingItem = (playerId, used, itemName) => {
  events.onFinishChargingItem(playerId, used, itemName);
};

onPlayerMoveInvenItem = (playerId, fromIdx, toIdx) => {
  return events.onMoveInvenItem(playerId, fromIdx, toIdx);
};

onPlayerDropItem = (playerId, x, y, z, itemName, itemAmount, fromIdx) => {
  return events.onDropItem(playerId, x, y, z, itemName, itemAmount, fromIdx);
};

onPlayerPickedUpItem = (playerId, itemName, amount) => {
  events.onPickedUpItem(playerId, itemName, amount);
};

onPlayerAttemptOpenChest = (playerId, x, y, z, isMoon, isIron) => {
  events.onAttemptOpenChest(playerId, x, y, z, isMoon, isIron);
};

/* ------------------------------------------------------------------ *
 * Combat, mort et commandes
 * ------------------------------------------------------------------ */

onMobKilledPlayer = (attacker, victim, damageDealt, item) => {
  events.onKilledPlayer(attacker, victim, damageDealt, item);
};

onRespawnRequest = (playerId) => {
  events.onRespawnRequest(playerId);
};

playerCommand = (playerId, command) => {
  events.onCommand(playerId, command);
};
