/* Banc d'essai du bundle.
 *
 * `world-code/worldCode.js` est chargé dans un contexte `vm` avec une fausse
 * `api` qui imite Bloxd : blocs, chunks, joueurs, inventaire, mobs, base de
 * données, QTE, options client. C'est exactement le fichier qui sera collé dans
 * Bloxd, exécuté par une boucle de ticks : les tests voient donc le code qui
 * part en jeu, pas une copie.
 *
 * Ce que la fausse API imite volontairement du moteur :
 *   - un chunk non envoyé répond `null`, et la lecture EST la demande : le
 *     chunk arrive un tick plus tard ;
 *   - `copyChunk` ne fait rien si la source ou la destination n'est pas
 *     envoyée ;
 *   - une entité « mesh » n'existe pour le moteur qu'au tick suivant ;
 *   - `getBlock` renvoie toujours un nom de bloc, jamais `undefined`.
 *
 * Ce qu'elle n'imite pas : la physique, les dégâts réels, les QTE. Un test qui
 * clique sur une caisse doit donc terminer la QTE lui-même.
 */

import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
export const BUNDLE_PATH = path.join(ROOT, "world-code", "worldCode.js");

/** Taille d'un chunk Bloxd, en blocs. */
export const CHUNK_SIZE = 32;

/** Chaîne un texte brut à partir d'un `CustomTextStyling` ou d'une liste. */
export function flatten(parts) {
  if (parts === null || parts === undefined) return "";
  if (typeof parts === "string") return parts;
  if (Array.isArray(parts)) return parts.map(flatten).join("");
  if (typeof parts === "object") return parts.str === undefined ? "" : String(parts.str);
  return String(parts);
}

/** Lit un fichier du bundle comme texte (utilisé par les tests de build). */
export function readBundle() {
  return fs.readFileSync(BUNDLE_PATH, "utf8");
}

/**
 * Crée un monde Bloxd simulé.
 *
 * @param {object} [options]
 * @param {object} [options.ownerDbId] identifiant du propriétaire, si le monde en a un
 * @param {number} [options.loadRadius] rayon de chunks chargés autour d'un joueur
 * @param {function} [options.random] hasard injecté (QTE, butin, vols)
 */
