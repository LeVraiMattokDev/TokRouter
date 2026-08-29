---
title: "Utiliser le chat, les images et les fichiers"
summary: "Un guide pas à pas pour discuter, joindre un document, créer une image, prévisualiser du code et exporter une réponse."
locale: "fr"
published: true
order: 2
---

# Utiliser le chat, les images et les fichiers

Vous n'avez pas besoin de connaître l'intelligence artificielle pour commencer. Pensez au chat comme à un collègue à qui vous pouvez donner une consigne et des documents.

## Votre première demande en trois étapes

1. Choisissez un modèle dans le menu sous la zone de saisie. En cas de doute, gardez le modèle proposé.
2. Décrivez le résultat voulu avec vos propres mots.
3. Cliquez sur **Envoyer**. Vous pouvez préciser ou corriger le résultat avec un nouveau message.

Exemple :

```text
Explique ce contrat avec des mots simples.
Donne-moi ensuite les trois points auxquels je dois faire attention.
```

Une bonne demande indique le résultat attendu, le contexte utile et les contraintes importantes. Il n'est pas nécessaire d'utiliser un vocabulaire technique.

## Ajouter des fichiers

Cliquez sur le bouton trombone ou déposez directement les fichiers dans la zone de message. Vous pouvez joindre jusqu'à 8 fichiers, avec une limite de 20 Mo par fichier et 40 Mo au total.

TokRouter sait notamment lire :

- les images PNG, JPEG, WEBP, GIF, AVIF et BMP avec un modèle compatible vision ;
- les PDF, y compris les premières pages d'un scan avec un modèle vision ;
- les documents DOCX, présentations PPTX et feuilles XLSX ;
- les formats OpenDocument ODT, ODS et ODP ;
- le code source, Markdown, CSV, JSON, XML, YAML, SQL, HTML, CSS et de nombreux formats texte ;
- les archives ZIP, dont TokRouter liste le contenu et lit une sélection de fichiers texte.

Les anciens formats binaires comme DOC, XLS ou PPT ne peuvent pas toujours être lus correctement. Convertissez-les en DOCX, XLSX, PPTX ou PDF pour un meilleur résultat. Pour un format inconnu, TokRouter conserve le nom, le type et la taille du fichier et vous indique honnêtement que son contenu n'a pas été extrait.

## Envoyer une image

Choisissez un modèle qui accepte les images, puis joignez votre image. Vous pouvez demander par exemple :

```text
Décris cette capture d'écran comme si je découvrais cette application.
Indique ensuite où cliquer pour modifier mon profil.
```

Si le modèle choisi ne prend pas les images en charge, TokRouter garde vos autres documents et vous invite à changer de modèle pour l'image.

## Créer une image

Sous le sélecteur de modèle, activez **Créer une image**, puis décrivez le visuel souhaité. Cet outil est disponible avec les modèles routés par OpenRouter.

```text
Crée une illustration carrée d'un petit robot suisse dans un atelier lumineux.
Style : affiche sérigraphiée, bleu et rouge, sans texte.
```

L'image apparaît directement dans la réponse. Le bouton sous l'image permet de l'ouvrir en taille réelle.

## Utiliser et prévisualiser du code

Le code produit par le modèle apparaît dans un bloc avec son langage et trois actions :

- **Aperçu** pour HTML, CSS, JavaScript et SVG ;
- **Copier** pour placer le code dans le presse-papiers ;
- **Télécharger** pour créer le fichier avec la bonne extension.

La preview est isolée du reste de TokRouter et n'a pas accès au réseau. Elle convient pour vérifier rapidement une page HTML, un style ou un petit script. Elle ne remplace pas un environnement complet pour une grande application.

Pour obtenir un nom précis, demandez au modèle de commencer le bloc par `// filename: app.js` ou `<!-- filename: index.html -->`.

## Créer un PDF, un document Word ou un autre fichier

Sous chaque réponse, ouvrez **Exporter**. Vous pouvez télécharger la réponse en PDF, DOCX, Markdown, texte ou HTML.

Pour un fichier de code, utilisez plutôt le bouton **Télécharger** du bloc concerné. Le nom et l'extension seront plus adaptés.

## Continuer ou changer de modèle

La conversation garde le contexte des messages précédents. Vous pouvez changer de modèle avant chaque envoi. Une méthode simple consiste à utiliser un modèle rapide pour le brouillon, puis un modèle de raisonnement pour relire le résultat.

Créez une **Nouvelle conversation** lorsque vous changez complètement de sujet ou que vous ne voulez plus utiliser le contexte précédent.

## Confidentialité et vérification

N'envoyez pas de mot de passe, de clé privée, de secret professionnel ou de donnée que vous n'êtes pas autorisé à partager. Relisez toujours un résultat important, surtout pour le droit, la santé, les finances ou du code exécuté en production.
