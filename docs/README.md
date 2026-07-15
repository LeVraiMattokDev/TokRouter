# Documentation TokRouter

Ces fichiers Markdown sont la source de vérité de la documentation publique : le
site les lit directement. Les modifications faites dans **Administration →
Documentation** réécrivent ces mêmes fichiers.

## Français (`locale: "fr"`)

- [Bien démarrer](./demarrer.md)
- [Utiliser le chat](./utiliser-le-chat.md)
- [Choisir un modèle](./choisir-un-modele.md)
- [Connecter l'API](./connecter-api.md)
- [Clés API et sécurité](./cles-api-et-securite.md)
- [Crédits et facturation](./credits-et-facturation.md)
- [Gestion des erreurs](./gestion-des-erreurs.md)
- [Dépannage](./depannage.md)

## English (`locale: "en"`)

- [Getting started](./getting-started.md)
- [Using the chat](./using-the-chat.md)
- [Choosing a model](./choosing-a-model.md)
- [Connect the API](./connect-the-api.md)
- [API keys and security](./api-keys-and-security.md)
- [Credits and billing](./credits-and-billing.md)
- [Error handling](./error-handling.md)
- [Troubleshooting](./troubleshooting.md)

Chaque paire FR/EN a le même `order` en frontmatter, pour rester alignée sur
`/docs` et `/en/docs`. Si vous ajoutez une page dans une langue, dupliquez-la
dans l'autre avec un slug distinct (le slug = nom de fichier) pour éviter que
`/en/docs` retombe silencieusement sur la version française.

Les exemples utilisent l'URL de production `https://tokrouter.mattok.ch`. Si
vous exploitez votre propre instance, remplacez-la par votre domaine.
