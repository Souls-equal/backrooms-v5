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
  /**
   * Rayon en chunks autour du joueur (grille 13 × 13 = 169 chunks).
   *
   * Le rayon était de 5 (121 chunks) pour ne pas saturer un moteur qui
   * n'encaissait qu'une copie à la fois ; le pipeline ci-dessous et la marge de
   * calcul mesurée (`npm run bench`) permettent une case de plus, donc un bord
   * du monde plus lointain.
   */
  chunkRadius: 6,
  /** Ticks d'attente après la lecture qui demande le chunk source. */
  loadTicks: 3,
  /** Ticks d'attente après `copyChunk` avant de poser le marqueur Bedrock. */
  copyTicks: 1,
  /** Un scan des joueurs tous les N ticks (un joueur à la fois). */
  scanTicks: 5,
  /**
   * Copies simultanées.
   *
   * Un emplacement met `loadTicks + copyTicks` ticks à rendre un chunk (4), donc
   * le débit du pipeline vaut `maxInFlight / 4` chunks par tick : à 12, trois
   * chunks par tick, et un niveau de 169 chunks est copié en une soixantaine de
   * ticks — juste avant la fin du fondu noir d'arrivée (60 ticks). Le code
   * d'origine copiait un chunk par tick, soit 169 ticks de remplissage.
   *
   * C'est la seule valeur de ce fichier qui dépend d'une limite du moteur qu'on
   * ne peut pas mesurer depuis ici (le coût d'un `copyChunk` côté serveur) :
   * elle est volontairement réglable à un seul endroit. Si un monde se met à
   * saccader à l'arrivée dans un niveau, c'est ici qu'on redescend.
   */
  maxInFlight: 12,
  /** Plafond de la file de chunks à copier. */
  queueLimit: 300,
  /** Nombre de chunks mémorisés pour les contraintes de faces (éviction FIFO). */
  placedMemory: 400,
  /** Bloc qui sert de marqueur « chunk déjà placé ». */
  markerBlock: "Bedrock",
};

/**
 * Monstres : un toutes les N ticks par joueur, et jamais plus de N en même temps.
 *
 * Le rythme d'origine (une boucle de 12 s, quatre échantillons avant un spawn)
 * laissait 48 s entre deux monstres par joueur : le monde paraissait vide. Une
 * boucle de 8 s et trois échantillons donnent un monstre toutes les 24 s, ce que
 * le moteur encaisse sans effort aujourd'hui.
 */
export const MOBS = {
  /** Période de la boucle de spawn, en ticks (8 s). */
  loopTicks: 160,
  /** Échantillons de position avant de faire apparaître un monstre. */
  samplesBeforeSpawn: 3,
  /** Au-delà, on vide la carte des monstres. */
  maxAlive: 14,
  /** Type de mob utilisé comme base pour les silhouettes. */
  baseType: "Draugr Huntress",
  /** Part de « smilers » (tête jaune seule) parmi les apparitions. */
  smilerChance: 0.35,
  /**
   * Ticks d'attente avant d'habiller un monstre.
   *
   * Le moteur refuse `updateEntityNodeMeshAttachment` sur une entité qui vient
   * d'apparaître : elle n'existe qu'au tick suivant, et ses nœuds de mesh un
   * peu après. Une tentative trop tôt est simplement ignorée — le monstre reste
   * alors invisible, puisque son corps est rendu transparent
   * (`setPlayerOpacity` à 0,001) et que ce sont les blocs qui l'habillent.
   */
  meshDelayTicks: 8,
  /** Deuxième et troisième tentatives, si la première est tombée trop tôt. */
  meshAttempts: 3,
  meshRetryTicks: 8,
  /**
   * Réglages du type de mob, appliqués une fois au premier niveau.
   *
   * Sans eux, le monstre garde les valeurs par défaut du moteur : il peut
   * ignorer un joueur à dix blocs ou le suivre à travers tout le niveau. Les
   * rayons sont explicites pour que la traque reste lisible et survivable — les
   * dégâts, eux, restent ceux du moteur (`attackDamage` n'est pas touché).
   */
  settings: {
    chaseRadius: 64,
    territoryRadius: 64,
    hostilityRadius: 24,
    stoppingRadius: 1.2,
  },
};

/* ------------------------------------------------------------------ *
 * Interface
 * ------------------------------------------------------------------ */

/** Vitesse des messages volants (0 = vitesse par défaut du moteur). */
export const MESSAGE_SPEED = { normal: 0, fast: 100 };
