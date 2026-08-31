import { randomBytes } from "crypto";
import { and, eq, lt, sql } from "drizzle-orm";
import { db } from "@/db";
import { creditClaimCodes, creditClaimRedemptions } from "@/db/schema";
import { grantCreditsWith } from "./credits";

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // sans 0/O/1/I

export function normalizeClaimCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/\s+/g, "");
}

/** Génère un code lisible du type XXXX-XXXX-XXXX. */
export function generateClaimCode(): string {
  const bytes = randomBytes(12);
  let out = "";
  for (let i = 0; i < 12; i++) {
    out += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
    if (i % 4 === 3 && i !== 11) out += "-";
  }
  return out;
}

export class ClaimCodeError extends Error {}

/**
 * Réclame un code : crédite le compte de l'utilisateur une seule fois par
 * (code, utilisateur), dans la limite du nombre maximal de réclamations du
 * code. Le solde obtenu est utilisable même sans abonnement.
 */
export async function redeemClaimCode(
  userId: string,
  rawCode: string,
): Promise<{ credits: number }> {
  const code = normalizeClaimCode(rawCode);
  if (!code) throw new ClaimCodeError("Code requis.");

  const [claimCode] = await db
    .select()
    .from(creditClaimCodes)
    .where(eq(creditClaimCodes.code, code))
    .limit(1);
  if (!claimCode || !claimCode.active) {
    throw new ClaimCodeError("Ce code n'existe pas ou n'est plus actif.");
  }
  if (claimCode.expiresAt && claimCode.expiresAt <= new Date()) {
    throw new ClaimCodeError("Ce code a expiré.");
  }
  if (
    claimCode.maxRedemptions !== null &&
    claimCode.redemptionCount >= claimCode.maxRedemptions
  ) {
    throw new ClaimCodeError("Ce code a atteint sa limite de réclamations.");
  }

  await db.transaction(async (tx) => {
    const inserted = await tx
      .insert(creditClaimRedemptions)
      .values({ codeId: claimCode.id, userId })
      .onConflictDoNothing({
        target: [creditClaimRedemptions.codeId, creditClaimRedemptions.userId],
      })
      .returning({ id: creditClaimRedemptions.id });
    if (inserted.length === 0) {
      throw new ClaimCodeError("Vous avez déjà réclamé ce code.");
    }

    const updated = await tx
      .update(creditClaimCodes)
      .set({ redemptionCount: sql`${creditClaimCodes.redemptionCount} + 1` })
      .where(
        claimCode.maxRedemptions === null
          ? eq(creditClaimCodes.id, claimCode.id)
          : and(
              eq(creditClaimCodes.id, claimCode.id),
              lt(creditClaimCodes.redemptionCount, claimCode.maxRedemptions),
            ),
      )
      .returning({ id: creditClaimCodes.id });
    if (updated.length === 0) {
      throw new ClaimCodeError("Ce code a atteint sa limite de réclamations.");
    }

    // Le crédit fait partie de la **même** transaction que la réclamation.
    // Accordé après coup, sur une connexion distincte, un incident entre les
    // deux (coupure, redémarrage, indisponibilité de la base) laissait la
    // réclamation enregistrée sans crédit — et la contrainte d'unicité
    // interdisait ensuite toute nouvelle tentative : le code était consommé
    // pour rien, sans recours possible côté utilisateur.
    //
    // `ref` garantit toujours l'idempotence en cas de reprise côté client.
    await grantCreditsWith(tx, {
      userId,
      amount: Number(claimCode.credits),
      description: `Code de réclamation ${claimCode.code}`,
      ref: `claim:${claimCode.id}:${userId}`,
    });
  });

  return { credits: Number(claimCode.credits) };
}
