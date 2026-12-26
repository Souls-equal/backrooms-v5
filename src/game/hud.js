/* Textes d'interface permanents, écrits dans le cache d'options du joueur.
 *
 * La ligne du haut (`middleTextUpper`) est libre en partie : le lobby s'en sert
 * pour le mode choisi, mais une fois la partie lancée il ne reste que
 * `Mental: N` en bas et l'endurance sous le réticule. C'est là que se pose le
 * rappel du code de l'ascenseur.
 *
 * Pourquoi ce rappel : la réparation du générateur annonce le code une seule
 * fois, dans le chat — qui défile, et que personne ne relit en pleine fuite. Le
 * code reste propre au niveau (il redevient inconnu au suivant), donc l'afficher
 * ne dit rien que le joueur n'ait déjà gagné.
 */

import { session } from "./session.js";
import { playerState } from "./state.js";

/** Style du rappel : le beige de l'interface, sans clignotement. */
const OBJECTIVE_STYLE = { color: "#d4cfa5" };

/**
 * Écrit (ou efface) le rappel du code de l'ascenseur pour ce joueur.
 *
 * Le test porte sur le **joueur** (`inLevel`), pas sur la session : un joueur au
 * lobby ou au tutoriel n'est pas dans le niveau, même quand `session.level` en
 * décrit encore un — c'est le cas d'un tutoriel lancé depuis un bloc de code,
 * qui ne remet pas la session à zéro. Sans ça, le code du niveau interrompu
 * restait affiché au-dessus de l'écran du lobby.
 *
 * @param {object} options cache d'options client du joueur
 * @param {string} playerId joueur concerné
 */
export function updateObjectiveText(options, playerId) {
  const state = playerState(playerId);
  const showCode =
    state.inLevel && !state.tutorial && session.generatorRepaired && session.password;
  if (showCode) {
    options.middleTextUpper = [{ str: "Elevator code " + session.password, style: OBJECTIVE_STYLE }];
    return;
  }
  /* Une seule écriture pour effacer : ensuite la valeur reste vide. */
  if (options.middleTextUpper !== undefined && options.middleTextUpper !== "") {
    options.middleTextUpper = "";
  }
}
