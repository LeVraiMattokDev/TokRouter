import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from "crypto";

/**
 * Chiffrement au repos des clés API de fournisseurs personnalisés
 * (`providers.apiKeyEncrypted`). AES-256-GCM, clé dérivée de
 * `PROVIDER_KEY_ENCRYPTION_SECRET`. N'est requis qu'à l'usage réel (ajout ou
 * lecture d'un fournisseur personnalisé) : une instance qui n'utilise pas
 * cette fonctionnalité n'a pas besoin de définir cette variable.
 */

let cachedKey: Buffer | null = null;

function getKey(): Buffer {
  if (cachedKey) return cachedKey;
  const secret = process.env.PROVIDER_KEY_ENCRYPTION_SECRET;
  if (!secret) {
    throw new Error(
      "PROVIDER_KEY_ENCRYPTION_SECRET manquant : requis pour ajouter ou utiliser un fournisseur personnalisé.",
    );
  }
  cachedKey = scryptSync(secret, "tokrouter-provider-keys", 32);
  return cachedKey;
}

export function encryptSecret(plaintext: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", getKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return [iv, authTag, encrypted].map((buf) => buf.toString("base64")).join(".");
}

export function decryptSecret(ciphertext: string): string {
  const [ivB64, tagB64, dataB64] = ciphertext.split(".");
  if (!ivB64 || !tagB64 || !dataB64) throw new Error("Format de clé chiffrée invalide.");
  const decipher = createDecipheriv("aes-256-gcm", getKey(), Buffer.from(ivB64, "base64"));
  decipher.setAuthTag(Buffer.from(tagB64, "base64"));
  return Buffer.concat([
    decipher.update(Buffer.from(dataB64, "base64")),
    decipher.final(),
  ]).toString("utf8");
}
