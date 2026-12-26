/* Lobby : les pads de mode, le compte à rebours, le lancement et le retour.
 *
 * La boucle tourne toutes les `LOBBY.loopTicks` :
 *   1. elle téléporte ceux qui marchent dans la boutique (entrée et sortie) ;
 *   2. elle lit le pad sous chaque joueur et en déduit son mode ;
 *   3. elle affiche le mode, l'avertissement de modes mélangés ou le compte à
 *      rebours ;
 *   4. elle démarre le compte à rebours seulement si TOUS les joueurs prêts
 *      sont sur des pads du MÊME mode.
 *
 * Le code d'origine gardait ces variables dans la fermeture de
 * `startLobbySystem` ; `resetGame`, défini ailleurs, ne pouvait donc pas les
 * remettre à zéro et le lobby ne repartait jamais après une partie. Elles sont
 * maintenant dans ce module, et `resetGame` relance vraiment la boucle.
 */

import { LOBBY, SHOP, ZONES } from "../config.js";
import { GAME_MODES } from "../data/gameModes.js";
import { STAT_RULES, applyGameMode, resetRules } from "../data/statRules.js";
import { afterTicks, everyTicks } from "../utils/scheduler.js";
import { inZone } from "../utils/geometry.js";
import { broadcast } from "../utils/message.js";
import { getOnlinePlayers } from "../utils/safe.js";
import { modeByName } from "../data/gameModes.js";
import { playerState, resetStats, setFlag, setInventoryEnabled } from "./state.js";
import { resetSession, session } from "./session.js";
import { lockInventorySlots } from "./inventory.js";
import { equipLoadout } from "./loadout.js";
import { endTutorial, startTutorial } from "./tutorial.js";
import { updateHungerDisplay } from "./stats.js";
import { resetGeneration, startLevel } from "./generation.js";
import { resetMobs } from "./mobs.js";
import { enterShop, exitShop } from "./shop.js";

/** Boucle du lobby (créée au premier appel, arrêtée au lancement d'une partie). */
let lobbyLoop = null;
/** Compte à rebours en cours. */
let countdownHandle = null;
let countdownActive = false;
let countdownValue = LOBBY.countdownSeconds;
let lockedMode = null;

/** Texte du compte à rebours affiché sous le réticule. */
function countdownText() {
  return [
    { str: "" + countdownValue, style: { color: "#00FF00" } },
    { str: " sec", style: { color: "#8e8744" } },
  ];
}

/** Démarre le compte à rebours pour un mode donné. */
function startCountdown(mode) {
  if (countdownActive) return;
  countdownActive = true;
  countdownValue = LOBBY.countdownSeconds;
  lockedMode = mode;
  const chosenMode = mode;

  countdownHandle = everyTicks(() => {
    if (!countdownActive) {
      if (countdownHandle) countdownHandle.stop();
      return;
    }
    api.broadcastSound("pickUp", 1, 1.8);
    countdownValue--;

    if (countdownValue > 0) return;

    countdownHandle.stop();
    countdownHandle = null;
    countdownActive = false;
    session.started = true;
    api.broadcastSound("ominousBellHit", 1, 1);
    const ids = getOnlinePlayers();
    for (let i = 0; i < ids.length; i++) {
      api.setClientOption(ids[i], "middleTextLower", [
        { str: "The game begins!", style: { color: "red" } },
      ]);
    }
    afterTicks(() => {
      stopLobbyLoop();
      startGame(undefined, chosenMode);
    }, LOBBY.startDelayTicks);
  }, LOBBY.countdownTicks);
}

/** Annule le compte à rebours en cours (quelqu'un a quitté son pad). */
function cancelCountdown() {
  if (!countdownActive) return;
  countdownActive = false;
  if (countdownHandle) countdownHandle.stop();
  countdownHandle = null;
}

/** Un tour de la boucle du lobby. */
function lobbyTick() {
  if (session.started) return;
  const players = getOnlinePlayers();
  const ready = [];
  for (let i = 0; i < players.length; i++) {
    if (!playerState(players[i]).tutorial) ready.push(players[i]);
  }
  const readyTotal = ready.length;

  let anyInTutorial = false;
  for (let i = 0; i < players.length; i++) {
    const playerId = players[i];
    const position = api.getPosition(playerId);
    const tutorial = playerState(playerId).tutorial;
    if (tutorial) anyInTutorial = true;
    if (!position) continue;

    if (inZone(position, ZONES.enterShop)) enterShop(playerId);
    if (inZone(position, ZONES.exitShop)) exitShop(playerId);
    if (tutorial) continue;

    const inNormal = inZone(position, ZONES.startNormal);
    const inHardcore = inZone(position, ZONES.startHardcore);
    playerState(playerId).mode = inHardcore ? "hardcore" : inNormal ? "normal" : null;
  }

  const inZoneIds = [];
  for (let i = 0; i < ready.length; i++) {
    if (playerState(ready[i]).mode !== null) inZoneIds.push(ready[i]);
  }
  const count = inZoneIds.length;
  let allSameMode = count > 0;
  if (allSameMode) {
    const first = playerState(inZoneIds[0]).mode;
    for (let i = 1; i < inZoneIds.length; i++) {
      if (playerState(inZoneIds[i]).mode !== first) {
        allSameMode = false;
        break;
      }
    }
  }
  const chosenMode = allSameMode ? playerState(inZoneIds[0]).mode : null;

  for (let i = 0; i < ready.length; i++) {
    const playerId = ready[i];
    let modeLabel = "";
    if (chosenMode === "hardcore") modeLabel = [{ str: " HARDCORE", style: { color: "#FF4444" } }];
    else if (chosenMode === "normal") modeLabel = [{ str: " NORMAL", style: { color: "#d4cfa5" } }];

    const mixedWarning =
      count > 0 && !allSameMode
        ? [{ str: "All players must choose the same mode!", style: { color: "#FFA500" } }]
        : null;

    api.setClientOption(playerId, "middleTextUpper", modeLabel);
    api.setClientOption(
      playerId,
      "middleTextLower",
      mixedWarning
        ? mixedWarning
        : countdownActive
          ? countdownText()
          : [{ str: "Waiting...", style: { color: "#989764" } }],
    );
  }

  if (!anyInTutorial && allSameMode && count === readyTotal && readyTotal > 0) {
    startCountdown(chosenMode);
  } else {
    cancelCountdown();
  }
}

