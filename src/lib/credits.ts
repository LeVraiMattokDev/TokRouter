import { db } from "@/db";
import { creditTransactions, user } from "@/db/schema";
import { eq, sql } from "drizzle-orm";

/**
 * Ajoute des crédits à un utilisateur. `ref` (ex: id de facture Stripe)
 * garantit l'idempotence : un même ref n'est jamais crédité deux fois.
 */
export async function grantCredits(opts: {
  userId: string;
  amount: number;
  type?: "grant" | "adjustment";
  description?: string;
  ref?: string;
}) {
  const { userId, amount, type = "grant", description, ref } = opts;
  await db.transaction(async (tx) => {
    const inserted = await tx
      .insert(creditTransactions)
      .values({
        userId,
        amount: amount.toFixed(8),
        type,
        description,
        ref,
      })
      .onConflictDoNothing({ target: creditTransactions.ref })
      .returning({ id: creditTransactions.id });
    if (inserted.length === 0) return; // ref déjà traité
    await tx
      .update(user)
      .set({
        creditBalance: sql`${user.creditBalance} + ${amount.toFixed(8)}`,
      })
      .where(eq(user.id, userId));
  });
}

/**
 * Débite des crédits après une génération. Le solde peut passer légèrement
 * en négatif (le débit a lieu après la réponse) ; l'accès est bloqué tant
 * que le solde est <= 0.
 */
export async function debitCredits(opts: {
  userId: string;
  amount: number;
  description?: string;
}) {
  const { userId, amount, description } = opts;
  if (amount <= 0) return;
  await db.transaction(async (tx) => {
    await tx.insert(creditTransactions).values({
      userId,
      amount: (-amount).toFixed(8),
      type: "usage",
      description,
    });
    await tx
      .update(user)
      .set({
        creditBalance: sql`${user.creditBalance} - ${amount.toFixed(8)}`,
      })
      .where(eq(user.id, userId));
  });
}

export async function getBalance(userId: string): Promise<number> {
  const [row] = await db
    .select({ balance: user.creditBalance })
    .from(user)
    .where(eq(user.id, userId))
    .limit(1);
  return row ? Number(row.balance) : 0;
}
