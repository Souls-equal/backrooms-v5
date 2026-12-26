/* Enveloppes défensives, journalisation dédupliquée et lecture de l'API.
 *
 * Dans Bloxd, une exception non attrapée dans `tick` coupe l'exécution sans
 * message utile. Chaque erreur distincte n'est donc journalisée qu'une fois, et
 * toutes les lectures d'API passent par ces petites fonctions qui ne lèvent pas.
 */

import { OWNER_DB_ID } from "../config.js";

const seenErrors = new Set();
const MAX_LOGGED_ERRORS = 200;

/** Vrai si la fonction d'API existe dans cette version du moteur. */
export function hasApi(methodName) {
  return typeof api !== "undefined" && api !== null && typeof api[methodName] === "function";
}

/** Journalise une erreur une seule fois (contexte + message). */
export function reportError(context, error) {
  const detail = error && error.message ? error.message : String(error);
  const key = context + "::" + detail;
  if (seenErrors.has(key)) return;
  if (seenErrors.size > MAX_LOGGED_ERRORS) seenErrors.clear();
  seenErrors.add(key);
  try {
    api.log("[Backrooms] " + context + " - " + detail);
  } catch (_) {
    /* Un log impossible ne doit pas relancer l'erreur. */
  }
}

/** Vide la mémoire des erreurs déjà journalisées (tests et `/br status`). */
export function resetErrorLog() {
  seenErrors.clear();
}

/** Horodatage en millisecondes : `api.now()` si le moteur le propose. */
export function getNow() {
  if (hasApi("now")) {
    try {
      const value = api.now();
      if (typeof value === "number" && Number.isFinite(value)) return value;
    } catch (_) {
      /* On retombe sur l'horloge du contexte. */
    }
  }
  return Date.now();
}

/** Le moteur demande-t-il de rendre la main ? */
export function isNearInterrupt() {
  if (!hasApi("isNearInterrupt")) return false;
  try {
    return Boolean(api.isNearInterrupt());
  } catch (_) {
    return false;
  }
}

/** Identifiants des joueurs en ligne, toujours un tableau. */
export function getOnlinePlayers() {
  if (!hasApi("getPlayerIds")) return [];
  try {
    const ids = api.getPlayerIds();
    return Array.isArray(ids) ? ids : [];
  } catch (error) {
    reportError("getPlayerIds", error);
    return [];
  }
}

/** Un joueur est-il encore dans la partie ? */
export function isPlayerInGame(playerId) {
  if (!playerId) return false;
  if (hasApi("playerIsInGame")) {
    try {
      return Boolean(api.playerIsInGame(playerId));
    } catch (_) {
      /* On retombe sur la liste des joueurs en ligne. */
    }
  }
  return getOnlinePlayers().indexOf(playerId) !== -1;
}

/** Identifiant permanent du joueur (la base de données Bloxd). */
export function getDbId(playerId) {
  if (!hasApi("getPlayerDbId")) return null;
  try {
    return api.getPlayerDbId(playerId) || null;
  } catch (error) {
    reportError("getPlayerDbId", error);
    return null;
  }
}

/**
 * Le joueur est-il le propriétaire du monde ?
 *
 * `OWNER_DB_ID` est l'identifiant permanent du propriétaire. On le compare à
 * `getPlayerDbId`, et aussi à `api.ownerDbId` quand le moteur l'expose : la
 * même commande fonctionne ainsi en monde local et en monde publié.
 */
export function isOwner(playerId) {
  if (!playerId) return false;
  const dbId = getDbId(playerId);
  if (!dbId) return false;
  if (dbId === OWNER_DB_ID) return true;
  try {
    if (api && api.ownerDbId && api.ownerDbId === dbId) return true;
  } catch (_) {
    /* `api.ownerDbId` peut être absent : ce n'est pas une erreur. */
  }
  return false;
}