export function createWorld(options = {}) {
  const loadRadius = options.loadRadius === undefined ? 6 : options.loadRadius;
  const state = {
    blocks: new Map(),
    loadedChunks: new Set(),
    pendingChunks: [],
    floors: new Map(),
    copies: [],
    players: new Map(),
    online: [],
    mobs: new Map(),
    meshes: new Map(),
    nextId: 1,
    tick: 0,
    db: new Map(),
    lobbyDb: new Map(),
    messages: [],
    broadcasts: [],
    sounds: [],
    clientOptions: [],
    clientOptionState: new Map(),
    inventory: new Map(),
    /* Écritures d'inventaire refusées : le moteur les rejette quand le joueur
     * n'a pas d'inventaire (`useInventory: false`, pendant l'introduction). */
    inventoryErrors: [],
    qtes: new Map(),
    itemDrops: [],
    progressBars: [],
    itemStats: [],
    craftingRecipes: [],
    mobDefaults: [],
    playerSettings: [],
    blockData: new Map(),
    maxPlayers: null,
    opacity: [],
    prices: [],
    clock: 1_700_000_000_000,
    random: options.random || Math.random,
    interrupt: false,
    kicked: [],
    facing: new Map(),
  };

  const key = (x, y, z) =>
    Math.floor(x) + "," + Math.floor(y) + "," + Math.floor(z);
  const chunkKeyOf = (x, y, z) =>
    Math.floor(x / CHUNK_SIZE) + "|" + Math.floor(y / CHUNK_SIZE) + "|" + Math.floor(z / CHUNK_SIZE);
  const chunkKeyOfPos = (position) => chunkKeyOf(position[0], position[1], position[2]);

  function loadChunkNear(position) {
    const cx = Math.floor(position[0] / CHUNK_SIZE);
    const cy = Math.floor(position[1] / CHUNK_SIZE);
    const cz = Math.floor(position[2] / CHUNK_SIZE);
    for (let dx = -loadRadius; dx <= loadRadius; dx++) {
      for (let dz = -loadRadius; dz <= loadRadius; dz++) {
        for (let dy = -1; dy <= 1; dy++) {
          state.loadedChunks.add(cx + dx + "|" + (cy + dy) + "|" + (cz + dz));
        }
      }
    }
  }

  function player(playerId) {
    const entry = state.players.get(playerId);
    if (!entry) throw new Error("unknown player: " + playerId);
    return entry;
  }

  function slots(playerId) {
    let map = state.inventory.get(playerId);
    if (!map) {
      map = new Map();
      state.inventory.set(playerId, map);
    }
    return map;
  }

  function slotView(entry) {
    if (!entry) return null;
    return {
      name: entry.name,
      amount: entry.amount,
      attributes: {
        customDisplayName: entry.customDisplayName,
        customDescription: entry.customDescription,
        customAttributes: entry.customAttributes,
      },
    };
  }

  function rememberOption(playerId, option, value) {
    state.clientOptions.push({ playerId, option, value });
    let options = state.clientOptionState.get(playerId);
    if (!options) {
      options = {};
      state.clientOptionState.set(playerId, options);
    }
    options[option] = value;
  }

  /** Le joueur a-t-il un inventaire ouvert côté client ? */
  function inventoryEnabled(playerId) {
    const options = state.clientOptionState.get(playerId);
    return !options || options.useInventory !== false;
  }

  const api = {
    ownerDbId: options.ownerDbId || null,

    /* --- journalisation ------------------------------------------------ */
    log(message) {
      state.messages.push({ playerId: null, text: String(message), kind: "log" });
    },
    broadcastMessage(message, style) {
      state.broadcasts.push({ text: flatten(message), style });
    },
    sendMessage(playerId, message, style) {
      state.messages.push({ playerId, text: flatten(message), kind: "chat", style });
    },
    sendFlyingMiddleMessage(playerId, text, speed, duration) {
      state.messages.push({
        playerId,
        text: flatten(text),
        kind: "middle",
        speed,
        duration,
      });
    },
    playSound(playerId, name, volume, pitch) {
      state.sounds.push({ playerId, name, volume, pitch });
    },
    broadcastSound(name, volume, pitch) {
      state.sounds.push({ playerId: null, name, volume, pitch });
    },

    /* --- joueurs ------------------------------------------------------- */
    getPlayerIds() {
      return state.online.slice();
    },
    playerIsInGame(playerId) {
      return state.online.indexOf(playerId) !== -1;
    },
    checkValid(playerId) {
      return state.online.indexOf(playerId) !== -1;
    },
    getPlayerDbId(playerId) {
      return "db-" + playerId;
    },
    getPlayerDbValue(playerId, dbKey) {
      const bucket = state.db.get(playerId);
      return bucket && bucket.has(dbKey) ? bucket.get(dbKey) : null;
    },
    setPlayerDbValue(playerId, dbKey, value) {
      let bucket = state.db.get(playerId);
      if (!bucket) {
        bucket = new Map();
        state.db.set(playerId, bucket);
      }
      bucket.set(dbKey, value);
    },
    getLobbyDbValue(dbKey) {
      return state.lobbyDb.has(dbKey) ? state.lobbyDb.get(dbKey) : null;
    },
    setLobbyDbValue(dbKey, value) {
      state.lobbyDb.set(dbKey, value);
    },
    getPosition(playerId) {
      const entry = state.players.get(playerId);
      return entry ? Array.from(entry.position) : null;
    },
    setPosition(playerId, a, b, c) {
      /* `Array.from` : les tableaux qui viennent du contexte `vm` n'ont pas le
       * prototype d'ici, et `deepEqual` les distinguerait. */
      const position = Array.isArray(a) ? Array.from(a) : [a, b, c];
      const entry = state.players.get(playerId);
      if (entry) entry.position = position;
      else if (state.mobs.has(playerId)) state.mobs.get(playerId).position = position;
      else if (state.meshes.has(playerId)) state.meshes.get(playerId).position = position;
      else state.meshes.set(playerId, { type: "unknown", position });
      if (entry) loadChunkNear(position);
    },
    getPlayerFacingInfo(playerId) {
      return { moveHeading: state.facing.has(playerId) ? state.facing.get(playerId) : 0 };
    },
    getHealth(playerId) {
      const entry = state.players.get(playerId);
      return entry ? entry.health : null;
    },
    applyHealthChange(playerId, delta) {
      const entry = state.players.get(playerId);
      if (!entry) return null;
      entry.health = Math.max(0, Math.min(20, entry.health + delta));
      return entry.health;
    },
    kickPlayer(playerId, reason) {
      state.kicked.push({ playerId, reason });
    },
    setMaxPlayers(min, max) {
      state.maxPlayers = [min, max];
    },
    setClientOptions(playerId, values) {
      for (const option of Object.keys(values)) rememberOption(playerId, option, values[option]);
    },
    setClientOption(playerId, option, value) {
      rememberOption(playerId, option, value);
    },
    setPlayerPose(playerId, pose) {
      state.messages.push({ playerId, text: "pose:" + pose, kind: "pose" });
    },
    scalePlayerMeshNodes() {},
    setPlayerOpacity(entityId, value) {
      state.opacity.push({ entityId, value });
    },

    /* --- inventaire ---------------------------------------------------- */
    getItemSlot(playerId, index) {
      return slotView(slots(playerId).get(index));
    },
    setItemSlot(playerId, index, name, amount, attributes) {
      if (!inventoryEnabled(playerId)) {
        state.inventoryErrors.push({ playerId, index, name, call: "setItemSlot" });
        return;
      }
      const map = slots(playerId);
      if (!name || name === "Air" || amount === 0) {
        map.delete(index);
        return;
      }
      map.set(index, {
        name,
        amount: amount === undefined ? 1 : amount,
        customDisplayName: attributes && attributes.customDisplayName,
        customDescription: attributes && attributes.customDescription,
        customAttributes: attributes && attributes.customAttributes,
      });
    },
    giveItem(playerId, itemName, amount, attributes) {
      if (!inventoryEnabled(playerId)) {
        state.inventoryErrors.push({ playerId, index: null, name: itemName, call: "giveItem" });
        return false;
      }
      const map = slots(playerId);
      for (let i = 0; i < 46; i++) {
        if (!map.has(i)) {
          this.setItemSlot(playerId, i, itemName, amount === undefined ? 1 : amount, attributes || {});
          return true;
        }
      }
      return false;
    },
    giveItemStack(playerId, itemName, amount, attributes) {
      return this.giveItem(playerId, itemName, amount, attributes);
    },
    removeItemName(playerId, itemName, amount) {
      const map = slots(playerId);
      let left = amount === undefined ? 1 : amount;
      for (const [index, entry] of Array.from(map.entries())) {
        if (left <= 0) break;
        if (entry.name !== itemName) continue;
        const taken = Math.min(left, entry.amount);
        entry.amount -= taken;
        left -= taken;
        if (entry.amount <= 0) map.delete(index);
      }
      return left === 0;
    },
    clearInventory(playerId) {
      slots(playerId).clear();
    },
    getHeldItem(playerId) {
      const entry = state.players.get(playerId);
      if (!entry || !entry.held) return null;
      return {
        name: entry.held.name,
        amount: entry.held.amount === undefined ? 1 : entry.held.amount,
        customDisplayName: entry.held.customDisplayName,
        customDescription: entry.held.customDescription,
        customAttributes: entry.held.customAttributes,
      };
    },
    getSelectedInventorySlotI(playerId) {
      const entry = state.players.get(playerId);
      return entry && entry.selectedSlot !== undefined ? entry.selectedSlot : 0;
    },
    setItemStat(playerId, itemId, stat, value) {
      state.itemStats.push({ playerId, itemId, stat, value });
    },
    editItemCraftingRecipes(playerId, name, recipes) {
      state.craftingRecipes.push({ playerId, name, recipes });
    },
    removeItemCraftingRecipes(playerId, name) {
      state.craftingRecipes.push({ playerId, name, removed: true });
    },

    /* --- blocs et chunks ----------------------------------------------- */
    getBlock(x, y, z) {
      const chunkKey = chunkKeyOf(x, y, z);
      if (!state.loadedChunks.has(chunkKey)) {
        if (!state.pendingChunks.some((entry) => entry.key === chunkKey)) {
          state.pendingChunks.push({ key: chunkKey, ticks: 1 });
        }
        return null;
      }
      const value = state.blocks.get(key(x, y, z));
      if (value !== undefined) return value;
      /* Une copie pose un sol : la couche du bas du chunk destination. */
      const floorY = state.floors.get(chunkKey);
      if (floorY !== undefined && Math.floor(y) === floorY) return "Stone Bricks";
      return "Air";
    },
    setBlock(x, y, z, blockName) {
      state.blocks.set(key(x, y, z), blockName);
    },
    setBlockRect(from, to, blockName) {
      const low = [0, 1, 2].map((axis) => Math.min(from[axis], to[axis]));
      const high = [0, 1, 2].map((axis) => Math.max(from[axis], to[axis]));
      for (let x = low[0]; x <= high[0]; x++) {
        for (let y = low[1]; y <= high[1]; y++) {
          for (let z = low[2]; z <= high[2]; z++) {
            if (!state.loadedChunks.has(chunkKeyOf(x, y, z))) {
              state.pendingChunks.push({ key: chunkKeyOf(x, y, z), ticks: 1 });
              continue;
            }
            state.blocks.set(key(x, y, z), blockName);
          }
        }
      }
    },
    getBlockData(x, y, z) {
      const value = state.blockData.get(key(x, y, z));
      return value === undefined ? null : JSON.parse(JSON.stringify(value));
    },
    setBlockData(x, y, z, data) {
      state.blockData.set(key(x, y, z), JSON.parse(JSON.stringify(data)));
    },
    setCanChangeBlock() {},
    copyChunk(from, to) {
      /* `tick` date la copie : les tests de génération vérifient combien de
       * chunks partent dans le même tick (pipeline parallèle). */
      state.copies.push({ from: Array.from(from), to: Array.from(to), tick: state.tick });
      const source = chunkKeyOfPos(from);
      const destination = chunkKeyOfPos(to);
      if (!state.loadedChunks.has(source)) return;
      if (!state.loadedChunks.has(destination)) return;
      state.floors.set(destination, Math.floor(to[1]));
    },
    isBlockInLoadedChunk(x, y, z) {
      return state.loadedChunks.has(chunkKeyOf(x, y, z));
    },

    /* --- QTE ------------------------------------------------------------ */
    addQTE(playerId, config) {
      const id = "qte-" + state.nextId++;
      state.qtes.set(id, { playerId, config });
      return id;
    },
    hasActiveQTE(playerId) {
      for (const qte of state.qtes.values()) {
        if (qte.playerId === playerId) return true;
      }
      return false;
    },
    finishQTE(qteId) {
      state.qtes.delete(qteId);
    },
    closeChestForPlayer() {},

    /* --- entités -------------------------------------------------------- */
    attemptSpawnMob(mobType, x, y, z, mobOptions) {
      const id = "mob-" + state.nextId++;
      state.mobs.set(id, {
        type: mobType,
        position: [x, y, z],
        name: (mobOptions && mobOptions.name) || null,
        spawnedAt: state.clock,
      });
      return id;
    },
    despawnMob(mobId) {
      state.mobs.delete(mobId);
    },
    getMobIds() {
      return Array.from(state.mobs.keys());
    },
    getEntityType(entityId) {
      if (state.mobs.has(entityId)) return state.mobs.get(entityId).type;
      if (state.players.has(entityId)) return "Player";
      return null;
    },
    getEntityName(entityId) {
      if (state.mobs.has(entityId)) return state.mobs.get(entityId).name;
      if (state.players.has(entityId)) return state.players.get(entityId).name;
      return null;
    },
    getEntitiesInRect(min, max) {
      const inside = (position) => {
        for (let axis = 0; axis < 3; axis++) {
          const low = Math.min(min[axis], max[axis]);
          const high = Math.max(min[axis], max[axis]);
          if (position[axis] < low || position[axis] > high) return false;
        }
        return true;
      };
      const ids = [];
      for (const [id, mob] of state.mobs) if (inside(mob.position)) ids.push(id);
      for (const [id, player] of state.players) if (inside(player.position)) ids.push(id);
      return ids;
    },
    setMobAiState() {},
    passifyHostility() {},
    setDefaultMobSetting(mobType, setting, value) {
      state.mobDefaults.push({ mobType, setting, value });
    },
    setTargetedPlayerSettingForEveryone(entityId, setting, value, included) {
      state.playerSettings.push({ entityId, setting, value, included });
    },
    attemptCreateMeshEntity(type, meshOptions, name) {
      const id = "mesh-" + state.nextId++;
      state.meshes.set(id, { type, meshOptions, name, attachments: [] });
      return id;
    },
    updateEntityNodeMeshAttachment(entityId, node, meshType, meshOptions, position, rotation) {
      const mesh = state.meshes.get(entityId);
      if (!mesh) {
        state.meshes.set(entityId, { type: "unknown", attachments: [] });
      }
      state.meshes.get(entityId).attachments.push({ node, meshOptions, position, rotation });
    },
    createItemDrop(x, y, z, itemName, amount, isPublic, attributes, lifetime, owner) {
      const id = "drop-" + state.nextId++;
      state.itemDrops.push({ id, x, y, z, itemName, amount, isPublic, attributes, lifetime, owner });
      return id;
    },

    /* --- divers --------------------------------------------------------- */
    progressBarUpdate(playerId, progress, colour) {
      state.progressBars.push({ playerId, progress, colour });
    },
    handlePurchaseAttempt(playerId, itemName) {
      state.prices.push({ playerId, itemName });
    },
    isNearInterrupt() {
      return state.interrupt;
    },
    now() {
      return state.clock;
    },
  };

  const context = vm.createContext({ api, console });
  /* `Math` appartient au contexte, pas à ce module : c'est donc depuis
   * l'intérieur du contexte qu'on remplace son hasard. */
  const setContextRandom = vm.runInContext("(fn) => { Math.random = fn; }", context);
  const originalRandom = vm.runInContext("Math.random", context);
  const source = readBundle();
  vm.runInContext(source, context, { filename: "world-code/worldCode.js" });

  /** Avance d'un tick les chunks en attente d'envoi. */
  function advanceChunks() {
    for (let i = state.pendingChunks.length - 1; i >= 0; i--) {
      state.pendingChunks[i].ticks -= 1;
      if (state.pendingChunks[i].ticks > 0) continue;
      state.loadedChunks.add(state.pendingChunks[i].key);
      state.pendingChunks.splice(i, 1);
    }
  }

  const world = {
    state,
    context,
    api,
    /** Callbacks exposés par le bundle (ils sont affectés au contexte global). */
    callbacks: context,
    /** Textes de tous les messages, dans l'ordre. */
    text() {
      return state.messages.map((entry) => entry.text).join("\n");
    },
    /** Textes reçus par un joueur (chat + messages volants). */
    textFor(playerId) {
      return state.messages
        .filter((entry) => entry.playerId === playerId)
        .map((entry) => entry.text)
        .join("\n");
    },
    /** Dernière valeur d'une option client. */
    option(playerId, option) {
      const options = state.clientOptionState.get(playerId);
      return options ? options[option] : undefined;
    },
    addPlayer(playerId, name, position) {
      state.players.set(playerId, {
        name: name || playerId,
        position: (position || [0, 16, 0]).slice(),
        health: 20,
        held: null,
        selectedSlot: 0,
      });
      state.online.push(playerId);
      loadChunkNear(state.players.get(playerId).position);
      return state.players.get(playerId);
    },
    removePlayer(playerId) {
      state.online = state.online.filter((id) => id !== playerId);
    },
    /** Déplace un joueur sans passer par l'API (il a marché). */
    movePlayer(playerId, position) {
      state.players.get(playerId).position = position.slice();
      loadChunkNear(position);
    },
    setFacing(playerId, heading) {
      state.facing.set(playerId, heading);
    },
    setHeld(playerId, item) {
      state.players.get(playerId).held = item;
    },
    setHealth(playerId, health) {
      state.players.get(playerId).health = health;
    },
    healthOf(playerId) {
      return state.players.get(playerId).health;
    },
    inventoryOf(playerId) {
      const map = state.inventory.get(playerId) || new Map();
      return Array.from(map.entries()).map(([index, entry]) => ({ index, ...entry }));
    },
    /** Ajoute de l'or au joueur (base de données, clé `money`). */
    setGold(playerId, amount) {
      api.setPlayerDbValue(playerId, "money", amount);
    },
    goldOf(playerId) {
      return api.getPlayerDbValue(playerId, "money");
    },
    blockAt(x, y, z) {
      return api.getBlock(x, y, z);
    },
    /** Lance un tick complet : chunks, moteur, callbacks. */
    tick(count = 1) {
      for (let i = 0; i < count; i++) {
        state.tick += 1;
        advanceChunks();
        context.tick();
      }
    },
    /** Termine une QTE en attente pour un joueur. */
    finishQTE(playerId, result) {
      for (const [id, qte] of state.qtes) {
        if (qte.playerId === playerId) {
          state.qtes.delete(id);
          context.onPlayerFinishQTE(playerId, id, result);
          return id;
        }
      }
      return null;
    },
    /**
     * Fixe le hasard du bundle (`Math.random` dans le contexte `vm`).
     *
     * Le code de jeu appelle `Math.random` directement, comme il le fera en
     * jeu : c'est donc la fonction du contexte qu'il faut remplacer, pas une
     * copie injectée.
     */
    setRandom(value) {
      const draw = typeof value === "function" ? value : () => value;
      setContextRandom(draw);
    },
    /** Rétablit le hasard du contexte. */
    resetRandom() {
      setContextRandom(originalRandom);
    },
    /** Fait avancer l'horloge (`api.now`), pour les soins. */
    advanceClock(ms) {
      state.clock += ms;
    },
    playerIdOf(entityId) {
      return state.players.has(entityId) ? entityId : null;
    },
  };

  return world;
}
