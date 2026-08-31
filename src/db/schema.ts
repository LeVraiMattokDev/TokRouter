import {
  pgTable,
  text,
  timestamp,
  boolean,
  integer,
  numeric,
  uuid,
  index,
  primaryKey,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

// ---------------------------------------------------------------------------
// Better Auth
// ---------------------------------------------------------------------------

export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
  role: text("role").notNull().default("user"),
  signupIp: text("signup_ip"),
  // Une suppression est réversible : le compte est désactivé et conservé.
  // La date sert d'échéance de rétention et permet à un admin de le restaurer.
  deletionScheduledFor: timestamp("deletion_scheduled_for"),
  // Date d'anonymisation effective, une fois le délai de restauration écoulé.
  // Le compte n'est pas supprimé de la table : les écritures comptables
  // (`credit_transactions`) référencent son id et doivent être conservées
  // bien plus longtemps que les données personnelles. Après anonymisation,
  // la ligne ne contient plus ni identité, ni adresse e-mail, ni IP.
  anonymizedAt: timestamp("anonymized_at"),
  // Solde de crédits (1 crédit = 1 USD de valeur facturée, marge incluse)
  creditBalance: numeric("credit_balance", { precision: 16, scale: 8 })
    .notNull()
    .default("0"),
  stripeCustomerId: text("stripe_customer_id"),
});

