/* Monstres : silhouettes noires et « smilers ».
 *
 * Un monstre est une `Draugr Huntress` rendue quasi invisible
 * (`setPlayerOpacity` à 0,001) et habillée de blocs noirs. Son apparence est
 * appliquée quatre ticks après le spawn : le moteur ne connaît l'entité qu'au
 * tick suivant, et les nœuds de mesh encore un peu plus tard.
 *
 * Le spawn suit les traces des joueurs : toutes les `MOBS.loopTicks`, on
 * mémorise la position de chacun ; au troisième échantillon, un monstre
 * apparaît là où le joueur était trois échantillons plus tôt. Au plafond de
 * `MOBS.maxAlive` monstres, le plus ancien s'efface pour laisser la place.
 *
 * Le code d'origine ne faisait apparaître que la silhouette noire, alors que le
 * masque du « smiler » (tête jaune, corps invisible) était déjà écrit. Les deux
 * formes se partagent maintenant les apparitions (`MOBS.smilerChance`), et les
 * rayons de traque du type sont posés une fois pour toutes
 * (`MOBS.settings`) : sans eux, le monstre gardait les valeurs par défaut du
 * moteur.
 */

import { MOBS } from "../config.js";
import { everyTicks, afterTicks } from "../utils/scheduler.js";
import { getOnlinePlayers, isNearInterrupt, reportError } from "../utils/safe.js";
import { setMobDefaults } from "../utils/entities.js";
import { playerState } from "./state.js";
import { session } from "./session.js";

/** Silhouette entièrement noire (type 2). */
const FULL_BLACK_MESH = [
  ["HeadMesh", "Box", { texture: "black_concrete", width: 0.5, height: 0.6, depth: 0.5 }, [0, 0.24, 0], [0, 0, 0]],
  ["TorsoNode", "Box", { texture: "black_concrete", width: 0.61, height: 0.63, depth: 0.31 }, [0, 0.34, 0], [0, 0, 0]],
  ["LegLeftMesh", "Box", { texture: "black_concrete", width: 0.35, height: 0.9, depth: 0.35 }, [0, -0.37, 0], [0, 0, 0]],
  ["LegRightMesh", "Box", { texture: "black_concrete", width: 0.35, height: 0.9, depth: 0.35 }, [0, -0.37, 0], [0, 0, 0]],
  ["ArmLeftMesh", "Box", { texture: "black_concrete", width: 0.25, height: 0.73, depth: 0.25 }, [0, -0.36, 0], [0, 0, 0]],
  ["ArmRightMesh", "Box", { texture: "black_concrete", width: 0.25, height: 0.73, depth: 0.25 }, [0, -0.36, 0], [0, 0, 0]],
];

/**
 * Smiler (type 1) : corps noir et tête jaune.
 *
 * L'original ne prévoyait qu'une tête, avec la texture
 * `patterned_glass_yellow` — un nom qui n'existe pas dans le jeu, si bien que
 * le smiler n'était qu'un monstre invisible. La tête prend `yellow_concrete`
 * (même famille que le `black_concrete` de la silhouette) et le corps garde la
 * silhouette noire : une tête jaune flottante se lirait comme un bug.
 */
const SMILER_MESH = [
  ["HeadMesh", "Box", { texture: "yellow_concrete", width: 0.5, height: 0.6, depth: 0.5 }, [0, 0.24, 0], [0, 0, 0]],
  ...FULL_BLACK_MESH.slice(1),
];

/**
 * Applique une silhouette nœud par nœud, à distance du spawn.
 *
 * Une entité qui vient d'apparaître n'a pas encore ses nœuds de mesh : un appel
 * dans le tick du spawn — ou juste après — est refusé par le moteur, sans lever
 * d'erreur. Comme rien ne permet de relire ce qui a été attaché, la silhouette
 * est reposée plusieurs fois (`MOBS.meshAttempts`), espacées de
 * `MOBS.meshRetryTicks` : réattacher un nœud déjà habillé est sans effet, alors
 * qu'un seul essai manqué laisse un monstre invisible.
 */
