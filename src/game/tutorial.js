/* Tutoriel : une partie sans génération, sur le pad de spawn.
 *
 * Le tutoriel est un mode de jeu à part entière (`GAME_MODES.tutorial`) : les
 * statistiques sont actives, mais le niveau 0 ne génère aucun chunk. En sortir
 * remet tout à zéro et renvoie le joueur au lobby.
 */

import { SHOP } from "../config.js";
import { GAME_MODES } from "../data/gameModes.js";
import { STAT_RULES, applyGameMode } from "../data/statRules.js";
import { LEVEL_SPAWN } from "../data/levels.js";
import { createStamina } from "../core/stamina.js";
import { message } from "../utils/message.js";
import { playerState, setFlag, setInventoryEnabled } from "./state.js";
import { initMentalHealth, resetStamina, updateHungerDisplay } from "./stats.js";
import { equipArmor, equipLoadout } from "./loadout.js";
import { lockInventorySlots } from "./inventory.js";

/** Démarre le tutoriel pour un joueur. */
export function startTutorial(playerId) {
  const state = playerState(playerId);
  state.tutorial = true;
  /* Le joueur quitte le niveau : plus de génération pour lui, et le HUD du
   * niveau (code de l'ascenseur, santé mentale) ne lui est plus destiné. */
  state.inLevel = false;
  setFlag(playerId, "all", true);
  applyGameMode(GAME_MODES.tutorial);
  state.hunger = STAT_RULES.hungerMax;
  resetStamina(playerId);
  initMentalHealth(playerId);
  api.setClientOptions(playerId, {
    useInventory: true,
    showProgressBar: true,
    middleTextUpper: "",
    middleTextLower: "",
    cameraTint: [0, 0, 0, 0],
    speedMultiplier: 1,
  });
  setInventoryEnabled(playerId, true);
  equipLoadout(playerId);
  updateHungerDisplay(playerId);
  api.setPosition(playerId, LEVEL_SPAWN[0]);
}

/** Termine le tutoriel : inventaire vidé, options remises à plat, retour au lobby. */
export function endTutorial(playerId) {
  const state = playerState(playerId);
  state.tutorial = false;
  setFlag(playerId, "all", false);
  state.hunger = STAT_RULES.hungerMax;
  state.stamina = createStamina(STAT_RULES.staminaMax);
  api.clearInventory(playerId);
  /* Le vidage emporte aussi les verrous de slots : ils sont reposés, sinon le
   * joueur sort du tutoriel avec un inventaire entier. Puis l'armure, sur les
   * slots d'équipement que les verrous ne touchent pas. */
  lockInventorySlots(playerId, SHOP.lockedSlots);
  equipArmor(playerId);

  state.options.middleTextLower = "";
  state.options.middleTextUpper = "";
  state.options.crosshairText = "";
  state.options.speedMultiplier = 1;

  api.setClientOptions(playerId, {
    showProgressBar: false,
    speedMultiplier: 1,
    cameraTint: [0, 0, 0, 0],
    middleTextLower: "",
    middleTextUpper: "",
    crosshairText: "",
  });
  api.setPosition(playerId, [0, 0, 0]);
  message(playerId, "Tutorial complete!", "green", 4);
}
