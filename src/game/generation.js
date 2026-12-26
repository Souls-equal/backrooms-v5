/* Génération du niveau : copie de chunks autour des joueurs.
 *
 * Le monde ne construit aucun bloc : chaque case du niveau est un chunk de
 * 32 × 32 × 32 copié d'un modèle construit à la main (`copyChunk`). Le seul
 * bloc écrit est un **marqueur Bedrock** au coin du chunk destination, qui
 * répond « ce chunk est déjà là » après un redémarrage.
 *
 * Un chunk demandé n'est pas copié tout de suite :
 *   1. `api.getBlock` sur le chunk source : c'est **la demande**, le moteur
 *      envoie le chunk un ou deux ticks plus tard ;
 *   2. après `GENERATION.loadTicks`, `api.copyChunk` ;
 *   3. après `GENERATION.copyTicks`, le marqueur Bedrock.
 *
 * Le code d'origine menait **un** chunk à la fois, parce que le moteur
 * n'encaissait qu'une copie par tick. `GENERATION.maxInFlight` copies avancent
 * maintenant en parallèle, chacune avec son propre minuteur : un chunk en
 * chargement n'empêche pas un autre d'être copié, et le terrain se remplit
 * d'autant plus vite.
 *
 * Le choix du modèle est dans `src/core/wfc.js` (pur) ; ici on ne fait que
 * remplir la file et suivre l'état de la copie en cours.
 */

import { CHUNK_SIZE, GENERATION } from "../config.js";
import { LEVEL_DEST_CY, LEVEL_FALLBACK, LEVEL_SPAWN, LEVEL_SPAWN_CHUNK } from "../data/levels.js";
import { CHUNK_TEMPLATES } from "../data/templates.js";
import { selectTemplate } from "../core/wfc.js";
import { blockToChunk, chunkKey } from "../utils/geometry.js";
import { message } from "../utils/message.js";
import { afterTicks } from "../utils/scheduler.js";
import { getOnlinePlayers, isNearInterrupt, reportError } from "../utils/safe.js";
import { clearDead, playerState } from "./state.js";
import { session } from "./session.js";
import { startSpawningLoop } from "./mobs.js";
import { blockCameraEffectsTemporarily } from "./camera.js";
import { equipArmor } from "./loadout.js";

/** Couche de chunks du niveau courant (`LEVEL_DEST_CY`). */
let destCY = -10;
/** Mémoire des modèles posés : `"cx|cz"` → modèle (contraintes de faces). */
let placed = {};
/** Ordre d'insertion dans `placed`, pour l'éviction FIFO. */
let placedKeys = [];
/** Chunks déjà mis en file (cache court, vidé quand la file est drainée). */
let recentlyQueued = {};
/** File de copies à faire : `{ sourceChunk, destChunk, marker }`. */
let queue = [];
/** Copies en vol : `{ sourceChunk, destChunk, marker, state, tick }`. */
let inFlight = [];
/** Compteur de ticks de la génération. */
let genTick = 0;
/** Joueur dont on scanne les alentours au prochain scan. */
let playerIndex = 0;

/** Coin du chunk où se trouve le marqueur « déjà posé ». */
function markerPosition(cx, cz) {
  return [cx * CHUNK_SIZE, destCY * CHUNK_SIZE, cz * CHUNK_SIZE];
}

/** Un chunk est-il déjà posé ? (le marqueur Bedrock répond pour lui) */
function isChunkPlaced(cx, cz) {
  const marker = markerPosition(cx, cz);
  return api.getBlock(marker[0], marker[1], marker[2]) === GENERATION.markerBlock;
}

/** Mémorise un modèle posé, avec éviction FIFO au-delà de la limite. */
function rememberTemplate(key, template) {
  placed[key] = template;
  placedKeys.push(key);
  if (placedKeys.length > GENERATION.placedMemory) {
    delete placed[placedKeys.shift()];
  }
}

