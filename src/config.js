/* Configuration globale de Backrooms.
 *
 * Tout ce qui se règle sans toucher à la logique est ici : les positions du
 * lobby et de la boutique, les zones qui déclenchent une action, le rythme de
 * la génération, la palette et l'identifiant du propriétaire.
 *
 * Les coordonnées sont en BLOCS, sauf mention explicite « chunk » (la table des
 * modèles de `src/data/templates.js`, elle, est en identifiants de chunks).
 */

/** Nom affiché dans les messages système. */
export const GAME_NAME = "Backrooms";

/** 20 ticks par seconde côté Bloxd : toutes les durées « en ticks » partent d'ici. */
export const TICKS_PER_SECOND = 20;

/** Propriétaire du monde : seul joueur autorisé à utiliser les commandes `/br`. */
export const OWNER_DB_ID = "ObiDBF7R9UKdZlGWk-e55";

/** Taille d'un chunk Bloxd, en blocs. Sert à convertir les coordonnées de modèles. */
export const CHUNK_SIZE = 32;

/* ------------------------------------------------------------------ *
 * Lobby
 * ------------------------------------------------------------------ */

export const LOBBY = {
  /** Spawn du lobby (le joueur y arrive après l'intro). */
  spawn: [0, 16, 0],
  /** Nombre de joueurs : Bloxd reçoit un minimum et un maximum. */
  minPlayers: 2,
  maxPlayers: 4,
  /** Compte à rebours avant le lancement, en secondes. */
  countdownSeconds: 10,
  /** Rythme de la boucle du lobby, en ticks. */
  loopTicks: 10,
  /** Rythme du compte à rebours, en ticks (une seconde). */
  countdownTicks: TICKS_PER_SECOND,
  /** Attente après « The game begins! » avant `startGame`, en ticks (6 s). */
  startDelayTicks: 20 * 6,
};

/** Zones du lobby : on y entre en marchant, l'action est déclenchée par la boucle. */
export const ZONES = {
  /** Pad du mode normal. */
  startNormal: { min: [6, 7, 5], max: [10, 7, -5] },
  /** Pad du mode hardcore. */
  startHardcore: { min: [-6, 7, -5], max: [-10, 7, 5] },
  /** Entrée de la boutique du vendeur. */
  enterShop: { min: [-17, 24, -4], max: [-15, 28, -9] },
  /** Sortie de la boutique. */
  exitShop: { min: [-14, 24, -4], max: [-11.5, 28, -9] },
};

/** Positions de la boutique et du vendeur. */
export const SHOP = {
  sellerPosition: [-3.5, 25, -7.5],
  /** Zone où le vendeur est cherché avant d'en spawner un nouveau. */
  sellerAreaMin: [25, 30, 17],
  sellerAreaMax: [-14, 22, -19],
  /** Deux vendeurs suffisent : au-delà, on ne spawn plus. */
  maxSellers: 2,
  enterPosition: [-10.5, 25, -6.5],
  exitPosition: [-18.5, 25, -6.5],
  /** Inventaire Bloxd standard : 46 slots (0 à 45). */
  totalSlots: 46,
  /** Slots verrouillés au départ. */
  lockedSlots: 36,
  /** Amende prélevée quand un vol est repéré à la sortie (bornée à 0 par `setGold`). */
  stealFine: 500,
  /** Chance d'être pris en sortant avec un objet non payé. */
  stealCatchChance: 0.5,
};

/* ------------------------------------------------------------------ *
 * Génération
 * ------------------------------------------------------------------ */

export const GENERATION = {
  /** Rayon en chunks autour du joueur (grille 11 × 11). */
  chunkRadius: 5,
  /** Ticks d'attente après la lecture qui demande le chunk source. */
  loadTicks: 3,
  /** Ticks d'attente après `copyChunk` avant de poser le marqueur Bedrock. */
  copyTicks: 1,
  /** Un scan des joueurs tous les N ticks. */
  scanTicks: 10,
  /** Plafond de la file de chunks à copier. */
  queueLimit: 200,
  /** Nombre de chunks mémorisés pour les contraintes de faces (éviction FIFO). */
  placedMemory: 300,
  /** Bloc qui sert de marqueur « chunk déjà placé ». */
  markerBlock: "Bedrock",
};

/** Monstres : un toutes les N ticks par joueur, et jamais plus de N en même temps. */
export const MOBS = {
  /** Période de la boucle de spawn, en ticks (12 s). */
  loopTicks: 240,
  /** Échantillons de position avant de faire apparaître un monstre. */
  samplesBeforeSpawn: 4,
  /** Au-delà, on vide la carte des monstres. */
  maxAlive: 10,
  /** Type de mob utilisé comme base pour les silhouettes. */
  baseType: "Draugr Huntress",
};

/* ------------------------------------------------------------------ *
 * Interface
 * ------------------------------------------------------------------ */

/** Vitesse des messages volants (0 = vitesse par défaut du moteur). */
export const MESSAGE_SPEED = { normal: 0, fast: 100 };
