import { randomBytes } from "node:crypto";

export type IdPrefix = "ses" | "msg" | "prt" | "per";

let lastTime = 0;
let counter = 0;

/**
 * Génère un identifiant préfixé, triable par ordre de création. Le préfixe
 * (`ses`, `msg`, `prt`, `per`) rend chaque id auto-descriptif dans les logs et
 * le flux d'événements — on sait toujours à quoi se rattache un id sans le
 * résoudre. La partie temps (ms base36) garantit l'ordre lexicographique ; un
 * compteur intra-milliseconde évite les collisions quand plusieurs parts sont
 * créées dans la même milliseconde (fréquent en streaming).
 */
export function createID(prefix: IdPrefix): string {
  const now = Date.now();
  if (now === lastTime) {
    counter += 1;
  } else {
    lastTime = now;
    counter = 0;
  }
  const time = now.toString(36).padStart(9, "0");
  const seq = counter.toString(36).padStart(3, "0");
  const rand = randomBytes(4).toString("hex");
  return `${prefix}_${time}${seq}${rand}`;
}
