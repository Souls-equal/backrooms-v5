/* Messages joueur : le « flying middle message » et le panneau de statut.
 *
 * `message()` est le seul chemin d'écriture vers un joueur : il garde la même
 * signature que dans le code d'origine (`playerId, text, color, time, icon,
 * speed`) pour que les appels se lisent pareil partout.
 *
 * Règle de style du projet : aucun emoji Unicode dans les textes du jeu. Les
 * icônes sont des noms d'objets Bloxd (l'argument `icon` d'origine), qui
 * s'affichent comme des items dans le message.
 */

import { MESSAGE_SPEED } from "../config.js";
import { reportError } from "./safe.js";

const DEFAULT_DURATION_SECONDS = 3;
const FONT_SIZE = "30px";

/**
 * Affiche un message volant au milieu de l'écran du joueur.
 *
 * @param {string} playerId destinataire
 * @param {string} text texte affiché
 * @param {string} [color] couleur CSS simple
 * @param {number} [time] durée en secondes
 * @param {string|false} [icon] nom d'objet Bloxd affiché avant le texte
 * @param {number} [speed] vitesse de défilement (0 = celle du moteur)
 */
export function message(playerId, text, color, time, icon, speed) {
  const duration = time || DEFAULT_DURATION_SECONDS;
  const content = [];
  if (icon !== false && icon !== undefined) {
    content.push({ icon: icon, style: { fontSize: FONT_SIZE, color: color || "white" } });
  }
  content.push({ str: text, style: { fontSize: FONT_SIZE, color: color || "white" } });
  try {
    api.sendFlyingMiddleMessage(playerId, content, speed === undefined ? MESSAGE_SPEED.normal : speed, duration * 1000);
  } catch (error) {
    reportError("sendFlyingMiddleMessage", error);
  }
}

/** Message diffusé à tout le monde, avec un style discret par défaut. */
export function broadcast(text, style) {
  try {
    api.broadcastMessage(text, style || { fontWeight: 300, color: "gray" });
  } catch (error) {
    reportError("broadcastMessage", error);
  }
}
