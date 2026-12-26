/* Actions appelables depuis un bloc de code du monde.
 *
 * Bloxd n'offre pas de modules aux objets du monde : un bloc de code ne peut
 * appeler qu'une **fonction affectée à un nom global**, sous la forme
 * `nom = () => {}` (la même forme que les callbacks du moteur). Un objet
 * (`globalThis.Backrooms.startTutorial`) n'est pas joignable depuis un bloc de
 * code — c'est ce qui empêchait le tutoriel de démarrer.
 *
 * Ce module contient donc les implémentations, et `src/worldCode.js` les
 * affecte une par une, à plat, sous les noms du paste d'origine
 * (`startTutorial`, `endTutorial`, `startLevel`, `resetGame`, `message`…), pour
 * que les boutons et blocs déjà posés dans le monde continuent de fonctionner.
 *
 * Chaque action est enveloppée : un bloc de code qui appelle une fonction
 * fautive ne doit pas casser la suite du tick (`reportError` journalise une
 * fois, l'appel rend `undefined`).
 */

import { session } from "./session.js";
import { playerState } from "./state.js";
import { startLevel, generationStatus } from "./generation.js";
import { leaveTutorial, resetGame, startLobbySystem } from "./lobby.js";
import { startTutorial } from "./tutorial.js";
import { giveShopItem, getGold, setGold, trySpawnSeller } from "./shop.js";
import { lockInventorySlots, unlockSlot } from "./inventory.js";
import { spawnMonster } from "./mobs.js";
import { spawnDeadBody } from "./death.js";
import { toggleCameraEffects, startCameraWarningTint, blockCameraEffectsTemporarily } from "./camera.js";
import { changeHunger } from "./stats.js";
import { damage } from "./health.js";
import { message } from "../utils/message.js";
import { setMobDefaults } from "../utils/entities.js";
import { reportError } from "../utils/safe.js";
import { tickCostMs, worstTickMs } from "../utils/perf.js";

/** Version du World Code (affichée par `/br status` et dans le README). */
export const VERSION = "5.0.0";

/** Exécute une action de monde sans jamais laisser remonter d'erreur. */
function safe(label, action) {
  try {
    return action();
  } catch (error) {
    reportError("bloc de code : " + label, error);
    return undefined;
  }
}

/* ------------------------------------------------------------------ *
 * Partie
 * ------------------------------------------------------------------ */

/** Tutoriel pour un joueur (le lobby continue pour les autres). */
export function runStartTutorial(playerId) {
  return safe("startTutorial", () => startTutorial(playerId));
}

/**
 * Sortie du tutoriel pour un joueur.
 *
 * Passe par `leaveTutorial` et non `endTutorial` : la sortie remet aussi la
 * boucle du lobby en route. Un bloc de code qui sortait du tutoriel laissait
 * sinon le joueur au lobby sans aucun texte d'interface — la boucle était
 * encore arrêtée par l'entrée en partie.
 */
export function runEndTutorial(playerId) {
  return safe("endTutorial", () => leaveTutorial(playerId));
}

/** Lance un niveau (0 = tutoriel, 1 à 5 = niveaux). */
export function runStartLevel(level) {
  return safe("startLevel", () => startLevel(level));
}

/** Retour au lobby. */
export function runResetGame() {
  return safe("resetGame", () => resetGame());
}

/** (Re)démarre la boucle du lobby. */
export function runStartLobbySystem() {
  return safe("startLobbySystem", () => startLobbySystem());
}

/* ------------------------------------------------------------------ *
 * Boutique et inventaire
 * ------------------------------------------------------------------ */

/** Pose un article de la boutique, non payé, dans l'inventaire. */
export function runGiveShopItem(playerId, itemName, amount) {
  return safe("giveShopItem", () => giveShopItem(playerId, itemName, amount));
}

/** Fait venir le vendeur dans la boutique s'il n'y est pas. */
export function runTrySpawnSeller(playerId) {
  return safe("trySpawnSeller", () => trySpawnSeller(playerId));
}

