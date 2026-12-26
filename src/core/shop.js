/* Économie de la boutique : prix, paiement, amende.
 *
 * Le vendeur ne vend pas un objet à l'unité mais le slot tenu en main : le prix
 * est donc `prix unitaire × quantité`. Un objet sans prix (0) est refusé.
 *
 * Module pur : aucun appel à `api`.
 */

/** Porte-monnaie : une valeur négative n'existe pas. */
export function clampGold(value) {
  const amount = Math.floor(Number(value) || 0);
  return amount < 0 ? 0 : amount;
}

/** Prix d'un slot tenu en main (`amount` objets). */
export function priceOf(prices, itemName, amount) {
  const unit = prices[itemName];
  if (!unit) return 0;
  const count = Math.floor(Number(amount) || 1);
  return unit * (count < 1 ? 1 : count);
}

/** Le joueur peut-il payer ? */
export function canPay(gold, price) {
  return price > 0 && clampGold(gold) >= price;
}

/** Porte-monnaie après une dépense ou un gain. */
export function goldAfter(gold, delta) {
  return clampGold(clampGold(gold) + Math.floor(Number(delta) || 0));
}
