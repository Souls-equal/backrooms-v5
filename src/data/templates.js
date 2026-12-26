/* Table des modèles de chunks.
 *
 * IMPORTANT : `srcPos` est en IDENTIFIANTS DE CHUNKS, pas en blocs.
 *   chunk [cx, cy, cz] → bloc [cx * 32, cy * 32, cz * 32]
 * La conversion se fait à un seul endroit (`generation.js`), au moment de
 * remplir la file de copies.
 *
 *   levels : niveaux où le modèle peut apparaître
 *   weight : poids relatif (tirage au poids, pas en pourcentage)
 *   faces  : optionnel — voir le système de faces dans `src/core/wfc.js`
 *
 * Remplir une entrée, c'est donner la coordonnée d'un chunk construit dans le
 * monde. Un modèle non construit ne casse rien : il copie du vide.
 */

export const CHUNK_TEMPLATES = [

  // ── LEVEL 1 — chunks [3→34, 0, 4] ────────────────────
  { name: "L1-A",          levels: [1], weight: 15, srcPos: [3,  0, 4] },
  { name: "L1-B",          levels: [1], weight: 15, srcPos: [4,  0, 4] },
  { name: "L1-C",          levels: [1], weight: 15, srcPos: [5,  0, 4] },
  { name: "L1-D",          levels: [1], weight: 15, srcPos: [6,  0, 4] },
  { name: "L1-E",          levels: [1], weight: 15, srcPos: [9,  0, 4] },
  { name: "L1-F",          levels: [1], weight: 15, srcPos: [10, 0, 4] },
  { name: "L1-G",          levels: [1], weight: 15, srcPos: [11, 0, 4] },
  { name: "L1-H",          levels: [1], weight: 15, srcPos: [12, 0, 4] },
  { name: "L1-I",          levels: [1], weight: 15, srcPos: [13, 0, 4] },
  { name: "L1-J",          levels: [1], weight: 15, srcPos: [14, 0, 4] },
  { name: "L1-K",          levels: [1], weight: 15, srcPos: [15, 0, 4] },
  { name: "L1-L",          levels: [1], weight: 15, srcPos: [16, 0, 4] },
  { name: "L1-M",          levels: [1], weight: 15, srcPos: [18, 0, 4] },
  { name: "L1-N",          levels: [1], weight: 15, srcPos: [19, 0, 4] },
  { name: "L1-O",          levels: [1], weight: 15, srcPos: [20, 0, 4] },
  { name: "L1-P",          levels: [1], weight: 15, srcPos: [21, 0, 4] },
  { name: "L1-Q",          levels: [1], weight: 15, srcPos: [22, 0, 4] },
  { name: "L1-R",          levels: [1], weight: 15, srcPos: [23, 0, 4] },
  { name: "L1-S",          levels: [1], weight: 15, srcPos: [26, 0, 4] },
  { name: "L1-T",          levels: [1], weight: 15, srcPos: [27, 0, 4] },
  { name: "L1-U",          levels: [1], weight: 15, srcPos: [29, 0, 4] },
  { name: "L1-V",          levels: [1], weight: 15, srcPos: [30, 0, 4] },
  { name: "L1-W",          levels: [1], weight: 15, srcPos: [31, 0, 4] },
  { name: "L1-X",          levels: [1], weight: 15, srcPos: [32, 0, 4] },
  // special
  { name: "L1-Hole_A",     levels: [1], weight: 25, srcPos: [7,  0, 4] },
  { name: "L1-Hole_B",     levels: [1], weight: 25, srcPos: [8,  0, 4] },
  { name: "L1-Nature_A",   levels: [1], weight: 15, srcPos: [17, 0, 4] },
  { name: "L1-Base_A",     levels: [1], weight: 14, srcPos: [24, 0, 4] },
  { name: "L1-Maze_A",     levels: [1], weight: 13, srcPos: [25, 0, 4] },
  { name: "L1-FakeExit_A", levels: [1], weight: 10, srcPos: [28, 0, 4] },
  { name: "L1-FakeExit_B", levels: [1], weight: 10, srcPos: [33, 0, 4] },
  { name: "L1-Exit_A",     levels: [1], weight: 14, srcPos: [34, 0, 4] },

  // ── LEVEL 2 ───────────────────────────────────────────
  { name: "L2-A",           levels: [2], weight: 15, srcPos: [3,  0, 6] },
  { name: "L2-B",           levels: [2], weight: 15, srcPos: [4,  0, 6] },
  { name: "L2-Generator_A", levels: [2], weight:  8, srcPos: [5,  0, 6] },
  { name: "L2-C",           levels: [2], weight: 15, srcPos: [6,  0, 6] },
  { name: "L2-D",           levels: [2], weight: 15, srcPos: [7,  0, 6] },
  { name: "L2-E",           levels: [2], weight: 15, srcPos: [8,  0, 6] },
  { name: "L2-F",           levels: [2], weight: 15, srcPos: [9,  0, 6] },
  { name: "L2-Staircase_A", levels: [2], weight:  5, srcPos: [10, 0, 6] },
  { name: "L2-Staircase_B", levels: [2], weight:  5, srcPos: [11, 0, 6] },
  { name: "L2-Staircase_C", levels: [2], weight:  5, srcPos: [12, 0, 6] },
  { name: "L2-Staircase_D", levels: [2], weight:  5, srcPos: [13, 0, 6] },
  { name: "L2-Room_A",      levels: [2], weight: 15, srcPos: [14, 0, 6] },
  { name: "L2-Room_B",      levels: [2], weight: 15, srcPos: [15, 0, 6] },
  { name: "L2-Room_C",      levels: [2], weight: 15, srcPos: [16, 0, 6] },
  { name: "L2-Elevator",    levels: [2], weight: 10, srcPos: [17, 0, 6] },

  // ── LEVEL 3 — Poolrooms [y=0, z=8] ───────────────────
  { name: "L3-A", srcPos: [3,  0, 8], faces: { north: "red",  south: "red",  east: "orange",  west: "orange"  }, levels: [3], weight: 10 },
  { name: "L3-B", srcPos: [4,  0, 8], faces: { north: "red",  south: "red",  east: "magenta", west: "magenta" }, levels: [3], weight: 10 },
  { name: "L3-C", srcPos: [5,  0, 8], faces: { north: "red",  south: "red",  east: "pink",    west: "pink"    }, levels: [3], weight: 10 },
  { name: "L3-D", srcPos: [6,  0, 8], faces: { north: "lime", south: "lime", east: "orange",  west: "orange"  }, levels: [3], weight: 10 },
  { name: "L3-E", srcPos: [7,  0, 8], faces: { north: "lime", south: "lime", east: "magenta", west: "magenta" }, levels: [3], weight: 10 },
  { name: "L3-F", srcPos: [8,  0, 8], faces: { north: "lime", south: "lime", east: "pink",    west: "pink"    }, levels: [3], weight: 10 },
  { name: "L3-G", srcPos: [9,  0, 8], faces: { north: "blue", south: "blue", east: "orange",  west: "orange"  }, levels: [3], weight: 10 },
  { name: "L3-H", srcPos: [10, 0, 8], faces: { north: "blue", south: "blue", east: "magenta", west: "magenta" }, levels: [3], weight: 10 },
  { name: "L3-I", srcPos: [11, 0, 8], faces: { north: "blue", south: "blue", east: "pink",    west: "pink"    }, levels: [3], weight: 10 },
  { name: "L3-J", srcPos: [12, 0, 8], faces: { north: "red",  south: "lime", east: "orange",  west: "orange"  }, levels: [3], weight: 10 },
  { name: "L3-K", srcPos: [13, 0, 8], faces: { north: "red",  south: "blue", east: "orange",  west: "orange"  }, levels: [3], weight: 10 },
  { name: "L3-L", srcPos: [14, 0, 8], faces: { north: "lime", south: "red",  east: "orange",  west: "orange"  }, levels: [3], weight: 10 },
  { name: "L3-M", srcPos: [15, 0, 8], faces: { north: "lime", south: "blue", east: "orange",  west: "orange"  }, levels: [3], weight: 10 },
  { name: "L3-N", srcPos: [16, 0, 8], faces: { north: "blue", south: "red",  east: "orange",  west: "orange"  }, levels: [3], weight: 10 },
  { name: "L3-O", srcPos: [17, 0, 8], faces: { north: "blue", south: "lime", east: "orange",  west: "orange"  }, levels: [3], weight: 10 },
  { name: "L3-P", srcPos: [18, 0, 8], faces: { north: "red",  south: "red",  east: "orange",  west: "magenta" }, levels: [3], weight: 10 },
  { name: "L3-Q", srcPos: [19, 0, 8], faces: { north: "red",  south: "red",  east: "orange",  west: "pink"    }, levels: [3], weight: 10 },
  { name: "L3-R", srcPos: [20, 0, 8], faces: { north: "red",  south: "red",  east: "magenta", west: "orange"  }, levels: [3], weight: 10 },
  { name: "L3-S", srcPos: [21, 0, 8], faces: { north: "red",  south: "red",  east: "magenta", west: "pink"    }, levels: [3], weight:  10 },
  { name: "L3-T", srcPos: [22, 0, 8], faces: { north: "red",  south: "red",  east: "pink",    west: "orange"  }, levels: [3], weight:  10 },
  { name: "L3-U", srcPos: [23, 0, 8], faces: { north: "red",  south: "red",  east: "pink",    west: "magenta" }, levels: [3], weight:  10 },
  { name: "L3-V", srcPos: [24, 0, 8], faces: { north: "red",  south: "lime", east: "orange",  west: "magenta" }, levels: [3], weight:  10 },
  { name: "L3-W", srcPos: [25, 0, 8], faces: { north: "red",  south: "lime", east: "orange",  west: "pink"    }, levels: [3], weight:  10 },
  { name: "L3-X", srcPos: [26, 0, 8], faces: { north: "red",  south: "lime", east: "magenta", west: "orange"  }, levels: [3], weight:  10 },
  { name: "L3-Y", srcPos: [27, 0, 8], faces: { north: "red",  south: "lime", east: "magenta", west: "pink"    }, levels: [3], weight:  10 },
  { name: "L3-Z", srcPos: [28, 0, 8], faces: { north: "red",  south: "lime", east: "pink",    west: "orange"  }, levels: [3], weight:  10 },
  { name: "L3-Exit", srcPos: [28, 0, 8], faces: { north: "red",  south: "lime", east: "pink",    west: "orange"  }, levels: [3], weight:  10 },
];