/** (Re)démarre la boucle du lobby. */
export function startLobbySystem() {
  if (lobbyLoop) return;
  session.lobbyStarted = true;
  lobbyLoop = everyTicks(lobbyTick, LOBBY.loopTicks);
}

/** Arrête la boucle du lobby (appelé au lancement d'une partie). */
export function stopLobbyLoop() {
  if (lobbyLoop) {
    lobbyLoop.stop();
    lobbyLoop = null;
  }
  session.lobbyStarted = false;
}

/**
 * Lance une partie.
 *
 * @param {number} [level] niveau de départ (par défaut celui du mode)
 * @param {string|object} [params] nom d'un mode ou objet de règles
 */
export function startGame(level, params) {
  let resolved;
  if (typeof params === "string") resolved = modeByName(params);
  else if (params && typeof params === "object") resolved = params;
  else resolved = GAME_MODES.normal;

  const resolvedLevel =
    level !== undefined ? level : resolved.level === undefined ? 1 : resolved.level;
  applyGameMode(resolved);

  session.started = true;
  session.mode = typeof params === "string" ? params : null;
  if (resolvedLevel !== 0) api.setMaxPlayers(1, 1);

  const players = getOnlinePlayers();
  for (let i = 0; i < players.length; i++) {
    const playerId = players[i];
    const state = playerState(playerId);
    setFlag(playerId, "all", true);
    state.hunger = STAT_RULES.hungerMax;
    api.setClientOptions(playerId, {
      useInventory: true,
      middleTextUpper: "",
      middleTextLower: "",
      showProgressBar: true,
      cameraTint: [0, 0, 0, 0],
      speedMultiplier: 1,
    });
    setInventoryEnabled(playerId, true);
    equipLoadout(playerId);
    updateHungerDisplay(playerId);
  }

  session.paused = false;
  startLevel(resolvedLevel);
}

/**
 * Retour au lobby : monstres, génération, statistiques, inventaire et options.
 *
 * Tout ce que la partie a modifié est remis à l'état de départ, puis la boucle
 * du lobby repart.
 */
export function resetGame() {
  resetMobs();
  resetSession();
  cancelCountdown();
  resetGeneration();
  resetRules();

  const players = getOnlinePlayers();
  for (let i = 0; i < players.length; i++) {
    const playerId = players[i];
    const state = playerState(playerId);

    setFlag(playerId, "all", false);
    resetStats(playerId);
    state.mode = null;

    delete state.options.middleTextLower;
    delete state.options.middleTextUpper;
    state.options.crosshairText = "";
    state.options.speedMultiplier = 1;
    state.options.cameraTint = null;

    /* Ordre imposé par le moteur : tout ce qui écrit dans l'inventaire
     * (vidage, verrous de slots) passe **avant** `useInventory: false`. Après,
     * les écritures sont refusées — et l'armure, elle, n'est pas reposée ici :
     * `equipLoadout` s'en charge au début de la partie, inventaire rouvert. */
    api.clearInventory(playerId);
    lockInventorySlots(playerId, SHOP.lockedSlots);
    api.setClientOptions(playerId, {
      useInventory: false,
      showProgressBar: false,
      speedMultiplier: 1,
      cameraTint: [0, 0, 0, 0],
      middleTextUpper: "",
      middleTextLower: [{ str: "You can start now.", style: { color: "#989764" } }],
      crosshairText: "",
      jumpAmount: 1,
    });
    setInventoryEnabled(playerId, false);
    updateHungerDisplay(playerId);

    api.setClientOptions(playerId, { cameraTint: [0, 0, 0, 1] });
    api.setPosition(playerId, LOBBY.spawn);
    afterTicks(() => {
      api.setClientOptions(playerId, { cameraTint: [0, 0, 0, 0] });
    }, 40);
  }

  api.setMaxPlayers(LOBBY.minPlayers, LOBBY.maxPlayers);
  broadcast("[GAME] Game reset - back to lobby", { color: "gray", fontWeight: 300 });
  startLobbySystem();
}

/**
 * Entrée en tutoriel : la partie en cours s'arrête, sans l'annonce de retour au
 * lobby (le tutoriel n'est pas un retour au lobby, c'est un mode de jeu).
 *
 * Le tutoriel n'avait aucun déclencheur dans le code d'origine :
 * `startTutorial` n'était appelé nulle part.
 */
export function enterTutorial(playerId) {
  stopLobbyLoop();
  cancelCountdown();
  resetMobs();
  resetSession();
  resetGeneration();
  resetRules();
  startTutorial(playerId);
}

/** Sortie du tutoriel : le joueur revient au lobby et la boucle repart. */
export function leaveTutorial(playerId) {
  endTutorial(playerId);
  startLobbySystem();
}

/** État du lobby, pour `/br status`. */
export function lobbyStatus() {
  return {
    started: session.started,
    countdown: countdownActive ? countdownValue : 0,
    mode: lockedMode,
    loop: lobbyLoop !== null,
  };
}
