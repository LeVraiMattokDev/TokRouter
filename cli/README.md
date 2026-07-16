# TokCode

Agent de code en ligne de commande de l'écosystème **TokRouter** — n'importe quel
modèle (via l'API TokRouter/OpenRouter), un seul système de crédits. Réécrit sur
l'**architecture d'[opencode](https://opencode.ai)** : un cœur d'agent *headless*
exposé par un serveur HTTP+SSE, un modèle de message en *parts* typées, et un bus
d'événements qui découple totalement le moteur de l'interface.

## Architecture

```
        ┌──────────── cœur (headless, sans I/O terminal) ────────────┐
Bus ◄───┤ Session · Message/Parts · Prompt-loop · Tools · Permission ├───► Bus
        └────────────────────────────────────────────────────────────┘
             ▲ in-process                         ▲ HTTP + SSE
        ┌────┴─────┐                        ┌─────┴──────────┐
        │ TUI Ink  │  (client du bus)       │  tokcode serve │  (clients distants, site Next.js)
        └──────────┘                        └────────────────┘
```

- **Cœur** (`src/session`, `src/provider`, `src/permission`, `src/agent`) : ne
  connaît aucune interface. Il publie des événements sur le **bus** (`src/bus`).
- Un **message** n'est pas un texte plat mais une liste de *parts* typées :
  `text`, `reasoning`, `tool` (machine à états pending→running→completed/error),
  `step-start`, `step-finish` (tokens + coût). Voir `src/session/types.ts`.
- Le **TUI** (`src/cli/tui`) et le mode **`run`** consomment le bus in-process ;
  **`serve`** relaie les mêmes événements en SSE pour des clients réseau.

## Commandes

| Commande                         | Rôle                                                            |
| -------------------------------- | --------------------------------------------------------------- |
| `tokcode`                        | REPL interactif (TUI Ink)                                       |
| `tokcode run "<message>"`        | Non-interactif : streame la réponse puis quitte (`--yes`, `-a`) |
| `tokcode serve [-p 4096]`        | Démarre le cœur comme service HTTP+SSE                          |
| `tokcode auth`                   | Enregistre la clé API TokRouter (`sk-tok-…`)                    |
| `tokcode models`                 | Liste les modèles (prix, contexte, capacités)                   |

Options communes : `-m, --model <id>`, `-a, --agent <build|plan|…>`.

Dans le TUI : **Tab** bascule entre les agents `build` et `plan`, `/model [id]`
ouvre le sélecteur de modèle, `/agent <nom>` change d'agent, `/help` liste tout.

## API du serveur (`tokcode serve`)

Miroir d'opencode. `GET /event` (flux SSE d'événements) est le cœur ; le reste
pilote les sessions.

| Méthode & route                          | Rôle                                    |
| ---------------------------------------- | --------------------------------------- |
| `GET /event`                             | Flux SSE de tous les événements du bus  |
| `POST /session` · `GET /session`         | Créer / lister les sessions             |
| `GET /session/:id/message`               | Messages (avec parts)                   |
| `POST /session/:id/message`              | Envoyer un prompt `{text, agent?, model?}` |
| `POST /session/:id/abort`                | Interrompre le tour en cours            |
| `POST /session/:id/permission/:pid`      | Répondre `{response: once\|always\|reject}` |
| `GET /agent` · `GET /model` · `GET /config` | Métadonnées                          |

## Agents & modes

- **`build`** : tous les outils ; les mutations (Write/Edit/Bash) demandent l'autorisation.
- **`plan`** : lecture seule — les outils mutants ne sont même pas exposés au modèle.
- **Sous-agents** : déclarés en markdown, invoqués via l'outil `Task` (session enfant isolée).

Déclarer un agent : `.tokcode/agent/<nom>.md`

```markdown
---
description: Relecteur exigeant
mode: subagent
readonly: true
model: anthropic/claude-sonnet-4.5
permission:
  bash: deny
---
Tu es un relecteur de code rigoureux. Signale les bugs, pas le style.
```

## Configuration

`tokcode.json` (projet ou `~/.config/tokcode/tokcode.json`) — réglages de
comportement, **jamais de secret** (la clé API vit dans `~/.tokcode/config.json`) :

```json
{
  "model": "anthropic/claude-sonnet-4.5",
  "permission": { "edit": "ask", "bash": "ask" },
  "agent": { "build": { "permission": { "bash": "allow" } } },
  "instructions": ["AGENTS.md", "docs/conventions.md"]
}
```

**AGENTS.md** (à la racine du projet) est automatiquement injecté dans le prompt
système — les règles du dépôt sont ainsi respectées par l'agent.

## Outils intégrés

`Bash`, `Read`, `Write`, `Edit`, `Glob`, `Grep`, `List`, `WebFetch`,
`TodoWrite`/`TodoRead`, `Task` (sous-agents), `Skill` (si des skills sont
déclarés). Des serveurs **MCP** (`.mcp.json`) ajoutent leurs outils au registre.

## Écosystème TokRouter

- **Coût & crédits** : chaque tour lit l'`usage` renvoyé par l'API (tokens + coût
  USD amont) → affiché en direct dans la barre de statut et par session.
- **Catalogue** : `/model` et `tokcode models` piochent dans les modèles activés
  côté TokRouter (prix en crédits, contexte, support outils/images).

## Développement

```bash
npm install
npm run dev        # tsx src/index.ts
npm run typecheck  # tsc --noEmit
npm run lint       # eslint
npm run test       # vitest (sans réseau : faux client SSE)
npm run build      # tsup → dist/index.js
```
