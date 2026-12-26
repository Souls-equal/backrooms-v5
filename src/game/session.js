/* État de la partie, partagé par tous les modules.
 *
 * Ce qui décrit « le monde en ce moment » (et non un joueur) vit ici : le
 * niveau courant, le mode, la pause de la génération, le mot de passe de
 * l'ascenseur, et les drapeaux de démarrage des boucles. Les modules ne
 * gardent pas de copie : ils lisent `session`.
 */

export const session = {
  /** Niveau en cours. 0 = tutoriel / lobby, aucune génération. */
  level: 0,
  /** Nom du mode de jeu choisi dans le lobby (`normal`, `hardcore`). */
  mode: null,
  /** Une partie est-elle lancée ? */
  started: false,
  /** Génération et monstres sont-ils en pause ? */
  paused: true,
  /** La boucle du lobby tourne-t-elle ? */
  lobbyStarted: false,
  /** La coroutine d'effets (caméra, stats, santé mentale) a-t-elle démarré ? */
  effectsStarted: false,
  /** La boucle de spawn des monstres tourne-t-elle ? */
  spawningStarted: false,
  /** Générateur du niveau 2 réparé : le mot de passe a été donné. */
  generatorRepaired: false,
  /** Mot de passe de l'ascenseur (4 chiffres), tiré au démarrage. */
  password: null,
  /** Compteur du niveau 3 : cinq blocs « Hyper Compressed Messy Stone ». */
  counter: 0,
};

/** Remet la partie à l'état du lobby. */
export function resetSession() {
  session.level = 0;
  session.mode = null;
  session.started = false;
  session.paused = true;
  session.generatorRepaired = false;
  session.counter = 0;
}

/** Tire un mot de passe à quatre chiffres (« 0042 » reste quatre chiffres). */
export function rollPassword(random) {
  const draw = random === undefined ? Math.random : random;
  return Math.floor(draw() * 10000)
    .toString()
    .padStart(4, "0");
}
