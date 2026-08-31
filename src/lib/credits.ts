import { db } from "@/db";
import { creditTransactions, user } from "@/db/schema";
import { eq, sql } from "drizzle-orm";

/** Exécuteur de requêtes : la base elle-même, ou une transaction en cours. */
type Executor = Parameters<Parameters<typeof db.transaction>[0]>[0] | typeof db;

export type GrantCreditsOptions = {
  userId: string;
  amount: number;
  type?: "grant" | "adjustment";
  description?: string;
  ref?: string;
};

/**
 * Écrit l'octroi dans un exécuteur donné, sans ouvrir de transaction.
 *
 * Existe pour que l'appelant puisse rattacher le crédit à **sa** transaction.
 * L'attribution d'un code de réclamation en a besoin : sans cela, la
 * réclamation était validée dans une transaction et le crédit accordé dans une
 * autre, sur une connexion différente. Un incident entre les deux consommait
 * définitivement le code — la contrainte d'unicité empêche toute nouvelle
 * tentative — sans jamais créditer qui que ce soit.
 */
export async function grantCreditsWith(executor: Executor, opts: GrantCreditsOptions) {
  const { userId, amount, type = "grant", description, ref } = opts;
  const inserted = await executor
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
  await executor
    .update(user)
    .set({
      creditBalance: sql`${user.creditBalance} + ${amount.toFixed(8)}`,
    })
    .where(eq(user.id, userId));
}

/**
 * Ajoute des crédits à un utilisateur. `ref` (ex: id de facture Stripe)
 * garantit l'idempotence : un même ref n'est jamais crédité deux fois.
 */
export async function grantCredits(opts: GrantCreditsOptions) {
  await db.transaction(async (tx) => {
    await grantCreditsWith(tx, opts);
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

/**
 * Confisque l'intégralité du solde de crédits d'un utilisateur (remise à
 * zéro), avec une écriture d'ajustement négative dans le ledger pour
 * traçabilité. N'a aucun effet si le solde est déjà nul ou négatif.
 */
export async function confiscateCredits(opts: {
  userId: string;
  description?: string;
}) {
  const { userId, description } = opts;
  await db.transaction(async (tx) => {
    const [row] = await tx
      .select({ balance: user.creditBalance })
      .from(user)
      .where(eq(user.id, userId))
      .limit(1);
    const balance = row ? Number(row.balance) : 0;
    if (balance <= 0) return;
    await tx.insert(creditTransactions).values({
      userId,
      amount: (-balance).toFixed(8),
      type: "adjustment",
      description:
        description ?? "Confiscation des crédits — annulation de l'abonnement",
    });
    await tx
      .update(user)
      .set({ creditBalance: "0" })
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