export const session = pgTable(
  "session",
  {
    id: text("id").primaryKey(),
    expiresAt: timestamp("expires_at").notNull(),
    token: text("token").notNull().unique(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
  },
  // Même raison que pour `account` : la session est relue par `user_id` à
  // chaque requête authentifiée, et la cascade de suppression la parcourt.
  (t) => [index("session_user_idx").on(t.userId)],
);

export const account = pgTable(
  "account",
  {
  id: text("id").primaryKey(),
  accountId: text("account_id").notNull(),
  providerId: text("provider_id").notNull(),
  // Better Auth 1.7 rattache l'identité d'un compte à son émetteur : le même
  // `accountId` peut exister chez deux fournisseurs différents sans collision.
  //
  // Colonne GÉNÉRÉE, et c'est essentiel : Better Auth ne renseigne pas ce
  // champ à l'insertion, il laisse la base fournir la valeur. Déclarée
  // simplement `NOT NULL`, elle recevait donc NULL et **toute inscription
  // échouait en 500** — voir migrations/20260831_account_issuer_generated.sql.
  // La dériver de `provider_id` reprend exactement la règle du remplissage
  // initial et la rend impossible à oublier ou à faire diverger.
  issuer: text("issuer")
    .notNull()
    .generatedAlwaysAs(sql`'local:' || "provider_id"`),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  idToken: text("id_token"),
  accessTokenExpiresAt: timestamp("access_token_expires_at"),
  refreshTokenExpiresAt: timestamp("refresh_token_expires_at"),
  scope: text("scope"),
  password: text("password"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("account_issuer_account_id_idx").on(t.issuer, t.accountId),
    // Postgres n'indexe PAS automatiquement une clé étrangère. Sans cet index,
    // chaque connexion (Better Auth lit le compte par `user_id`) et chaque
    // suppression de compte parcourent toute la table.
    index("account_user_idx").on(t.userId),
  ],
);

export const verification = pgTable("verification", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: timestamp("expires_at").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

// ---------------------------------------------------------------------------
// Abonnements & facturation
// ---------------------------------------------------------------------------

export const plans = pgTable("plans", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  description: text("description"),
  priceCents: integer("price_cents").notNull(),
  currency: text("currency").notNull().default("eur"),
  // Crédits accordés à chaque période de facturation
  creditsPerMonth: numeric("credits_per_month", { precision: 16, scale: 8 }).notNull(),
  stripeProductId: text("stripe_product_id").notNull(),
  stripePriceId: text("stripe_price_id").notNull(),
  active: boolean("active").notNull().default(true),
  sortOrder: integer("sort_order").notNull().default(0),
  /**
   * `individual` : abonnement personnel, une souscription par personne.
   * `team` : offre d'équipe. `priceCents` et `creditsPerMonth` s'entendent
   * alors **par siège**, et la quantité Stripe suit le nombre de membres.
   *
   * Un seul catalogue plutôt que deux tables : les deux sortes de plan
   * partagent produit Stripe, marge, crédits et — surtout — le mapping de
   * droits PinLLM déjà versionné dans `pinllm_plan_entitlements`. Une offre
   * d'équipe y déclare simplement l'édition `team`.
   */
  kind: text("kind").notNull().default("individual"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const subscriptions = pgTable(
  "subscriptions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    planId: uuid("plan_id").references(() => plans.id),
    stripeSubscriptionId: text("stripe_subscription_id").notNull().unique(),
    status: text("status").notNull(),
    currentPeriodEnd: timestamp("current_period_end"),
    cancelAtPeriodEnd: boolean("cancel_at_period_end").notNull().default(false),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [index("subscriptions_user_idx").on(t.userId)],
);

// ---------------------------------------------------------------------------
// Équipes
// ---------------------------------------------------------------------------

/**
 * Une équipe est l'unité de facturation ET de consommation : elle porte son
 * propre abonnement Stripe, facturé au siège, et une cagnotte de crédits
 * commune où puisent ses membres.
 *
 * La cagnotte vit ici plutôt que d'être répartie sur les membres : un crédit
 * alloué nominativement à quelqu'un qui part en vacances est un crédit perdu
 * pour l'équipe. Le contrôle passe par un plafond mensuel facultatif par
 * membre (`teamMembers.monthlyCapCredits`), qui limite sans immobiliser.
 */
export const teams = pgTable(
  "teams",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    planId: uuid("plan_id").references(() => plans.id),
    stripeCustomerId: text("stripe_customer_id"),
    stripeSubscriptionId: text("stripe_subscription_id").unique(),
    // active | past_due | canceled | inactive — miroir de l'abonnement Stripe.
    status: text("status").notNull().default("inactive"),
    currentPeriodEnd: timestamp("current_period_end"),
    cancelAtPeriodEnd: boolean("cancel_at_period_end").notNull().default(false),
    /**
     * Sièges facturés. Tenu à jour depuis le nombre de membres : c'est la
     * quantité envoyée à Stripe, et la source de vérité reste la table
     * `team_members` (voir `syncTeamSeats`).
     */
    seats: integer("seats").notNull().default(1),
    creditBalance: numeric("credit_balance", { precision: 16, scale: 8 })
      .notNull()
      .default("0"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [index("teams_owner_idx").on(t.ownerId)],
);

/**
 * Candidature pour ouvrir une équipe. Une équipe ne se crée pas en libre
 * service : une entreprise postule, un administrateur décide.
 *
 * La candidature est conservée après décision — c'est la trace de qui a
 * ouvert quelle équipe et sur quel motif, ce qu'une simple suppression
 * effacerait.
 */
export const teamApplications = pgTable(
  "team_applications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    companyName: text("company_name").notNull(),
    /** Taille annoncée, libre : sert à dimensionner, pas à filtrer. */
    companySize: text("company_size"),
    /** Nombre de sièges souhaité : c'est ce qui sera facturé à l'ouverture. */
    requestedSeats: integer("requested_seats"),
    /** Interlocuteur, si différent du compte qui postule. */
    contactName: text("contact_name"),
    /** Site de l'entreprise : le moyen le plus rapide de vérifier qu'elle existe. */
    website: text("website"),
    /** Ce que l'entreprise compte faire — le motif de la décision. */
    useCase: text("use_case").notNull(),
    status: text("status").notNull().default("pending"), // pending | approved | rejected
    reviewedBy: text("reviewed_by").references(() => user.id, { onDelete: "set null" }),
    reviewedAt: timestamp("reviewed_at"),
    /** Motif du refus, montré au candidat : un « non » sans raison est ingérable. */
    reviewNote: text("review_note"),
    /** Équipe ouverte à l'acceptation, s'il y en a une. */
    teamId: uuid("team_id").references(() => teams.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [
    index("team_applications_status_idx").on(t.status, t.createdAt),
    // Une seule candidature en attente par personne : sans cela, un formulaire
    // renvoyé deux fois remplit la file d'attente de doublons.
    uniqueIndex("team_applications_pending_user_idx")
      .on(t.userId)
      .where(sql`${t.status} = 'pending'`),
  ],
);

/**
 * Appartenance et rôle. Le vocabulaire est celui de PinLLM (`Owner`, `Admin`,
 * `Member`, `Viewer`) pour qu'un rôle ne change pas de nom entre le site et
 * l'application.
 */
export const teamMembers = pgTable(
  "team_members",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    teamId: uuid("team_id")
      .notNull()
      .references(() => teams.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    role: text("role").notNull().default("member"), // owner | admin | member | viewer
    /** Plafond mensuel de consommation, en crédits. `null` = pas de plafond. */
    monthlyCapCredits: numeric("monthly_cap_credits", { precision: 16, scale: 8 }),
    /**
     * Sur quel fonds cette personne dépense en priorité : `team` (la cagnotte
     * commune) ou `personal` (son propre solde).
     *
     * L'autre fonds reste un repli quand le premier ne peut pas payer, de
     * sorte que le choix change qui paie d'habitude sans jamais bloquer
     * quelqu'un qui a de quoi payer autrement. `team` par défaut : c'est le
     * sens d'une offre d'équipe, le travail fait dans l'organisation est à sa
     * charge.
     */
    spendFrom: text("spend_from").notNull().default("team"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [
    // Une personne n'appartient qu'une fois à une équipe donnée.
    uniqueIndex("team_members_team_user_idx").on(t.teamId, t.userId),
    // Une personne n'appartient qu'à une seule équipe : la facturation et la
    // cagnotte deviendraient ambiguës autrement (quelle équipe débiter ?).
    uniqueIndex("team_members_user_idx").on(t.userId),
  ],
);

/**
 * Invitation par lien à usage unique. Le code n'est jamais stocké en clair —
 * même discipline que les clés API : la base seule ne doit pas permettre de
 * rejoindre une équipe.
 */
export const teamInvites = pgTable(
  "team_invites",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    teamId: uuid("team_id")
      .notNull()
      .references(() => teams.id, { onDelete: "cascade" }),
    codeHash: text("code_hash").notNull().unique(),
    codePrefix: text("code_prefix").notNull(),
    role: text("role").notNull().default("member"),
    createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
    expiresAt: timestamp("expires_at").notNull(),
    usedAt: timestamp("used_at"),
    usedBy: text("used_by").references(() => user.id, { onDelete: "set null" }),
    revokedAt: timestamp("revoked_at"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [index("team_invites_team_idx").on(t.teamId, t.createdAt)],
);

/**
 * Journal d'audit d'équipe (feature code `auditLogs`). Ne consigne que des
 * actions d'administration — jamais de contenu de conversation.
 */
export const teamAuditLogs = pgTable(
  "team_audit_logs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    teamId: uuid("team_id")
      .notNull()
      .references(() => teams.id, { onDelete: "cascade" }),
    actorId: text("actor_id").references(() => user.id, { onDelete: "set null" }),
    action: text("action").notNull(),
    /** Cible lisible (e-mail d'un membre, nom d'un plan), jamais un secret. */
    target: text("target"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [index("team_audit_team_idx").on(t.teamId, t.createdAt)],
);

// Ledger de crédits : chaque mouvement (grant, usage, ajustement) est tracé.
export const creditTransactions = pgTable(
  "credit_transactions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    /**
     * Renseigné quand le mouvement porte sur la cagnotte d'une équipe. Le
     * ledger reste unique : une écriture d'équipe garde son `userId`, ce qui
     * permet à la fois de débiter le solde commun et de savoir qui a
     * consommé — c'est ce qui rend le plafond mensuel par membre calculable
     * sans table d'usage parallèle.
     */
    teamId: uuid("team_id").references(() => teams.id, { onDelete: "cascade" }),
    // Positif = crédit, négatif = débit
    amount: numeric("amount", { precision: 16, scale: 8 }).notNull(),
    type: text("type").notNull(), // grant | usage | adjustment
    description: text("description"),
    // Référence externe (ex: id de facture Stripe) pour l'idempotence
    ref: text("ref").unique(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [
    index("credit_tx_user_idx").on(t.userId, t.createdAt),
    index("credit_tx_team_idx").on(t.teamId, t.createdAt),
    // Le plafond par membre se lit sur (équipe, membre, période).
    index("credit_tx_team_member_idx").on(t.teamId, t.userId, t.createdAt),
    // Comme pour `usage_records`, la purge de rétention filtre sur la seule
    // date : les index ci-dessus commencent tous par une autre colonne.
    index("credit_tx_created_at_idx").on(t.createdAt),
  ],
);

// ---------------------------------------------------------------------------
// Codes de réclamation de crédits (créés par un admin, réclamés une fois
// par utilisateur ; le crédit accordé passe par le même ledger que le reste)
// ---------------------------------------------------------------------------

export const creditClaimCodes = pgTable("credit_claim_codes", {
  id: uuid("id").primaryKey().defaultRandom(),
  // Code normalisé (majuscules, sans espaces) saisi par l'utilisateur
  code: text("code").notNull().unique(),
  credits: numeric("credits", { precision: 16, scale: 8 }).notNull(),
  // Nombre maximal de réclamations au total. Null = illimité.
  maxRedemptions: integer("max_redemptions"),
  redemptionCount: integer("redemption_count").notNull().default(0),
  expiresAt: timestamp("expires_at"),
  active: boolean("active").notNull().default(true),
  createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

// Une ligne par (code, utilisateur) : empêche un même utilisateur de
// réclamer deux fois le même code.
export const creditClaimRedemptions = pgTable(
  "credit_claim_redemptions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    codeId: uuid("code_id")
      .notNull()
      .references(() => creditClaimCodes.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("credit_claim_redemptions_code_user_idx").on(t.codeId, t.userId),
    index("credit_claim_redemptions_user_idx").on(t.userId),
  ],
);

// ---------------------------------------------------------------------------
// Fournisseurs personnalisés (au-delà d'OpenRouter)
// ---------------------------------------------------------------------------

// Un fournisseur additionnel, compatible API OpenAI (base URL + clé), pour
// exposer des modèles qu'OpenRouter n'a pas. Réservé à l'admin : les modèles
// qui en dépendent sont ensuite proposés à tous les utilisateurs comme
// n'importe quel modèle OpenRouter.
export const providers = pgTable("providers", {
  id: uuid("id").primaryKey().defaultRandom(),
  // Nom affiché dans l'admin uniquement (jamais exposé aux utilisateurs).
  name: text("name").notNull(),
  // Sans slash final, ex: "https://api.openai.com/v1".
  baseUrl: text("base_url").notNull(),
  // Chiffrée (AES-256-GCM, voir src/lib/crypto.ts) : jamais en clair en base,
  // jamais journalisée, jamais renvoyée au client après création.
  apiKeyEncrypted: text("api_key_encrypted").notNull(),
  enabled: boolean("enabled").notNull().default(true),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

// ---------------------------------------------------------------------------
// Modèles IA (catalogue synchronisé depuis OpenRouter, ou ajoutés à la main
// pour un fournisseur personnalisé)
// ---------------------------------------------------------------------------

export const models = pgTable("models", {
  // Id OpenRouter (ex: "openai/gpt-4o"), ou identifiant attendu par le
  // fournisseur personnalisé (ex: "gpt-4o") si providerId est renseigné.
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  // Nom public optionnel choisi par l'admin. `name` reste synchronisé OpenRouter.
  displayName: text("display_name"),
  // Alias public optionnel exposé/accepté par l'API (/api/v1/*) à la place de
  // `id`. Permet de "marque blanche" un modèle : les appelants externes
  // utilisent cet alias, jamais l'id réel (ex: "openai/gpt-4o") — tout le
  // reste du système (facturation, routage vers le fournisseur) continue
  // d'utiliser `id` en interne, inchangé. Null = pas d'alias, comportement
  // historique (id réel exposé tel quel).
  apiAlias: text("api_alias").unique(),
  // Classification libre, utilisée pour organiser le catalogue et le sélecteur de chat.
  category: text("category"),
  description: text("description"),
  contextLength: integer("context_length"),
  // Prix OpenRouter en USD par token (informatif ; la facturation réelle
  // utilise le coût exact retourné par OpenRouter). Toujours null pour un
  // modèle de fournisseur personnalisé : un tarif crédits explicite est
  // obligatoire dans ce cas (voir promptCreditPrice / completionCreditPrice).
  promptPrice: numeric("prompt_price", { precision: 20, scale: 12 }),
  completionPrice: numeric("completion_price", { precision: 20, scale: 12 }),
  // Tarifs custom en crédits par million de tokens. Null = coût OpenRouter + marge.
  promptCreditPrice: numeric("prompt_credit_price", { precision: 16, scale: 8 }),
  completionCreditPrice: numeric("completion_credit_price", {
    precision: 16,
    scale: 8,
  }),
  // Frais fixe par requête/chat pour ce modèle. Null = réglage global.
  chatBaseCredits: numeric("chat_base_credits", { precision: 16, scale: 8 }),
  enabled: boolean("enabled").notNull().default(false),
  freeTierAccess: boolean("free_tier_access").notNull().default(false),
  // Synchronisé depuis `architecture.input_modalities` d'OpenRouter (contient
  // "image" pour les modèles vision). Détermine si le bouton de pièce jointe
  // est proposé pour ce modèle dans le chat — jamais deviné, uniquement basé
  // sur cette donnée vérifiée. Pour un modèle de fournisseur personnalisé,
  // réglé à la main par l'admin (aucune donnée de capacité à synchroniser).
  supportsImages: boolean("supports_images").notNull().default(false),
  // Synchronisé depuis `supported_parameters` d'OpenRouter (contient "tools"
  // pour les modèles supportant le function calling). Même principe que
  // supportsImages : jamais deviné, uniquement basé sur cette donnée
  // vérifiée. Pour un modèle de fournisseur personnalisé, réglé à la main
  // par l'admin (aucune donnée de capacité à synchroniser).
  supportsTools: boolean("supports_tools").notNull().default(false),
  // Les métadonnées de raisonnement sont exposées au client PinLLM quand le
  // catalogue amont les annonce explicitement. Elles ne sont jamais déduites
  // du nom marketing du modèle.
  supportsReasoning: boolean("supports_reasoning").notNull().default(false),
  // Null = routé vers OpenRouter (comportement historique, inchangé).
  // Renseigné = routé vers ce fournisseur personnalisé à la place.
  providerId: uuid("provider_id").references(() => providers.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

// ---------------------------------------------------------------------------
// Clés API (API compatible OpenAI)
// ---------------------------------------------------------------------------

export const apiKeys = pgTable(
  "api_keys",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    format: text("format").notNull().default("openai"), // openai | anthropic
    keyHash: text("key_hash").notNull().unique(),
    keyPrefix: text("key_prefix").notNull(),
    lastUsedAt: timestamp("last_used_at"),
    revokedAt: timestamp("revoked_at"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [index("api_keys_user_idx").on(t.userId)],
);

// ---------------------------------------------------------------------------
// Contrat de droits PinLLM
// ---------------------------------------------------------------------------

/**
 * Une règle commerciale explicite, versionnée, pour un plan TokRouter.
 * Aucun plan de consommation ne devient une licence PinLLM par défaut :
 * l'absence de règle active retourne un entitlement `inactive`.
 */
export const pinllmPlanEntitlements = pgTable(
  "pinllm_plan_entitlements",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    planId: uuid("plan_id")
      .notNull()
      .references(() => plans.id, { onDelete: "cascade" }),
    edition: text("edition").notNull(), // free | pro | team
    featureCodes: text("feature_codes").array().notNull().default([]),
    version: integer("version").notNull(),
    active: boolean("active").notNull().default(true),
    createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("pinllm_plan_entitlements_plan_version_idx").on(t.planId, t.version),
    uniqueIndex("pinllm_plan_entitlements_one_active_idx")
      .on(t.planId)
      .where(sql`${t.active} = true`),
  ],
);

/** Journal minimal d'émission. Les identifiants sont déjà opaques et signés. */
export const pinllmEntitlementAuditLogs = pgTable(
  "pinllm_entitlement_audit_logs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    subjectId: text("subject_id").notNull(),
    keyId: text("key_id").notNull(),
    status: text("status").notNull(),
    edition: text("edition").notNull(),
    mappingVersion: integer("mapping_version"),
    issuedAt: timestamp("issued_at").notNull(),
    expiresAt: timestamp("expires_at").notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [
    index("pinllm_entitlement_audit_subject_idx").on(t.subjectId, t.createdAt),
    index("pinllm_entitlement_audit_key_idx").on(t.keyId, t.createdAt),
  ],
);

/**
 * Version publiée du client desktop PinLLM, disponible pour l'auto-update.
 * Un upload désactive la version précédente pour la même plateforme —
 * jamais d'écrasement silencieux, l'historique reste consultable.
 */
export const pinllmReleases = pgTable(
  "pinllm_releases",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    platform: text("platform").notNull(), // ex: "windows-x86_64"
    version: text("version").notNull(), // semver, ex: "0.2.0"
    notes: text("notes").notNull().default(""),
    fileName: text("file_name").notNull(),
    storageKey: text("storage_key").notNull(), // chemin relatif sous PINLLM_RELEASES_DIR
    fileSize: integer("file_size").notNull(),
    signature: text("signature").notNull(), // contenu du .sig généré par `tauri signer sign`
    active: boolean("active").notNull().default(true),
    createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [
    index("pinllm_releases_platform_idx").on(t.platform, t.createdAt),
    uniqueIndex("pinllm_releases_platform_active_idx")
      .on(t.platform)
      .where(sql`${t.active} = true`),
  ],
);

// ---------------------------------------------------------------------------
// Conversations (interface de chat)
// ---------------------------------------------------------------------------

export const conversations = pgTable(
  "conversations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    title: text("title").notNull().default("Nouvelle conversation"),
    model: text("model").notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [index("conversations_user_idx").on(t.userId, t.updatedAt)],
);

export const messages = pgTable(
  "messages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    conversationId: uuid("conversation_id")
      .notNull()
      .references(() => conversations.id, { onDelete: "cascade" }),
    role: text("role").notNull(), // user | assistant | system
    content: text("content").notNull(),
    model: text("model"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [index("messages_conversation_idx").on(t.conversationId, t.createdAt)],
);

export const messageAttachments = pgTable(
  "message_attachments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    messageId: uuid("message_id")
      .notNull()
      .references(() => messages.id, { onDelete: "cascade" }),
    filename: text("filename").notNull(),
    mimeType: text("mime_type").notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    extractedText: text("extracted_text").notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [index("message_attachments_message_idx").on(t.messageId)],
);

// ---------------------------------------------------------------------------
// Usage (chaque appel facturé, web ou API)
// ---------------------------------------------------------------------------

export const usageRecords = pgTable(
  "usage_records",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    // Équipe qui a **payé** cette requête, `null` si elle a été payée par le
    // solde personnel. C'est ce qui rend la consommation d'équipe mesurable :
    // recouper par « membres de l'équipe » comptait aussi ce que ces mêmes
    // personnes consomment sur leur compte perso, et faisait passer l'activité
    // de la plateforme pour celle de l'équipe.
    teamId: uuid("team_id").references(() => teams.id, { onDelete: "set null" }),
    modelId: text("model_id").notNull(),
    apiKeyId: uuid("api_key_id").references(() => apiKeys.id, {
      onDelete: "set null",
    }),
    source: text("source").notNull(), // web | api
    promptTokens: integer("prompt_tokens").notNull().default(0),
    completionTokens: integer("completion_tokens").notNull().default(0),
    // Coût brut OpenRouter en USD
    costUsd: numeric("cost_usd", { precision: 16, scale: 10 }).notNull(),
    // Crédits débités (coût × (1 + marge))
    creditsCharged: numeric("credits_charged", { precision: 16, scale: 8 }).notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [
    index("usage_user_idx").on(t.userId, t.createdAt),
    index("usage_model_idx").on(t.modelId, t.createdAt),
    index("usage_team_idx").on(t.teamId, t.createdAt),
    // Clé étrangère non indexée : Postgres n'en crée pas d'office. À chaque
    // `DELETE FROM api_keys …` — révocation, suppression de compte, et surtout
    // `verifyApiKey` qui purge les clés d'un compte non payant sur un chemin
    // chaud — la contrainte `on delete set null` doit retrouver les lignes
    // concernées, donc parcourir intégralement la plus grosse table du schéma.
    index("usage_api_key_idx").on(t.apiKeyId),
    // La purge de rétention filtre sur `created_at` **seul**
    // (`maintenance.ts`) : aucun des index ci-dessus ne s'applique, leur
    // première colonne étant l'utilisateur, le modèle ou l'équipe.
    index("usage_created_at_idx").on(t.createdAt),
  ],
);

// ---------------------------------------------------------------------------
// Paramètres globaux (clé/valeur)
// ---------------------------------------------------------------------------

export const settings = pgTable("settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
});

// ---------------------------------------------------------------------------
// Documentation publique, éditable depuis l'administration
// ---------------------------------------------------------------------------

export const documentationPages = pgTable(
  "documentation_pages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    locale: text("locale").notNull().default("fr"),
    slug: text("slug").notNull(),
    title: text("title").notNull(),
    summary: text("summary").notNull().default(""),
    content: text("content").notNull(),
    published: boolean("published").notNull().default(false),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [
    index("documentation_pages_locale_sort_idx").on(t.locale, t.sortOrder),
    index("documentation_pages_locale_slug_idx").on(t.locale, t.slug),
  ],
);

// ---------------------------------------------------------------------------
// Rate limiting (fenêtres fixes d'une minute, compteur partagé en base pour
// fonctionner correctement en cluster PM2 multi-process)
// ---------------------------------------------------------------------------

export const rateLimitCounters = pgTable(
  "rate_limit_counters",
  {
    // Ex: "apikey:<uuid>"
    key: text("key").notNull(),
    windowStart: timestamp("window_start").notNull(),
    count: integer("count").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.key, t.windowStart] })],
);

// ---------------------------------------------------------------------------
// Contenus éditoriaux publics gérés depuis l'administration
//
// Le changelog et le registre des sous-traitants étaient des constantes
// TypeScript : publier une entrée ou lever un « TO_CONFIRM » demandait un
// commit et un redéploiement. Le contenu vit désormais en base et
// l'administration en est le seul point de gestion.
// ---------------------------------------------------------------------------

export const changelogEntries = pgTable(
  "changelog_entries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    // Date de la publication, au format ISO (YYYY-MM-DD).
    entryDate: text("entry_date").notNull(),
    // feature | fix | breaking
    type: text("type").notNull(),
    titleFr: text("title_fr").notNull(),
    titleEn: text("title_en").notNull(),
    descriptionFr: text("description_fr").notNull(),
    descriptionEn: text("description_en").notNull(),
    // Une entrée non publiée reste visible en administration uniquement :
    // permet de préparer une annonce avant la mise en production.
    published: boolean("published").notNull().default(true),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [index("changelog_entries_date_idx").on(t.entryDate)],
);

export const subprocessors = pgTable(
  "subprocessors",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    // payment | ai-inference | hosting | email
    category: text("category").notNull(),
    roleFr: text("role_fr").notNull(),
    roleEn: text("role_en").notNull(),
    dataSharedFr: text("data_shared_fr").notNull(),
    dataSharedEn: text("data_shared_en").notNull(),
    // Vides tant que l'information n'est pas confirmée : la page publique
    // affiche alors « non communiqué » plutôt qu'une affirmation inventée.
    region: text("region").notNull().default(""),
    retentionPolicy: text("retention_policy").notNull().default(""),
    policyUrl: text("policy_url"),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [index("subprocessors_sort_idx").on(t.sortOrder)],
);
