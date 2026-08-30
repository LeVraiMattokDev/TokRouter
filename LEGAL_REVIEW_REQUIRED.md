# Points juridiques nécessitant une validation humaine

Ce fichier liste les incohérences ou zones d'ombre trouvées dans les pages
légales existantes qui nécessitent une décision humaine (avocat, comptable,
ou décision produit de l'administrateur) plutôt qu'une correction de code.

Les points 4 et 7 étaient des écarts entre ce que le site annonçait et ce que
le code faisait : ils sont désormais corrigés côté technique et ne demandent
plus qu'une validation de fond.

Aucune de ces clauses n'a été réécrite en profondeur : seules les erreurs
factuelles évidentes (adresse email invalide) ont été corrigées directement.

## 1. Adresse DPO dédiée

- **Clause** : `src/app/[locale]/legal/privacy/page.tsx`, section « Vos droits ».
- **Problème** : le texte pointait vers `dpo@tokrouter.com`, un domaine qui
  n'existe pas. Corrigé vers `contact@mattok.ch` (l'adresse déjà utilisée
  ailleurs sur le site) en attendant une décision.
- **Décision nécessaire** : le RGPD (art. 37) n'impose une adresse DPO dédiée
  que pour certains traitements à grande échelle ou données sensibles.
  Décider si une adresse séparée (ex : `dpo@mattok.ch`) doit être créée.

## 2. TVA et numéro fiscal

- **Clause** : `src/app/[locale]/legal/sale/page.tsx`, section 1 (« Offres et
  tarifs »), qui affirme des prix « toutes taxes comprises (TTC) ».
- **Problème** : aucun numéro de TVA n'est affiché sur le site. PinStudio
  facture en euros, société basée en Suisse — le traitement TVA pour des
  clients UE/hors UE dépend du régime fiscal réel de l'entreprise.
- **Décision nécessaire** : confirmer avec un comptable si la TVA
  s'applique réellement, l'afficher explicitement, ou reformuler le mention
  « TTC ».

## 3. Références CNIL / RGPD vs droit suisse

- **Clause** : `legal/privacy` cite le RGPD et la CNIL (France) ; `legal/terms`
  et `legal/sale` désignent le droit suisse et les tribunaux suisses comme
  seuls compétents.
- **Problème** : ce n'est pas nécessairement incohérent (le RGPD peut
  s'appliquer de façon extraterritoriale à une entreprise suisse qui cible des
  résidents UE), mais la cohérence n'a pas été confirmée avec un conseil
  juridique.
- **Décision nécessaire** : faire valider par un juriste que le choix du
  droit suisse pour les CGU/CGV et la référence au RGPD/CNIL pour la vie
  privée sont bien compatibles pour la clientèle réellement visée.

## 4. Durées de conservation — RÉSOLU (technique)

- **État** : la purge existe (`src/lib/maintenance.ts`), déclenchée par
  `/api/cron/maintenance` et pilotée depuis Admin → Maintenance. Les comptes
  supprimés sont anonymisés après les 14 jours de restauration, ce qui
  n'arrivait jamais auparavant.
- **La politique de confidentialité lit les mêmes réglages que la purge** :
  une durée annoncée ne peut plus diverger de la durée appliquée.
- **Reste à faire côté exploitation** : configurer `CRON_SECRET` et le
  planificateur quotidien. Sans lui, la purge n'est jamais exécutée et le
  problème d'origine revient à l'identique — voir DEPLOYMENT.md, « Travaux
  planifiés ».
- **Décision encore nécessaire** : faire valider les durées retenues (12 mois
  conversations et usage, 6 mois journaux techniques, 10 ans comptabilité) par
  un conseil, et vérifier que la conservation de la ligne `user` anonymisée
  (nécessaire au grand livre comptable) est jugée suffisante au titre du droit
  à l'effacement.

## 5. Politique d'entraînement IA des fournisseurs

- **Clause** : FAQ de la landing page (« Les fournisseurs utilisent-ils les
  données pour l'entraînement ? »).
- **Problème** : la réponse actuelle renvoie honnêtement vers la politique du
  fournisseur du modèle choisi, faute de garantie vérifiable dans le code.
- **Décision nécessaire** : si l'équipe négocie ou confirme une politique
  précise avec OpenRouter/les fournisseurs de modèles, remplacer cette
  réponse générique par une affirmation vérifiée.

## 6. Fournisseur d'hébergement

- **Clause** : `legal/privacy` affirme un hébergement « situé dans l'Union
  européenne » ; la nouvelle page `/providers` (`src/lib/subprocessors.ts`)
  marque le nom de l'hébergeur comme `TO_CONFIRM`.
- **Décision nécessaire** : renseigner le nom réel de l'hébergeur, sa région
  et sa politique de rétention depuis **Admin → Sous-traitants** — le registre
  n'est plus un fichier TypeScript, il ne demande donc plus de redéploiement.
  Un champ laissé vide continue de s'afficher « non communiqué » plutôt que de
  produire une affirmation invérifiable.

## 7. Cadence de synchronisation du catalogue — RÉSOLU (technique)

- **État** : la synchronisation fait partie des travaux quotidiens de
  `/api/cron/maintenance`. Le tarif affiché sur /models suit donc le
  fournisseur sans intervention manuelle, comme le suppose la section 7 des
  CGV.
- **Reste à faire côté exploitation** : le planificateur doit être configuré
  (`CRON_SECRET`), sinon la synchronisation reste manuelle comme avant.