/** Met un chunk en file de copie à partir de son modèle. */
function enqueue(cx, cz, template) {
  queue.push({
    sourceChunk: [
      template.srcPos[0] * CHUNK_SIZE,
      template.srcPos[1] * CHUNK_SIZE,
      template.srcPos[2] * CHUNK_SIZE,
    ],
    destChunk: [cx * CHUNK_SIZE, destCY * CHUNK_SIZE, cz * CHUNK_SIZE],
    marker: markerPosition(cx, cz),
  });
  recentlyQueued[chunkKey(cx, cz)] = true;
}

/**
 * Scanne les alentours d'un joueur et met en file les chunks manquants, du plus
 * proche au plus loin.
 */
function enqueueAroundPlayer(playerId) {
  const state = playerState(playerId);
  if (!state.inLevel) return;
  const position = api.getPosition(playerId);
  if (!position) return;

  if (queue.length === 0 && inFlight.length === 0) recentlyQueued = {};
  if (queue.length >= GENERATION.queueLimit) return;

  const playerCx = blockToChunk(position[0], CHUNK_SIZE);
  const playerCz = blockToChunk(position[2], CHUNK_SIZE);

  const cells = [];
  for (let dx = -GENERATION.chunkRadius; dx <= GENERATION.chunkRadius; dx++) {
    for (let dz = -GENERATION.chunkRadius; dz <= GENERATION.chunkRadius; dz++) {
      cells.push([playerCx + dx, playerCz + dz, Math.abs(dx) + Math.abs(dz)]);
    }
  }
  cells.sort((a, b) => a[2] - b[2]);

  const fallback = LEVEL_FALLBACK[session.level] || LEVEL_FALLBACK[1];
  for (let i = 0; i < cells.length; i++) {
    if (isNearInterrupt()) return;
    if (queue.length >= GENERATION.queueLimit) return;

    const cx = cells[i][0];
    const cz = cells[i][1];
    const key = chunkKey(cx, cz);

    if (recentlyQueued[key]) continue;
    if (isChunkPlaced(cx, cz)) continue;

    const template = selectTemplate({
      templates: CHUNK_TEMPLATES,
      level: session.level,
      cx: cx,
      cz: cz,
      placed: placed,
      fallback: fallback,
    });
    if (!template) continue;

    rememberTemplate(key, template);
    enqueue(cx, cz, template);
  }
}

/** Fait avancer chaque copie en vol de son cran (chargement, copie, marqueur). */
function advanceInFlight() {
  if (inFlight.length === 0) return;
  const still = [];
  for (let i = 0; i < inFlight.length; i++) {
    const copy = inFlight[i];
    if (copy.state === "loading") {
      if (genTick - copy.tick < GENERATION.loadTicks) {
        still.push(copy);
        continue;
      }
      api.copyChunk(copy.sourceChunk, copy.destChunk);
      copy.state = "copying";
      copy.tick = genTick;
      still.push(copy);
      continue;
    }
    if (copy.state === "copying") {
      if (genTick - copy.tick < GENERATION.copyTicks) {
        still.push(copy);
        continue;
      }
      const marker = copy.marker;
      api.setBlock(marker[0], marker[1], marker[2], GENERATION.markerBlock);
    }
  }
  inFlight = still;
}

/** Démarre autant de copies que la marge le permet, dans l'ordre de la file. */
function fillInFlight() {
  while (inFlight.length < GENERATION.maxInFlight && queue.length > 0) {
    const item = queue.shift();
    api.getBlock(item.sourceChunk[0], item.sourceChunk[1], item.sourceChunk[2]);
    inFlight.push({
      sourceChunk: item.sourceChunk,
      destChunk: item.destChunk,
      marker: item.marker,
      state: "loading",
      tick: genTick,
    });
  }
}

/**
 * Avance la génération d'un tick : scan, puis pipeline de copies.
 *
 * Le nombre de copies simultanées est `GENERATION.maxInFlight` ; le scan, lui,
 * reste un joueur par cycle pour que le coût d'un tick ne dépende pas du nombre
 * de joueurs connectés.
 */
export function generationStep() {
  genTick++;

  if (genTick % GENERATION.scanTicks === 0) {
    const ids = getOnlinePlayers();
    if (ids.length > 0) {
      playerIndex = playerIndex % ids.length;
      enqueueAroundPlayer(ids[playerIndex]);
      playerIndex = (playerIndex + 1) % ids.length;
    }
  }

  advanceInFlight();
  fillInFlight();
}

