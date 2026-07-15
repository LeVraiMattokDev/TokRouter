# Points juridiques nécessitant une validation humaine

Ce fichier liste les incohérences ou zones d'ombre trouvées dans les pages
légales existantes qui nécessitent une décision humaine (avocat, comptable,
ou décision produit de l'administrateur) plutôt qu'une correction de code.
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

## 4. Durées de conservation annoncées vs réalité technique

- **Clause** : `legal/privacy`, section 4 (« Durée de conservation ») annonce
  12 mois pour les conversations/logs API, 10 ans pour la facturation, 6 mois
  pour les logs techniques.
- **Problème** : aucun job de purge automatique de `messages`,
  `usageRecords` ou `session` n'existe dans le code actuel. Les données sont
  conservées indéfiniment tant qu'aucune purge n'est implémentée.
- **Décision nécessaire** : soit implémenter une purge automatique
  correspondant aux durées annoncées, soit ajuster le texte pour refléter la
  pratique réelle actuelle.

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
- **Décision nécessaire** : l'administrateur doit renseigner le nom réel de
  l'hébergeur et sa politique de rétention dans `src/lib/subprocessors.ts`
  avant que `/providers` puisse afficher une information complète en
  production (actuellement affiché comme « non communiqué publiquement »).

## 7. Cadence de synchronisation du catalogue de modèles

- **Constat** (pas une clause légale, mais lié à la promesse de prix à jour) :
  `syncModelsAction` (`src/lib/actions.ts`) n'est déclenché que manuellement
  par un admin depuis Admin → Modèles. Si un changement de prix fournisseur
  doit se répercuter plus vite pour rester conforme aux CGV (section 7,
  « Modification des prix »), envisager une synchronisation planifiée.
