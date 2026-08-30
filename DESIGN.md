# Design

Système « sobre et dense », partagé avec PinLLM. Thème clair, monochrome plus
un seul accent ambre. Tout le vocabulaire visuel vit dans
`src/app/globals.css`, dans **un seul** bloc `:root` et **une seule**
définition par classe.

## Les trois règles

1. **La couleur n'identifie pas une zone.** Le codage historique (jaune =
   crédits, bleu = chat, rose = API, vert = admin) a été retiré : il ne
   s'apprenait jamais vraiment et contraignait chaque nouvel écran. Une zone se
   reconnaît à son titre et à sa position.
2. **L'accent ne décore jamais.** Il porte l'action principale, l'élément actif
   et la valeur monétaire. Deux accents dans un même écran, c'est un de trop.
3. **Une bordure, jamais une ombre.** 1 px partout. L'ombre est réservée à ce
   qui flotte réellement au-dessus de la page (menus, popovers) et à l'anneau
   de focus.

La hiérarchie vient du **poids typographique** et du **regroupement spatial**,
pas de la couleur ni de l'épaisseur de trait.

## Tokens

| Token             | Valeur    | Rôle                                    |
| ----------------- | --------- | --------------------------------------- |
| `--bg`            | `#fbfaf9` | Fond de page                            |
| `--surface`       | `#ffffff` | Cartes, barres, surfaces élevées        |
| `--inset`         | `#f5f4f2` | Champs, en-têtes de tableau, creux      |
| `--border`        | `#e5e3df` | Filets, séparateurs                     |
| `--border-strong` | `#d0cdc7` | Contour des contrôles interactifs       |
| `--text`          | `#1b1a18` | Texte courant                           |
| `--text-2`        | `#6a675f` | Texte secondaire                        |
| `--text-3`        | `#94918a` | Étiquettes, texte tertiaire             |
| `--accent`        | `#8f6a1f` | **Action principale, valeur, actif**    |
| `--accent-hover`  | `#75561a` | Survol de l'accent                      |
| `--accent-wash`   | `#f5efe0` | Voile d'accent (survol, anneau de focus)|
| `--accent-ink`    | `#ffffff` | Encre posée sur un aplat accent         |
| `--success`       | `#2f7d52` | État de succès **réel**                 |
| `--danger`        | `#b4342a` | Erreur, suppression                     |

L'ambre est volontairement foncé pour tenir le contraste AA sur fond clair :
son encre est donc **blanche**, à l'inverse du thème sombre de PinLLM.

Les surfaces de code (`--code-bg`, `--code-text`, …) restent volontairement
sombres : c'est la seule inversion assumée du thème. Un bloc de code se lit
comme un objet distinct de la page, et c'est la convention de tous les outils
de développement.

### Alias historiques

`--paper`, `--card`, `--ink`, `--muted-ink`, `--line`, `--soft-blue`,
`--yellow`, `--blue`, `--green`, `--pink`, `--on-accent` sont conservés et
pointent sur les tokens ci-dessus. Ils sont employés par ~3 000 lignes de
règles : les remapper évitait une réécriture de masse sans valeur.
**Écrire tout CSS neuf avec les noms canoniques**, ne pas ajouter d'alias.

## Métriques

- **Rayons** : 4 px champs, 6 px boutons, 8 px cartes.
- **Hauteurs de contrôle** : 24 dense, 28 défaut, 32 confort
  (`--control-sm/md/lg`).
- **Espacement** : 4 · 8 · 12 · 16 · 24 · 32.
- **Typographie** : Geist (interface) et Geist Mono (identifiants de modèle,
  tokens, montants, versions — tout ce qui s'aligne ou se compare). Tailles
  11 / 12 / 13 / 18 / 24. Poids **400, 500, 600 uniquement**.

## Composants (classes CSS)

Le préfixe `nb-` est un **héritage de nom** : il vient du vocabulaire
néobrutaliste d'origine et n'a plus de rapport avec le style. Ces classes ont
plus de 400 usages ; les renommer serait du bruit sans bénéfice. Les noms ne
décrivent plus qu'un rôle.

- `.nb-card` / `.nb-flat` — surface : 1 px `--border`, rayon 8, sans ombre.
- `.nb-btn` / `.nb-btn-lg` — bouton neutre. Ajouter `bg-blue`, `bg-green` ou
  `bg-yellow` pour l'**action principale** (aplat accent, encre blanche), ou
  `bg-pink` / `bg-red` pour une action **destructive** (contour, jamais un
  aplat : une suppression ne doit pas peser plus lourd que ce qu'elle annule).
- `.nb-input` — champ : 1 px, rayon 4, focus = bordure accent + anneau
  `--accent-wash`.
- `.nb-tag` / `.status-pill` — étiquette neutre. `bg-green` et `bg-pink` y
  gardent leur sens **parce qu'ils y désignent un état réel**, pas une zone.
- `.nb-check` — case à cocher, coche blanche sur accent.

Un seul bouton accentué par écran. Là où deux actions se côtoyaient
(`models-manager`, `documentation-manager`), la secondaire a été explicitement
neutralisée dans le composant.

## Motion

140 ms `cubic-bezier(0.22, 1, 0.36, 1)` sur `background-color` et
`border-color` des contrôles. Pas de translation au survol.
`prefers-reduced-motion` : transitions coupées.

## `!important`

Le fichier en contient **dix**, tous groupés, tous commentés : ils neutralisent
des utilitaires Tailwind (`min-h-screen`, `flex-1`) posés par la mise en page
globale, que le chat doit annuler pour verrouiller son viewport. Ne pas en
ajouter ailleurs.
