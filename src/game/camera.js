/* Effets caméra : inclinaison en virage, balancement, halo d'alerte.
 *
 * Le calcul est dans `src/core/camera.js` (pur, testable) ; ce module tient
 * l'état par joueur et parle à l'API. L'inclinaison part dans
 * `options.cameraRoll`, le halo dans `options.cameraTint` : ce sont des options
 * client, renvoyées au moteur par la coroutine d'effets.
 */

import { CAMERA, advanceCamera, createCameraState, resetCameraState, tintAlpha } from "../core/camera.js";
import { getOnlinePlayers } from "../utils/safe.js";

/** État de mouvement par joueur. */
const cameraData = {};
/** Effets activés ou non (le joueur peut couper). */
const cameraEnabled = {};
/** Tick jusqu'auquel les effets sont suspendus. */
const blockedUntil = {};
/** Halos d'alerte en cours. */
const warnings = {};

/** Tick du module : il avance une fois par joueur et par tick, comme avant. */
let systemTick = 0;

/** Active les effets pour les joueurs déjà là (appelé au chargement). */
export function enableCameraForOnlinePlayers() {
  const ids = getOnlinePlayers();
  for (let i = 0; i < ids.length; i++) cameraEnabled[ids[i]] = true;
}

function dataFor(playerId) {
  let data = cameraData[playerId];
  if (!data) {
    data = cameraData[playerId] = createCameraState();
  }
  return data;
}

/**
 * Avance les effets caméra du joueur et écrit le résultat dans `options`.
 *
 * @param {string} playerId joueur
 * @param {object} options cache d'options client du joueur
 */
export function updateCameraEffects(playerId, options) {
  systemTick++;
  const data = dataFor(playerId);

  const tint = warnings[playerId];
  if (tint) {
    if (systemTick >= tint.endTick) {
      delete warnings[playerId];
      options.cameraTint = null;
    } else {
      const alpha = tintAlpha(tint, systemTick);
      options.cameraTint = [tint.r, tint.g, tint.b, alpha];
      resetCameraState(data);
      return;
    }
  }

  if ((blockedUntil[playerId] || 0) > systemTick) {
    resetCameraState(data);
    return;
  }

  const facing = api.getPlayerFacingInfo(playerId);
  const heading = facing && facing.moveHeading !== undefined ? facing.moveHeading : null;

  if (cameraEnabled[playerId] === false) {
    /* Le cache est renvoyé au moteur à chaque tick : sans cette remise à zéro,
     * la dernière inclinaison resterait affichée indéfiniment. */
    options.cameraRoll = 0;
    data.lastHeading = heading;
    return;
  }

  const result = advanceCamera(data, { heading: heading, position: api.getPosition(playerId) }, CAMERA);
  options.cameraRoll = result.cameraRoll;
}

/** Réactive les effets caméra du joueur. */
export function enableCameraEffects(playerId) {
  cameraEnabled[playerId] = true;
  resetCameraState(dataFor(playerId));
  api.setPlayerPose(playerId, "standing", [0, 0, 0]);
  api.setClientOptions(playerId, { cameraRoll: 0, cameraRollTransitionMs: 50 });
}

/** Coupe les effets caméra du joueur. */
export function disableCameraEffects(playerId) {
  cameraEnabled[playerId] = false;
  resetCameraState(dataFor(playerId));
  api.setPlayerPose(playerId, "standing", [0, 0, 0]);
  api.setClientOptions(playerId, { cameraRoll: 0, cameraRollTransitionMs: 50 });
}

/**
 * Bascule les effets caméra.
 * @returns {boolean} état après la bascule (true = activés)
 */
export function toggleCameraEffects(playerId) {
  if (cameraEnabled[playerId] === false) {
    enableCameraEffects(playerId);
    return true;
  }
  disableCameraEffects(playerId);
  return false;
}

/**
 * Démarre un halo coloré qui monte puis redescend.
 *
 * @param {string} playerId joueur
 * @param {number} [duration] durée en ticks
 * @param {number} [maxAlpha] opacité maximale
 * @param {number} [r] composante rouge (0 à 1)
 * @param {number} [g] composante verte
 * @param {number} [b] composante bleue
 */
export function startCameraWarningTint(playerId, duration, maxAlpha, r, g, b) {
  warnings[playerId] = {
    startTick: systemTick,
    endTick: systemTick + Math.max(1, duration || 10),
    maxAlpha: maxAlpha === undefined ? 0.35 : maxAlpha,
    r: r === undefined ? 0.08 : r,
    g: g === undefined ? 0.08 : g,
    b: b === undefined ? 0.08 : b,
  };
}

/** Suspend les effets caméra pendant `ticks` ticks. */
export function blockCameraEffectsTemporarily(playerId, ticks) {
  blockedUntil[playerId] = Math.max(blockedUntil[playerId] || 0, systemTick + (ticks || 8));
  if (api.playerIsInGame(playerId)) {
    api.setPlayerPose(playerId, "standing", [0, 0, 0]);
    api.setClientOptions(playerId, { cameraRoll: 0, cameraRollTransitionMs: 50 });
  }
}

/** Oublie un joueur (départ, fin de partie). */
export function cleanupCameraPlayer(playerId) {
  delete cameraData[playerId];
  delete cameraEnabled[playerId];
  delete blockedUntil[playerId];
  delete warnings[playerId];
}

