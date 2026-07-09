# Design

Néobrutalisme clair multicolore. Bordures noires épaisses, ombres dures
décalées, aplats saturés. Tout le vocabulaire visuel vit dans
`src/app/globals.css`.

## Couleurs (OKLCH)

| Token     | Valeur                  | Rôle                                    |
| --------- | ----------------------- | --------------------------------------- |
| `--paper` | `oklch(0.962 0.006 255)`| Fond de page                            |
| `--card`  | `oklch(1 0 0)`          | Surfaces (cartes, sidebar, header)      |
| `--ink`   | `oklch(0.145 0 0)`      | Texte, bordures, ombres                 |
| `--muted-ink` | `oklch(0.42 0.01 255)` | Texte secondaire (≥ 4.5:1 sur card) |
| `--yellow`| `oklch(0.87 0.167 95)`  | **Crédits / facturation**, CTA landing  |
| `--blue`  | `oklch(0.7 0.13 255)`   | **Chat / actions primaires**            |
| `--pink`  | `oklch(0.76 0.16 355)`  | **API / erreurs douces / stop**         |
| `--green` | `oklch(0.85 0.19 145)`  | **Admin / états actifs / succès**       |
| `--red`   | `oklch(0.52 0.19 27)`   | Texte d'erreur                          |

La couleur est **structurelle** : une zone = une fonction. Ne pas décorer.

## Composants (classes CSS)

- `.nb-card` — carte : bordure 2px ink, radius 6px, ombre `5px 5px 0 ink`.
- `.nb-flat` — même bordure, sans ombre (bulles, encarts).
- `.nb-btn` / `.nb-btn-lg` — bouton : ombre `3px 3px 0`, hover soulève
  (`translate(-1px,-1px)`), active enfonce (`translate(3px,3px)`, ombre 0).
- `.nb-input` — champ : bordure 2px, focus = ombre dure (pas d'outline flou).
- `.nb-tag` — étiquette bordée (solde, statuts, crédits).
- `.nb-check` — case carrée, coche `✕` sur fond vert.

Boutons colorés : ajouter `bg-blue` / `bg-yellow` / `bg-pink` / `bg-green`
sur la classe `.nb-btn`. Texte toujours ink (noir) sur les aplats.

## Typographie

Geist (UI + titres) et Geist Mono (code, clés, montants). Hiérarchie par le
poids : `font-black` pour les titres, `font-bold` pour les labels (souvent
`uppercase text-xs`), `font-medium` pour le corps. Pas de gris clair pour le
texte : `text-muted` minimum.

## Motion

140 ms `cubic-bezier(0.22,1,0.36,1)` sur transform/box-shadow des boutons
uniquement. `prefers-reduced-motion` : transitions coupées, états figés.

## Markdown chat (`.prose-chat`)

Blocs de code : fond ink, texte clair. Tableaux : en-têtes jaunes bordés.
Liens : soulignés 2px, hover fond jaune. Citations : encart bordé sur paper.
