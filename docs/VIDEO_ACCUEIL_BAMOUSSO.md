# Vidéo d’accueil Bamousso

## Intention validée

Une vidéo de 8 à 10 secondes à l’accueil du site, avec une professionnelle africaine,
une ambiance ivoirienne contemporaine et la palette forêt / ivoire / or de Bamousso.
Le logo, les textes et les boutons sont affichés dans la page : ils restent nets,
accessibles et cliquables, indépendamment des images générées.

Voix française féminine et chaleureuse :

« Bienvenue sur Bamousso, la mère des RH. Particuliers ou entreprises,
révélons vos talents et faisons grandir vos activités. »

Plans proposés : accueil par une professionnelle, évocation du travail d’équipe
et retour à une composition lumineuse laissant de l’espace au texte de la page.
Éviter les mots générés dans l’image et les fausses captures d’écran du produit.

## Composant préparé

`client/src/components/WelcomeVideo.tsx` reçoit l’URL du fichier dans `src`.
Il fournit un poster existant, une lecture initiale sans son, les commandes de son
et de pause et les deux accès publics /particulier et /entreprise.
Il respecte la préférence de réduction des animations. Si le chargement échoue,
le poster et les liens restent présents. Activer le son reprend la présentation au début.

## Étapes dépendantes du média

1. Générer le clip après reconnexion du compte Runway demandé dans la conversation.
2. Vérifier l’image, la voix, la durée et les droits d’accès au fichier produit.
3. Optimiser le fichier pour une livraison web, avec voix audible après activation.
4. Définir VITE_WELCOME_VIDEO_URL sur l’URL stable puis reconstruire le site ; ne pas utiliser un lien signé temporaire. Landing.tsx affiche le composant uniquement lorsque cette variable est définie.
5. Vérifier, publier et contrôler la lecture sur le domaine principal.

Cette préparation n’active aucune vidéo manquante sur l’accueil publié.
