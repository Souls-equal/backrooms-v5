/* État par joueur.
 *
 * Le code d'origine éparpillait une dizaine d'objets globaux (`playerHunger`,
 * `staminaData`, `mentalHealth`, `playerFlags`, `playerClientOptionsCache`,
 * `healingPlayers`, `playerInTutorial`, `playerMode`, `_mobPositions`…) dont les
 * clés devaient rester synchronisées à la main — un joueur qui parttait laissait
 * des restes dans chacun. Un seul enregistrement par joueur remplace tout ça :
 * une entrée, une suppression, et jamais de clé orpheline.
 *
 * Ce module ne parle pas à `api` : il ne fait que tenir l'état.
 */

import { createStamina } from "../core/stamina.js";
import { STAT_RULES } from "../data/statRules.js";

const players = new Map();

/** Enregistrement d'un joueur qui arrive dans le monde. */
export function createPlayerState() {
  return {
    /** Interrupteurs de simulation : endurance, faim, santé mentale. */
    flags: { stamina: false, hunger: false, mental: false },
    /** Faim courante (0 à `STAT_RULES.hungerMax`). */
    hunger: STAT_RULES.hungerMax,
    /** Endurance : valeur, épuisement, dernier saut. */
    stamina: createStamina(STAT_RULES.staminaMax),
    /** Santé mentale (0 à 100). */
    mental: 100,
    /** Dernier palier annoncé (0 à 4). */
    mentalStage: 0,
    /** Le joueur est-il passé sous le palier « Low Mental Health » ? */
    lowMental: false,
    /** Ticks passés sous ce palier, pour le rythme des dégâts. */
    lowMentalTimer: 0,
    /** Ticks de simulation propres au joueur (faim, endurance). */
    ticks: 0,
    /** Soin en cours (`{ startTime, duration, tolerance, startPos, lastSound }`). */
    healing: null,
    /** Le joueur est-il dans le tutoriel ? */
    tutorial: false,
    /** Mode choisi en marchant sur un pad (`normal`, `hardcore`, `null`). */
    mode: null,
    /** Le joueur est-il mort (en attente de réapparition) ? */
    dead: false,
    /** Le joueur participe-t-il à la génération du niveau courant ? */
    inLevel: false,
    /** Cache des options client à renvoyer au moteur à chaque tick. */
    options: {},
    /**
     * Le joueur a-t-il un inventaire (`useInventory`) ?
     *
     * Pendant l'introduction il n'en a pas : toute écriture de slot est alors
     * refusée par le moteur. On tient donc le drapeau ici plutôt que de le
     * redemander à `api`, qui ne sait pas le relire.
     */
    inventoryOn: false,
    /** Dernières positions échantillonnées (spawn de monstre). */
    mobSamples: [],
  };
}

/** Enregistrement du joueur, créé à la demande. */
export function playerState(playerId) {
  let state = players.get(playerId);
  if (!state) {
    state = createPlayerState();
    players.set(playerId, state);
  }
  return state;
}

/** Oublie complètement un joueur (départ, fin de partie). */
export function forgetPlayer(playerId) {
  players.delete(playerId);
}

/**
 * Note l'état de l'inventaire d'un joueur.
 *
 * À appeler juste après tout `setClientOptions` qui touche `useInventory` :
 * c'est la seule trace de cet état, et `equipArmor` s'y fie pour ne pas écrire
 * dans un inventaire fermé (ce que le moteur refuse, erreur à la clé).
 */
export function setInventoryEnabled(playerId, enabled) {
  playerState(playerId).inventoryOn = enabled;
}

/** Le joueur peut-il recevoir des objets (inventaire ouvert) ? */
export function isInventoryEnabled(playerId) {
  return playerState(playerId).inventoryOn;
}

/** Active ou désactive un interrupteur de simulation. */
export function setFlag(playerId, flag, value) {
  const state = playerState(playerId);
  if (flag === "all") {
    state.flags.stamina = value;
    state.flags.hunger = value;
    state.flags.mental = value;
    return;
  }
  state.flags[flag] = value;
}

/** Au moins un interrupteur est-il actif pour ce joueur ? */
export function anyFlag(playerId) {
  const flags = playerState(playerId).flags;
  return Boolean(flags.stamina || flags.hunger || flags.mental);
}

/**
 * Remet les statistiques d'un joueur à neuf (faim, endurance, santé mentale).
 *
 * Les options client sont conservées : elles décrivent l'affichage, pas la
 * partie en cours.
 */
export function resetStats(playerId) {
  const state = playerState(playerId);
  state.hunger = STAT_RULES.hungerMax;
  state.stamina = createStamina(STAT_RULES.staminaMax);
  state.mental = 100;
  state.mentalStage = 0;
  state.lowMental = false;
  state.lowMentalTimer = 0;
  state.ticks = 0;
  state.healing = null;
  state.dead = false;
  state.mobSamples = [];
  return state;
}

/** Marque un joueur comme mort (il attend sa réapparition). */
export function markDead(playerId) {
  playerState(playerId).dead = true;
}

/** Tous les joueurs en jeu sont-ils morts ? */
export function allDead(playerIds) {
  if (playerIds.length === 0) return false;
  for (let i = 0; i < playerIds.length; i++) {
    if (!playerState(playerIds[i]).dead) return false;
  }
  return true;
}

/** Remet les drapeaux de mort à zéro (nouveau niveau, retour au lobby). */
export function clearDead(playerIds) {
  for (let i = 0; i < playerIds.length; i++) playerState(playerIds[i]).dead = false;
}