export function adaptMesh(entityId, mesh) {
  let attempt = 0;

  const apply = () => {
    attempt += 1;
    /* Le monstre a pu mourir ou être retiré entre deux tentatives. */
    if (api.getMobIds().indexOf(entityId) === -1) return;
    try {
      for (let i = 0; i < mesh.length; i++) {
        const node = mesh[i];
        api.updateEntityNodeMeshAttachment(entityId, node[0], node[1], node[2], node[3], node[4]);
      }
    } catch (error) {
      reportError("apparence du monstre", error);
    }
    if (attempt < MOBS.meshAttempts) afterTicks(apply, MOBS.meshRetryTicks);
  };

  afterTicks(apply, MOBS.meshDelayTicks);
}

/**
 * Fait apparaître un monstre.
 *
 * @param {number|string} monsterType `1`/`"smiler"` ou `2`/`"black"`
 * @param {number[]} position coordonnées de spawn
 * @returns {string|null} identifiant du mob
 */
export function spawnMonster(monsterType, position) {
  const mobId = api.attemptSpawnMob(MOBS.baseType, position[0], position[1], position[2], {
    playSoundOnSpawn: false,
  });
  if (!mobId) return null;
  api.setPlayerOpacity(mobId, 0.001);

  if (monsterType === "smiler" || monsterType === 1) adaptMesh(mobId, SMILER_MESH);
  if (monsterType === "black" || monsterType === 2) adaptMesh(mobId, FULL_BLACK_MESH);
  return mobId;
}

/** Forme tirée au sort pour une apparition : 1 = smiler, 2 = silhouette noire. */
function rollMonsterType() {
  return Math.random() < MOBS.smilerChance ? 1 : 2;
}

/** Vide la carte des monstres et les échantillons en attente. */
export function resetMobs() {
  const mobs = api.getMobIds();
  for (let i = 0; i < mobs.length; i++) api.despawnMob(mobs[i]);
  const players = getOnlinePlayers();
  for (let i = 0; i < players.length; i++) playerState(players[i]).mobSamples = [];
}

/**
 * Démarre la boucle de spawn (une seule fois par monde).
 *
 * Elle ne fait rien hors partie : ni en pause, ni au lobby, ni au tutoriel.
 */
export function startSpawningLoop() {
  if (session.spawningStarted) return;
  session.spawningStarted = true;

  /* Les rayons de traque sont posés une fois, avant le premier spawn : les
   * monstres déjà en vie gardent les réglages qu'ils avaient. */
  try {
    setMobDefaults(MOBS.baseType, MOBS.settings);
  } catch (error) {
    reportError("réglages des monstres", error);
  }

  everyTicks(() => {
    if (session.paused || session.level === 0) return;
    if (isNearInterrupt()) return;

    const ids = getOnlinePlayers();
    for (let i = 0; i < ids.length; i++) {
      const playerId = ids[i];
      const position = api.getPosition(playerId);
      if (!position) continue;
      const state = playerState(playerId);
      state.mobSamples.push([position[0], position[1], position[2]]);
      if (state.mobSamples.length >= MOBS.samplesBeforeSpawn) {
        const spawnAt = state.mobSamples[0];
        state.mobSamples = [];
        /* Au plafond, c'est le plus ancien qui s'efface, juste avant que le
         * nouveau n'apparaisse : vider la carte d'un coup (comportement
         * d'origine) faisait disparaître les monstres sous les yeux des
         * joueurs. Le plafond est vérifié au moment du spawn, pas en début de
         * boucle : sinon un passage à deux joueurs pouvait le dépasser. */
        const alive = api.getMobIds();
        if (alive.length >= MOBS.maxAlive) api.despawnMob(alive[0]);
        spawnMonster(rollMonsterType(), spawnAt);
      }
    }
  }, MOBS.loopTicks);
}