/** Verrouille les N derniers slots de l'inventaire. */
export function runLockInventorySlots(playerId, slots) {
  return safe("lockInventorySlots", () => lockInventorySlots(playerId, slots));
}

/** Débloque des slots verrouillés (un sac trouvé). */
export function runUnlockSlot(playerId, amount) {
  return safe("unlockSlot", () => unlockSlot(playerId, amount));
}

/* ------------------------------------------------------------------ *
 * Monstres, caméra, statistiques
 * ------------------------------------------------------------------ */

/** Fait apparaître un monstre (1 = smiler, 2 = silhouette noire). */
export function runSpawnMonster(monsterType, position) {
  return safe("spawnMonster", () => spawnMonster(monsterType, position));
}

/** Applique des réglages par défaut à un type de mob. */
export function runSetMobDefaults(mobType, settings) {
  return safe("setMobDefaults", () => setMobDefaults(mobType, settings));
}

/** Laisse un corps là où le joueur est mort. */
export function runSpawnDeadBody(position) {
  return safe("spawnDeadBody", () => spawnDeadBody(position));
}

/** Coupe ou réactive les effets de caméra d'un joueur. */
export function runToggleCameraEffects(playerId) {
  return safe("toggleCameraEffects", () => toggleCameraEffects(playerId));
}

/** Halo coloré sur la caméra, qui monte puis redescend. */
export function runStartCameraWarningTint(playerId, duration, maxAlpha, r, g, b) {
  return safe("startCameraWarningTint", () =>
    startCameraWarningTint(playerId, duration, maxAlpha, r, g, b),
  );
}

/** Suspend les effets caméra (fondu, cinématique). */
export function runBlockCameraEffects(playerId, ticks) {
  return safe("blockCameraEffectsTemporarily", () => blockCameraEffectsTemporarily(playerId, ticks));
}

/** Message privé, avec la couleur et la durée habituelles du jeu. */
export function runMessage(playerId, text, color, time) {
  return safe("message", () => message(playerId, text, color, time));
}

/** Dégâts (négatif = soin). */
export function runDamage(playerId, amount) {
  return safe("damage", () => damage(playerId, amount));
}

/** Change la faim du joueur et annonce la différence. */
export function runChangeHunger(playerId, delta) {
  return safe("changeHunger", () => changeHunger(playerId, delta));
}

/** Or du joueur. */
export function runGetGold(playerId) {
  return safe("getGold", () => getGold(playerId));
}

/** Fixe l'or du joueur (jamais négatif). */
export function runSetGold(playerId, amount) {
  return safe("setGold", () => setGold(playerId, amount));
}

/* ------------------------------------------------------------------ *
 * Diagnostic
 * ------------------------------------------------------------------ */

/** Version du World Code. */
export function runVersion() {
  return VERSION;
}

/** Niveau courant (0 = lobby ou tutoriel). */
export function runLevel() {
  return session.level;
}

/** Mot de passe de l'ascenseur de la partie en cours. */
export function runPassword() {
  return session.password;
}

/** État de la génération et coût du tick, pour un panneau de diagnostic. */
export function runStatus() {
  return safe("status", () => {
    const generation = generationStatus();
    return {
      version: VERSION,
      level: session.level,
      paused: session.paused,
      queued: generation.queued,
      inFlight: generation.inFlight,
      placed: generation.placed,
      tickMs: tickCostMs(),
      worstTickMs: worstTickMs(),
    };
  });
}

/** Statistiques d'un joueur (faim, santé mentale, endurance, mode). */
export function runPlayerStats(playerId) {
  return safe("playerStats", () => {
    const state = playerState(playerId);
    return {
      hunger: state.hunger,
      mental: state.mental,
      stamina: state.stamina.value,
      exhausted: state.stamina.isExhausted,
      tutorial: state.tutorial,
      mode: state.mode,
      dead: state.dead,
    };
  });
}