/** Callback Bloxd `tick` : rien hors partie, rien en pause, rien au tutoriel. */
export function tick() {
  if (session.paused || session.level === 0) return;
  if (isNearInterrupt()) return;
  try {
    generationStep();
  } catch (error) {
    reportError("génération", error);
  }
}

/** Remet l'état de génération à zéro (nouveau niveau, retour au lobby). */
export function resetGeneration() {
  destCY = LEVEL_DEST_CY[session.level] || -10;
  placed = {};
  placedKeys = [];
  recentlyQueued = {};
  queue = [];
  inFlight = [];
  genTick = 0;
  playerIndex = 0;
  const players = getOnlinePlayers();
  for (let i = 0; i < players.length; i++) playerState(players[i]).inLevel = false;
}

/**
 * Lance un niveau.
 *
 * Le niveau 0 n'est pas généré : c'est le tutoriel, et les joueurs sont
 * simplement déplacés sur son point de spawn.
 */
export function startLevel(level) {
  const players = getOnlinePlayers();
  clearDead(players);
  session.level = level;
  session.generatorRepaired = false;
  resetGeneration();

  if (level === 0) {
    const spawn = LEVEL_SPAWN[0];
    for (let i = 0; i < players.length; i++) api.setPosition(players[i], spawn);
    return;
  }

  session.paused = false;
  destCY = LEVEL_DEST_CY[level] || -10;
  startSpawningLoop();

  const spawnTemplate = LEVEL_SPAWN_CHUNK[level];
  if (spawnTemplate) {
    const spawnCx = spawnTemplate.spawnCx;
    const spawnCz = spawnTemplate.spawnCz;
    const key = chunkKey(spawnCx, spawnCz);
    placed[key] = spawnTemplate;
    placedKeys.push(key);
    enqueueAtFront(spawnCx, spawnCz, spawnTemplate);
  }

  const spawn = LEVEL_SPAWN[level];
  for (let i = 0; i < players.length; i++) {
    const playerId = players[i];
    playerState(playerId).inLevel = true;
    /* Le fondu noir d'arrivée se fait sans inclinaison ni balancement : le
     * joueur ne voit rien, et la caméra ne doit pas bouger dans le noir. */
    blockCameraEffectsTemporarily(playerId, 60);
    api.setClientOptions(playerId, { cameraTint: [0, 0, 0, 1] });
    api.setPosition(playerId, spawn);
    /* Le téléport fait recréer l'entité du joueur côté moteur : l'armure posée
     * avant le déplacement n'est plus portée, elle « arrive après ». On la
     * repose une fois l'arrivée faite, puis à la fin du fondu. Les deux appels
     * sont idempotents (`setItemSlot` sur le même slot, le même objet). */
    afterTicks(() => equipArmor(playerId), 2);
    afterTicks(() => {
      api.setClientOptions(playerId, { cameraTint: [0, 0, 0, 0] });
      message(playerId, "Level " + level, "#d4cfa5", 4);
      equipArmor(playerId);
    }, 60);
  }
}

/** Le chunk de spawn passe devant tout le reste : le sol existe à l'arrivée. */
function enqueueAtFront(cx, cz, template) {
  const entry = {
    sourceChunk: [
      template.srcPos[0] * CHUNK_SIZE,
      template.srcPos[1] * CHUNK_SIZE,
      template.srcPos[2] * CHUNK_SIZE,
    ],
    destChunk: [cx * CHUNK_SIZE, destCY * CHUNK_SIZE, cz * CHUNK_SIZE],
    marker: markerPosition(cx, cz),
  };
  recentlyQueued[chunkKey(cx, cz)] = true;
  queue.unshift(entry);
}

/** Relance le niveau courant. */
export function reloadLevel() {
  startLevel(session.level);
}

/** Diagnostic `/br status` : taille de la file et copies en vol. */
export function generationStatus() {
  return {
    level: session.level,
    queued: queue.length,
    inFlight: inFlight.length,
    pending: inFlight.length === 0 ? "idle" : inFlight[0].state,
    placed: placedKeys.length,
    paused: session.paused,
  };
}
