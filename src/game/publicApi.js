/* API publique du monde : `globalThis.Backrooms`.
 *
 * Bloxd n'a pas de modules à offrir aux objets du monde : un bouton, une porte
 * ou un bloc de code ne peuvent appeler que ce qui est posé sur l'objet global.
 * Ce fichier est donc la seule surface « extérieure » du jeu, et elle est
 * volontairement petite : chaque entrée est une action que le monde peut
 * déclencher sans connaître l'architecture.
 *
 * Même approche que `globalThis.AuraRNG` dans le dépôt Aura RNG.
 */

import { GAME_NAME } from "../config.js";
import { session } from "./session.js";
import { startLevel, generationStatus } from "./generation.js";
import { resetGame, enterTutorial, leaveTutorial } from "./lobby.js";
import { giveShopItem, getGold, setGold } from "./shop.js";
import { startCameraWarningTint, blockCameraEffectsTemporarily } from "./camera.js";
import { playerState } from "./state.js";
import { reportError } from "../utils/safe.js";
import { broadcast } from "../utils/message.js";

/** Version du World Code (affichée par `/br status` et dans le README). */
export const VERSION = "5.0.0";

/** Construit l'objet public. Séparé de l'installation pour rester testable. */
export function createPublicApi() {
  return {
    version: VERSION,

    /** Niveau courant (0 = lobby/tutoriel). */
    level() {
      return session.level;
    },

    /** Mot de passe de l'ascenseur, tiré au démarrage de la partie. */
    password() {
      return session.password;
    },

    /** Diagnostic : file de génération, pause, niveau. */
    status() {
      return generationStatus();
    },

    /** Lance un niveau (0 = tutoriel). */
    startLevel(level) {
      startLevel(level);
    },

    /** Retour au lobby, comme après la mort de tous les joueurs. */
    resetGame() {
      resetGame();
    },

    /** Entre dans le tutoriel pour un joueur. */
    enterTutorial(playerId) {
      enterTutorial(playerId);
    },

    /** Quitte le tutoriel et reprend le lobby. */
    leaveTutorial(playerId) {
      leaveTutorial(playerId);
    },

    /** Pose un objet de la boutique, non payé, dans l'inventaire du joueur. */
    giveShopItem(playerId, itemName, amount) {
      giveShopItem(playerId, itemName, amount);
    },

    /** Or du joueur. */
    getGold(playerId) {
      return getGold(playerId);
    },

    /** Fixe l'or du joueur (jamais négatif). */
    setGold(playerId, amount) {
      setGold(playerId, amount);
    },

    /** Statistiques d'un joueur, pour un panneau ou un bloc de code. */
    playerStats(playerId) {
      const state = playerState(playerId);
      return {
        hunger: state.hunger,
        mental: state.mental,
        stamina: state.stamina.value,
        exhausted: state.stamina.isExhausted,
        tutorial: state.tutorial,
        mode: state.mode,
      };
    },

    /** Halo coloré sur la caméra, qui monte puis redescend. */
    cameraWarning(playerId, durationTicks, maxAlpha, r, g, b) {
      startCameraWarningTint(playerId, durationTicks, maxAlpha, r, g, b);
    },

    /** Suspend les effets caméra (fondu, cinématique). */
    blockCamera(playerId, ticks) {
      blockCameraEffectsTemporarily(playerId, ticks);
    },

    /** Message système diffusé à tout le monde. */
    announce(text) {
      broadcast("[" + GAME_NAME + "] " + text, { fontWeight: 300, color: "gray" });
    },
  };
}

/**
 * Installe l'API publique sur l'objet global du monde.
 *
 * Une erreur ici ne doit pas empêcher le jeu de tourner : le monde peut très
 * bien n'avoir aucun bloc de code qui l'utilise.
 */
export function installPublicApi() {
  try {
    globalThis.Backrooms = createPublicApi();
    return globalThis.Backrooms;
  } catch (error) {
    reportError("API publique", error);
    return null;
  }
}
