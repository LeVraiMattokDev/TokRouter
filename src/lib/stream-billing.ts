/**
 * Garantit que la fin d'un flux amont est bien traitée, même si le client
 * raccroche avant la fin.
 *
 * Le problème qu'on corrige ici : la facturation d'une génération streamée a
 * lieu dans le `flush()` du `TransformStream` qui réécrit le flux, parce que
 * c'est le seul endroit où l'on connaît l'usage réel — les fournisseurs
 * compatibles OpenAI n'émettent le bloc `usage` que dans le tout dernier
 * événement SSE. Or `flush()` n'est appelé que si le côté *writable* se ferme
 * normalement. Quand le client HTTP coupe la connexion, Next annule le
 * `readable` de la réponse, l'annulation remonte le `pipeThrough`, le
 * `writable` est *aborté* — et `flush()` n'est jamais exécuté.
 *
 * Conséquences constatées, toutes déterministes et sans course :
 * - la génération n'est jamais débitée alors qu'elle a bien été produite et
 *   facturée par le fournisseur en amont ;
 * - aucune ligne `usage_records` n'est écrite, donc le quota quotidien de
 *   l'offre gratuite (compté sur cette table) n'augmente jamais ;
 * - côté chat web, `onFinish` ne tourne pas : la réponse de l'assistant n'est
 *   pas enregistrée et disparaît au rechargement. C'est ce qui se produit à
 *   chaque appui sur « Arrêter ».
 *
 * La correction : ne pas propager l'annulation du client vers l'amont. On
 * continue de lire le flux transformé jusqu'à son terme, en jetant la sortie
 * que plus personne n'attend. Le `writable` se ferme alors normalement,
 * `flush()` s'exécute, et la facturation a lieu comme si le client était resté.
 *
 * Ce que ça ne fait pas : annuler la génération en amont pour économiser des
 * jetons. C'est délibéré — le fournisseur a déjà produit (et facturé) ce qu'il
 * a envoyé ; l'objectif est de facturer ce qui a réellement été consommé, pas
 * de l'éviter.
 *
 * Suppose un serveur qui vit plus longtemps que la requête, ce qui est le cas
 * ici (PM2 en mode cluster, voir `ecosystem.config.js`). Sur une plateforme
 * sans état qui détruit l'exécution dès la réponse fermée, ce drain devrait
 * être confié à `after()` de `next/server`.
 */

/** Filet de sécurité si l'amont ne se termine jamais : on n'attend pas indéfiniment. */
const DRAIN_TIMEOUT_MS = 300_000;

export function settleStreamOnDisconnect(
  upstreamBody: ReadableStream<Uint8Array>,
  transform: TransformStream<Uint8Array, Uint8Array>,
  onDisconnect?: () => void,
): ReadableStream<Uint8Array> {
  const reader = upstreamBody.pipeThrough(transform).getReader();

  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        const { done, value } = await reader.read();
        if (done) {
          controller.close();
          return;
        }
        controller.enqueue(value);
      } catch (error) {
        controller.error(error);
      }
    },

    cancel() {
      // Le client est parti. On rend la main tout de suite (l'annulation ne
      // doit pas attendre la fin de la génération) et on draine en tâche de
      // fond : c'est ce drain qui déclenchera `flush()`, donc la facturation.
      onDisconnect?.();
      void drainToCompletion(reader);
    },
  });
}

async function drainToCompletion(reader: ReadableStreamDefaultReader<Uint8Array>) {
  const giveUp = new Promise<"timeout">((resolve) =>
    setTimeout(() => resolve("timeout"), DRAIN_TIMEOUT_MS).unref?.(),
  );
  try {
    while (true) {
      const result = await Promise.race([reader.read(), giveUp]);
      if (result === "timeout") {
        console.error("Drain post-déconnexion abandonné après délai : facturation possiblement perdue.");
        await reader.cancel().catch(() => {});
        return;
      }
      if (result.done) return;
    }
  } catch {
    // L'amont a été coupé : il n'y a plus rien à facturer au-delà de ce que
    // `flush()` aura déjà pu enregistrer.
  }
}
